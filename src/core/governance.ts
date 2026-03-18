// ─────────────────────────────────────────────────────────────
//  Sovereign Stack Protocol — Governance Module
//  Humans vote (binding). AI contributes advisory influence only.
// ─────────────────────────────────────────────────────────────

import { v4 as uuidv4 } from 'uuid';
import {
  GovernanceProposal,
  GovernanceVote,
  ProtocolDecision,
  Contributor,
} from '../types/index.js';
import { getReputation, adjustReputation, REPUTATION_DELTAS } from './reputation.js';
import { loadConfig } from './config.js';

// In-memory stores (replace with DB in production)
const proposalStore = new Map<string, GovernanceProposal>();
const decisionStore = new Map<string, ProtocolDecision>();

// AI votes are advisory — their weight is fractional relative to humans
const AI_ADVISORY_VOTE_WEIGHT = 0.1;

// ─────────────────────────────────────────────────────────────
//  Proposals
// ─────────────────────────────────────────────────────────────

/**
 * Create a new governance proposal.
 * Only contributors with sufficient reputation may propose.
 */
export function createProposal(
  proposer: Contributor,
  title: string,
  description: string,
  durationHours = 72
): GovernanceProposal {
  const config = loadConfig();

  let reputation;
  try {
    reputation = getReputation(proposer.id);
  } catch {
    throw new Error(`Proposer ${proposer.id} has no reputation record.`);
  }

  if (reputation.score < config.governanceMinReputation) {
    throw new Error(
      `Insufficient reputation to propose. ` +
      `Required: ${config.governanceMinReputation}, Have: ${reputation.score}`
    );
  }

  const now = new Date();
  const proposal: GovernanceProposal = {
    id: uuidv4(),
    title,
    description,
    proposerId: proposer.id,
    votes: [],
    status: 'open',
    createdAt: now,
    expiresAt: new Date(now.getTime() + durationHours * 60 * 60 * 1000),
  };

  proposalStore.set(proposal.id, proposal);

  console.log(
    `[Governance] Proposal created by ${proposer.type.toUpperCase()} ${proposer.accountId}\n` +
    `  ID:      ${proposal.id}\n` +
    `  Title:   ${title}\n` +
    `  Expires: ${proposal.expiresAt.toISOString()}`
  );

  return proposal;
}

// ─────────────────────────────────────────────────────────────
//  Voting
// ─────────────────────────────────────────────────────────────

/**
 * Cast a vote on a governance proposal.
 *
 * - Human votes: full weight = reputation score (binding)
 * - AI votes: fractional advisory weight (not binding on their own)
 */
export function castVote(
  proposalId: string,
  voter: Contributor,
  decision: 'yes' | 'no' | 'abstain'
): GovernanceVote {
  const config = loadConfig();
  const proposal = getProposal(proposalId);

  if (proposal.status !== 'open') {
    throw new Error(`Proposal ${proposalId} is not open for voting.`);
  }

  if (new Date() > proposal.expiresAt) {
    throw new Error(`Proposal ${proposalId} has expired.`);
  }

  // Prevent double-voting
  const alreadyVoted = proposal.votes.some((v) => v.voterId === voter.id);
  if (alreadyVoted) {
    throw new Error(`Voter ${voter.id} has already voted on proposal ${proposalId}.`);
  }

  // Reputation check for humans
  if (voter.type === 'human') {
    let rep;
    try {
      rep = getReputation(voter.id);
    } catch {
      throw new Error(`Voter ${voter.id} has no reputation record.`);
    }

    if (rep.score < config.governanceMinReputation) {
      throw new Error(
        `Insufficient reputation to vote. ` +
        `Required: ${config.governanceMinReputation}, Have: ${rep.score}`
      );
    }
  }

  // Weight assignment
  const reputation = getReputation(voter.id);
  const weight =
    voter.type === 'human'
      ? reputation.score                    // Full binding weight
      : reputation.score * AI_ADVISORY_VOTE_WEIGHT; // Advisory fraction

  const vote: GovernanceVote = {
    voterId: voter.id,
    voterType: voter.type,
    decision,
    weight,
    timestamp: new Date(),
  };

  proposal.votes.push(vote);
  proposalStore.set(proposalId, proposal);

  // Reputation reward for governance participation
  adjustReputation(voter.id, REPUTATION_DELTAS.GOVERNANCE_PARTICIPATION, 'governance_vote');

  console.log(
    `[Governance] ${voter.type.toUpperCase()} (${voter.accountId}) voted "${decision}" ` +
    `on proposal ${proposalId} (weight: ${weight.toFixed(2)})`
  );

  return vote;
}

