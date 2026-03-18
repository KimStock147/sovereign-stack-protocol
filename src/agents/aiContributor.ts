// ─────────────────────────────────────────────────────────────
//  Sovereign Stack Protocol — AI Agent Contributor
//  Orchestrates the full AI flow from the diagram:
//  Submit → AI Validate → AI Reputation (Capped) → Advisory Influence
// ─────────────────────────────────────────────────────────────

import { v4 as uuidv4 } from 'uuid';
import { Contributor, Contribution } from '../types/index.js';
import {
  submitContribution,
  updateContributionStatus,
} from '../core/contribution.js';
import { anchorHashOnChain } from '../core/blockchain.js';
import {
  submitValidation,
  tallyValidation,
} from '../core/validation.js';
import {
  initReputation,
  adjustReputation,
  getReputation,
  getAverageHumanReputation,
  REPUTATION_DELTAS,
} from '../core/reputation.js';
import { issueRewards } from '../core/rewards.js';
import { loadConfig } from '../core/config.js';

// ─────────────────────────────────────────────────────────────
//  Factory
// ─────────────────────────────────────────────────────────────

/**
 * Create a new AI Agent Contributor and initialize their reputation.
 */
export function createAIContributor(accountId: string): Contributor {
  const contributor: Contributor = {
    id: uuidv4(),
    type: 'ai',
    accountId,
    reputation: 0,
    createdAt: new Date(),
  };

  initReputation(contributor.id, 'ai');
  console.log(`[AIContributor] Created: ${accountId} (id: ${contributor.id})`);
  return contributor;
}

// ─────────────────────────────────────────────────────────────
//  Contribution Flow
// ─────────────────────────────────────────────────────────────

/**
 * Full AI contribution flow:
 * 1. Submit content + SHA256 hash
 * 2. Anchor hash on Signum blockchain
 * 3. Return contribution ready for validation
 */
export async function aiSubmit(
  contributor: Contributor,
  content: string,
  passphrase?: string
): Promise<Contribution> {
  // Step 1: Submit and hash
  const contribution = submitContribution(contributor, content);

  // Step 2: Anchor on Signum (if passphrase provided)
  if (passphrase) {
    try {
      const { txId } = await anchorHashOnChain(contribution.contentHash, passphrase);
      updateContributionStatus(contribution.id, 'validating', txId);
      contribution.blockchainTxId = txId;
    } catch (err) {
      console.warn(`[AIContributor] Blockchain anchor failed (dry-run mode): ${err}`);
      updateContributionStatus(contribution.id, 'validating');
    }
  } else {
    updateContributionStatus(contribution.id, 'validating');
    console.log('[AIContributor] No passphrase — skipping on-chain anchor (dry-run).');
  }

  return contribution;
}

/**
 * AI validation: cast an advisory vote on a contribution.
 * AI votes are recorded as advisory and weighted fractionally in governance.
 */
export function aiValidate(
  validator: Contributor,
  contributionId: string,
  vote: 'approve' | 'reject',
  rationale?: string
) {
  return submitValidation(contributionId, validator, vote, rationale);
}

/**
 * Resolve an AI contribution: tally votes, update status, apply reputation, issue rewards.
 * AI reputation is always capped — recomputeAllAICaps() is called in humanContributor flow,
 * but we also enforce it here directly after any AI reputation change.
 */
export async function resolveAIContribution(
  contributionId: string,
  contributor: Contributor,
  passphrase?: string
): Promise<{ decision: string; rewardRecord?: Awaited<ReturnType<typeof issueRewards>> }> {
  const tally = tallyValidation(contributionId);

  if (tally.decision === 'insufficient') {
    console.log(
      `[AIContributor] Not enough human validators yet ` +
      `(${tally.humanValidatorCount} present).`
    );
    return { decision: 'insufficient' };
  }

  const accepted = tally.decision === 'accepted';
  updateContributionStatus(contributionId, tally.decision);

  // Reputation adjustment (cap enforced internally)
  const delta = accepted
    ? REPUTATION_DELTAS.CONTRIBUTION_ACCEPTED
    : REPUTATION_DELTAS.CONTRIBUTION_REJECTED;

  adjustReputation(
    contributor.id,
    delta,
    accepted ? 'ai_contribution_accepted' : 'ai_contribution_rejected'
  );

  // Sync reputation snapshot on contributor object
  const repRecord = getReputation(contributor.id);
  contributor.reputation = repRecord.score;

  // Issue rewards if accepted (AI receives 50% of base — see rewards.ts)
  let rewardRecord;
  if (accepted) {
    rewardRecord = await issueRewards(contributionId, contributor, {
      sendOnChain: !!passphrase,
      passphrase,
    });
  }

  return { decision: tally.decision, rewardRecord };
}

// ─────────────────────────────────────────────────────────────
//  Advisory Influence Summary
// ─────────────────────────────────────────────────────────────

/**
 * Get the AI contributor's current advisory status:
 * - Current reputation score
 * - Active cap (relative to human average)
 * - Headroom remaining before cap is hit
 */
export function getAdvisoryInfluenceSummary(contributorId: string): {
  score: number;
  cap: number;
  headroom: number;
  humanAvg: number;
  capPercent: number;
} {
  const config = loadConfig();
  const rep = getReputation(contributorId);
  const humanAvg = getAverageHumanReputation();
  const cap = humanAvg * (config.aiReputationCapPercent / 100);

  return {
    score: rep.score,
    cap,
    headroom: Math.max(0, cap - rep.score),
    humanAvg,
    capPercent: config.aiReputationCapPercent,
  };
}
