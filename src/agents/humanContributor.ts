// ─────────────────────────────────────────────────────────────
//  Sovereign Stack Protocol — Human Contributor Agent
//  Orchestrates the full Human flow from the diagram:
//  Submit → Validate → Reputation → Governance → Rewards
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
  recomputeAllAICaps,
  REPUTATION_DELTAS,
} from '../core/reputation.js';
import { issueRewards } from '../core/rewards.js';

// ─────────────────────────────────────────────────────────────
//  Factory
// ─────────────────────────────────────────────────────────────

/**
 * Create a new Human Contributor and initialize their reputation.
 */
export function createHumanContributor(accountId: string): Contributor {
  const contributor: Contributor = {
    id: uuidv4(),
    type: 'human',
    accountId,
    reputation: 0,
    createdAt: new Date(),
  };

  initReputation(contributor.id, 'human');
  console.log(`[HumanContributor] Created: ${accountId} (id: ${contributor.id})`);
  return contributor;
}

// ─────────────────────────────────────────────────────────────
//  Contribution Flow
// ─────────────────────────────────────────────────────────────

/**
 * Full human contribution flow:
 * 1. Submit content + hash
 * 2. Anchor hash on Signum blockchain
 * 3. Return contribution ready for validation
 */
export async function humanSubmit(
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
      console.warn(`[HumanContributor] Blockchain anchor failed (dry-run mode): ${err}`);
      updateContributionStatus(contribution.id, 'validating');
    }
  } else {
    updateContributionStatus(contribution.id, 'validating');
    console.log('[HumanContributor] No passphrase — skipping on-chain anchor (dry-run).');
  }

  return contribution;
}

/**
 * Human validation: cast a vote on another contributor's submission.
 */
export function humanValidate(
  validator: Contributor,
  contributionId: string,
  vote: 'approve' | 'reject',
  rationale?: string
) {
  return submitValidation(contributionId, validator, vote, rationale);
}

/**
 * Resolve a contribution: tally votes, update status, apply reputation, issue rewards.
 */
export async function resolveContribution(
  contributionId: string,
  contributor: Contributor,
  passphrase?: string
): Promise<{ decision: string; rewardRecord?: Awaited<ReturnType<typeof issueRewards>> }> {
  const tally = tallyValidation(contributionId);

  if (tally.decision === 'insufficient') {
    console.log(
      `[HumanContributor] Not enough human validators yet ` +
      `(${tally.humanValidatorCount} present).`
    );
    return { decision: 'insufficient' };
  }

  const accepted = tally.decision === 'accepted';
  updateContributionStatus(contributionId, tally.decision);

  // Reputation adjustment
  const delta = accepted
    ? REPUTATION_DELTAS.CONTRIBUTION_ACCEPTED
    : REPUTATION_DELTAS.CONTRIBUTION_REJECTED;

  adjustReputation(
    contributor.id,
    delta,
    accepted ? 'contribution_accepted' : 'contribution_rejected'
  );

  // Update contributor's reputation snapshot
  contributor.reputation += delta;
  if (contributor.reputation < 0) contributor.reputation = 0;

  // Recompute AI caps since human reputation changed
  recomputeAllAICaps();

  // Issue rewards if accepted
  let rewardRecord;
  if (accepted) {
    rewardRecord = await issueRewards(contributionId, contributor, {
      sendOnChain: !!passphrase,
      passphrase,
    });
  }

  return { decision: tally.decision, rewardRecord };
}
