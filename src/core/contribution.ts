// ─────────────────────────────────────────────────────────────
//  Sovereign Stack Protocol — Contribution Module
//  Handles submission, SHA256 hashing, and state tracking
// ─────────────────────────────────────────────────────────────

import * as crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import {
  Contribution,
  Contributor,
  ContributionStatus,
} from '../types/index.js';

// In-memory store (replace with DB in production)
const contributionStore = new Map<string, Contribution>();

/**
 * Hash contribution content using SHA256.
 * This hash is what gets anchored on the Signum blockchain.
 */
export function hashContent(content: string): string {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

/**
 * Submit a new contribution from a Human or AI contributor.
 * Returns a Contribution object with a SHA256 hash ready for blockchain anchoring.
 */
export function submitContribution(
  contributor: Contributor,
  content: string
): Contribution {
  if (!content || content.trim().length === 0) {
    throw new Error('Contribution content cannot be empty.');
  }

  const contribution: Contribution = {
    id: uuidv4(),
    contributor,
    content,
    contentHash: hashContent(content),
    status: 'pending',
    submittedAt: new Date(),
  };

  contributionStore.set(contribution.id, contribution);

  console.log(
    `[Contribution] Submitted by ${contributor.type.toUpperCase()} (${contributor.accountId})\n` +
    `  ID:   ${contribution.id}\n` +
    `  Hash: ${contribution.contentHash}`
  );

  return contribution;
}

/**
 * Update the status of a contribution (e.g. after validation).
 */
export function updateContributionStatus(
  contributionId: string,
  status: ContributionStatus,
  txId?: string,
  blockHeight?: number
): Contribution {
  const contribution = getContribution(contributionId);

  contribution.status = status;

  if (txId) contribution.blockchainTxId = txId;
  if (blockHeight) contribution.blockchainHeight = blockHeight;
  if (status === 'accepted' || status === 'rejected') {
    contribution.resolvedAt = new Date();
  }

  contributionStore.set(contributionId, contribution);
  return contribution;
}

/**
 * Retrieve a contribution by ID.
 */
export function getContribution(contributionId: string): Contribution {
  const contribution = contributionStore.get(contributionId);
  if (!contribution) {
    throw new Error(`Contribution not found: ${contributionId}`);
  }
  return contribution;
}

/**
 * List all contributions, optionally filtered by status.
 */
export function listContributions(
  status?: ContributionStatus
): Contribution[] {
  const all = Array.from(contributionStore.values());
  return status ? all.filter((c) => c.status === status) : all;
}
