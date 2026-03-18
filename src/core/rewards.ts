// ─────────────────────────────────────────────────────────────
//  Sovereign Stack Protocol — Rewards Module
//  Distributes SIGNA rewards and Sovereign Stack Tokens (SST)
//  to contributors whose contributions are accepted.
//
//  SST minting is handled by SSG's sst.ts module.
//  SIGNA transfer is handled directly via Signum asset transfer.
// ─────────────────────────────────────────────────────────────

import { v4 as uuidv4 } from 'uuid';
import { RewardRecord, Contributor } from '../types/index.js';
import { getContribution } from './contribution.js';
import { loadConfig } from './config.js';

// In-memory store (replace with DB in production)
const rewardStore = new Map<string, RewardRecord>();

// ─────────────────────────────────────────────────────────────
//  Reward Issuance
// ─────────────────────────────────────────────────────────────

/**
 * Issue SIGNA + SST rewards for an accepted contribution.
 *
 * SIGNA: sent on-chain if sendOnChain:true and passphrase provided.
 * SST:   minted on-chain via SSG sst.ts if SST_ASSET_ID is configured;
 *        runs in dry-run mode otherwise (safe for testnet dev).
 */
export async function issueRewards(
  contributionId: string,
  recipient: Contributor,
  options: {
    sendOnChain?: boolean;
    passphrase?: string;
  } = {}
): Promise<RewardRecord> {
  const config = loadConfig();
  const contribution = getContribution(contributionId);

  if (contribution.status !== 'accepted') {
    throw new Error(
      `Cannot issue rewards: contribution ${contributionId} is not accepted (status: ${contribution.status}).`
    );
  }

  // Guard against duplicate rewards
  const existing = Array.from(rewardStore.values()).find(
    (r) => r.contributionId === contributionId && r.recipientId === recipient.id
  );
  if (existing) {
    throw new Error(
      `Rewards already issued for contribution ${contributionId} to ${recipient.id}.`
    );
  }

  // Scale rewards by contributor type (AI earns 50% of human base)
  const rewardMultiplier = recipient.type === 'human' ? 1.0 : 0.5;
  const signaAmount      = Math.floor(config.baseSIGNAReward * rewardMultiplier);
  const sstAmount        = Math.floor(config.baseSSTReward   * rewardMultiplier);

  let signaTxId: string | undefined;
  let sstTxId:   string | undefined;

  // ── SIGNA transfer ────────────────────────────────────────
  if (options.sendOnChain && options.passphrase) {
    signaTxId = await sendSIGNAOnChain(
      recipient.accountId,
      signaAmount,
      contributionId,
      options.passphrase
    );
  }

  // ── SST minting (real on-chain if SST_ASSET_ID set, else dry-run) ──
  try {
    const { mintForContribution } = await import(
      '../../node_modules/../../../sovereign-stack-governance/src/core/sst.js'
    ).catch(() => import('../../../sovereign-stack-governance/src/core/sst.js'));

    const sstRecord = await mintForContribution(
      recipient.id,
      recipient.accountId,
      recipient.type,
      contributionId
    );
    sstTxId = sstRecord.txId;
  } catch {
    // SSG sst module not available — log only, do not block reward
    console.log(
      `[Rewards] SST mint skipped (SSG sst module unavailable). ` +
      `Install @signum/sovereign-stack or ensure SSG is in the monorepo.`
    );
  }

  const record: RewardRecord = {
    contributionId,
    recipientId:  recipient.id,
    signaAmount,
    sstAmount,
    txId:         signaTxId,
    issuedAt:     new Date(),
  };

  rewardStore.set(uuidv4(), record);

  console.log(
    `[Rewards] Issued to ${recipient.type.toUpperCase()} (${recipient.accountId})\n` +
    `  SIGNA:      ${formatSIGNA(signaAmount)} SIGNA  ${signaTxId ? `TxID: ${signaTxId}` : '(dry-run)'}\n` +
    `  SST:        ${sstAmount} SST              ${sstTxId  ? `TxID: ${sstTxId}`  : '(dry-run or not configured)'}`
  );

  return record;
}

// ─────────────────────────────────────────────────────────────
//  Queries
// ─────────────────────────────────────────────────────────────

export function getRewardsForRecipient(recipientId: string): RewardRecord[] {
  return Array.from(rewardStore.values()).filter(
    (r) => r.recipientId === recipientId
  );
}

export function getRewardTotals(recipientId: string): {
  totalSIGNA: number;
  totalSST:   number;
  count:      number;
} {
  const records = getRewardsForRecipient(recipientId);
  return {
    totalSIGNA: records.reduce((sum, r) => sum + r.signaAmount, 0),
    totalSST:   records.reduce((sum, r) => sum + r.sstAmount,   0),
    count:      records.length,
  };
}

export function listRewards(): RewardRecord[] {
  return Array.from(rewardStore.values());
}

// ─────────────────────────────────────────────────────────────
//  On-Chain SIGNA Transfer
// ─────────────────────────────────────────────────────────────

async function sendSIGNAOnChain(
  recipientAccountId: string,
  amountPlanck:       number,
  contributionId:     string,
  passphrase:         string
): Promise<string> {
  const { getLedger }          = await import('./blockchain.js');
  const { generateMasterKeys } = await import('@signumjs/crypto');
  const { Amount }             = await import('@signumjs/util');

  const ledger = await getLedger();
  const keys   = generateMasterKeys(passphrase);

  const response = await ledger.transaction.sendAmountToSingleRecipient({
    amountPlanck: amountPlanck.toString(),
    feePlanck:    Amount.fromSigna(0.01).getPlanck(),
    recipientId:  recipientAccountId,
    senderPublicKey:  keys.publicKey,
    senderPrivateKey: keys.signPrivateKey,
    attachment: {
      message:       JSON.stringify({ ssp: 'v1', type: 'signa_reward', contributionId }),
      messageIsText: true,
    },
  });

  return response.transaction;
}

// ─────────────────────────────────────────────────────────────
//  Helpers
// ─────────────────────────────────────────────────────────────

export function formatSIGNA(planck: number): string {
  return (planck / 100_000_000).toFixed(2);
}
