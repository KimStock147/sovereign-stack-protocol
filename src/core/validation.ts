// ─────────────────────────────────────────────────────────────
//  Sovereign Stack Protocol — Validation Module
//  Handles Human and AI validation of contributions
// ─────────────────────────────────────────────────────────────

import { v4 as uuidv4 } from 'uuid';
import {
  ValidationRecord,
  ValidationVote,
  ContributorType,
  Contributor,
} from '../types/index.js';
import { getContribution } from './contribution.js';
import { loadConfig } from './config.js';

// In-memory store (replace with DB in production)
const validationStore = new Map<string, ValidationRecord[]>();

/**
 * Submit a validation vote for a contribution.
 * Validators are weighted by their reputation score.
 */
export function submitValidation(
  contributionId: string,
  validator: Contributor,
  vote: ValidationVote,
  rationale?: string
): ValidationRecord {
  // Ensure contribution exists
  getContribution(contributionId);

  // Prevent double-voting
  const existing = getValidationsForContribution(contributionId);
  const alreadyVoted = existing.some((v) => v.validatorId === validator.id);
  if (alreadyVoted) {
    throw new Error(
      `Validator ${validator.id} has already voted on contribution ${contributionId}.`
    );
  }

  const record: ValidationRecord = {
    id: uuidv4(),
    contributionId,
    validatorId: validator.id,
    validatorType: validator.type,
    vote,
    rationale,
    weight: validator.reputation, // higher reputation = more weight
    timestamp: new Date(),
  };

  const records = validationStore.get(contributionId) ?? [];
  records.push(record);
  validationStore.set(contributionId, records);

  console.log(
    `[Validation] ${validator.type.toUpperCase()} validator (${validator.accountId}) ` +
    `voted "${vote}" on contribution ${contributionId} (weight: ${record.weight})`
  );

  return record;
}

/**
 * Tally validation votes and return a decision.
 * AI votes count only as advisory — they cannot override human consensus.
 *
 * Rules:
 *  - Human weighted votes are binding.
 *  - AI weighted votes are advisory (counted but not decisive).
 *  - Minimum human validators enforced from config.
 */
export function tallyValidation(contributionId: string): {
  decision: 'accepted' | 'rejected' | 'insufficient';
  humanApproveWeight: number;
  humanRejectWeight: number;
  aiApproveWeight: number;
  aiRejectWeight: number;
  humanValidatorCount: number;
} {
  const config = loadConfig();
  const records = getValidationsForContribution(contributionId);

  const humanRecords = records.filter((r) => r.validatorType === 'human');
  const aiRecords = records.filter((r) => r.validatorType === 'ai');

  if (humanRecords.length < config.minHumanValidators) {
    return {
      decision: 'insufficient',
      humanApproveWeight: 0,
      humanRejectWeight: 0,
      aiApproveWeight: 0,
      aiRejectWeight: 0,
      humanValidatorCount: humanRecords.length,
    };
  }

  const humanApproveWeight = sumWeight(humanRecords, 'approve');
  const humanRejectWeight = sumWeight(humanRecords, 'reject');
  const aiApproveWeight = sumWeight(aiRecords, 'approve');
  const aiRejectWeight = sumWeight(aiRecords, 'reject');

  // Human majority decides
  const decision =
    humanApproveWeight >= humanRejectWeight ? 'accepted' : 'rejected';

  console.log(
    `[Validation] Tally for ${contributionId}: ${decision.toUpperCase()}\n` +
    `  Human:  approve=${humanApproveWeight.toFixed(1)} | reject=${humanRejectWeight.toFixed(1)}\n` +
    `  AI Adv: approve=${aiApproveWeight.toFixed(1)} | reject=${aiRejectWeight.toFixed(1)}`
  );

  return {
    decision,
    humanApproveWeight,
    humanRejectWeight,
    aiApproveWeight,
    aiRejectWeight,
    humanValidatorCount: humanRecords.length,
  };
}

/**
 * Retrieve all validation records for a contribution.
 */
export function getValidationsForContribution(
  contributionId: string
): ValidationRecord[] {
  return validationStore.get(contributionId) ?? [];
}

// ─── Helpers ───────────────────────────────────────────────

function sumWeight(
  records: ValidationRecord[],
  vote: ValidationVote
): number {
  return records
    .filter((r) => r.vote === vote)
    .reduce((sum, r) => sum + r.weight, 0);
}