// ─────────────────────────────────────────────────────────────
//  Decision Resolution
// ─────────────────────────────────────────────────────────────

/**
 * Finalize a governance proposal and record the protocol decision.
 *
 * Quorum is based on human vote weight only.
 * AI advisory influence is logged but does not count toward quorum.
 */
export function finalizeProposal(
  proposalId: string,
  totalEligibleHumanWeight: number
): ProtocolDecision {
  const config = loadConfig();
  const proposal = getProposal(proposalId);

  if (proposal.status !== 'open') {
    throw new Error(`Proposal ${proposalId} is already finalized.`);
  }

  const humanVotes = proposal.votes.filter((v) => v.voterType === 'human');
  const aiVotes = proposal.votes.filter((v) => v.voterType === 'ai');

  const humanYesWeight = sumVoteWeight(humanVotes, 'yes');
  const humanNoWeight = sumVoteWeight(humanVotes, 'no');
  const totalHumanWeight = humanYesWeight + humanNoWeight;

  const aiAdvisoryWeight = sumVoteWeight(aiVotes, 'yes') - sumVoteWeight(aiVotes, 'no');

  // Quorum check
  const quorumMet =
    totalEligibleHumanWeight > 0 &&
    (totalHumanWeight / totalEligibleHumanWeight) * 100 >= config.governanceQuorumPercent;

  let outcome: 'passed' | 'rejected';
  if (!quorumMet) {
    outcome = 'rejected'; // No quorum = rejected
    proposal.status = 'rejected';
  } else {
    outcome = humanYesWeight >= humanNoWeight ? 'passed' : 'rejected';
    proposal.status = outcome;
  }

  const decision: ProtocolDecision = {
    id: uuidv4(),
    proposalId,
    outcome,
    humanVoteWeight: totalHumanWeight,
    aiAdvisoryWeight,
    decidedAt: new Date(),
  };

  decisionStore.set(decision.id, decision);
  proposalStore.set(proposalId, proposal);

  console.log(
    `[Governance] Proposal ${proposalId} → ${outcome.toUpperCase()}\n` +
    `  Human weight:  yes=${humanYesWeight.toFixed(1)} | no=${humanNoWeight.toFixed(1)}\n` +
    `  AI advisory:   net=${aiAdvisoryWeight.toFixed(1)}\n` +
    `  Quorum met:    ${quorumMet}`
  );

  return decision;
}

// ─────────────────────────────────────────────────────────────
//  Queries
// ─────────────────────────────────────────────────────────────

export function getProposal(proposalId: string): GovernanceProposal {
  const proposal = proposalStore.get(proposalId);
  if (!proposal) {
    throw new Error(`Proposal not found: ${proposalId}`);
  }
  return proposal;
}

export function listProposals(
  status?: GovernanceProposal['status']
): GovernanceProposal[] {
  const all = Array.from(proposalStore.values());
  return status ? all.filter((p) => p.status === status) : all;
}

export function getDecision(decisionId: string): ProtocolDecision {
  const decision = decisionStore.get(decisionId);
  if (!decision) {
    throw new Error(`Decision not found: ${decisionId}`);
  }
  return decision;
}

// ─── Helpers ───────────────────────────────────────────────

function sumVoteWeight(
  votes: GovernanceVote[],
  decision: 'yes' | 'no' | 'abstain'
): number {
  return votes
    .filter((v) => v.decision === decision)
    .reduce((sum, v) => sum + v.weight, 0);
}
