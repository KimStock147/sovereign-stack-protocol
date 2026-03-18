// ─────────────────────────────────────────────────────────────
//  Sovereign Stack Protocol — Reputation Module
//  Human: uncapped, grows freely
//  AI:    capped at X% of human validators' average (configurable)
// ─────────────────────────────────────────────────────────────

import {
  ReputationRecord,
  ReputationEvent,
  ContributorType,
} from '../types/index.js';
import { loadConfig } from './config.js';

// In-memory store (replace with DB in production)
const reputationStore = new Map<string, ReputationRecord>();

// ─────────────────────────────────────────────────────────────
//  Initialization
// ─────────────────────────────────────────────────────────────

/**
 * Initialize reputation record for a new contributor.
 */
export function initReputation(
  contributorId: string,
  type: ContributorType,
  startingScore = 0
): ReputationRecord {
  if (reputationStore.has(contributorId)) {
    return reputationStore.get(contributorId)!;
  }

  const record: ReputationRecord = {
    contributorId,
    contributorType: type,
    score: startingScore,
    history: [],
  };

  reputationStore.set(contributorId, record);
  return record;
}

// ─────────────────────────────────────────────────────────────
//  Score Adjustments
// ─────────────────────────────────────────────────────────────

/**
 * Adjust a contributor's reputation by a delta (positive or negative).
 * For AI contributors, the cap is enforced after every adjustment.
 *
 * @param contributorId - The contributor to update
 * @param delta         - Points to add (positive) or remove (negative)
 * @param reason        - Human-readable reason for the change
 */
export function adjustReputation(
  contributorId: string,
  delta: number,
  reason: string
): ReputationRecord {
  let record = reputationStore.get(contributorId);
  if (!record) {
    throw new Error(`No reputation record found for: ${contributorId}`);
  }

  const event: ReputationEvent = {
    delta,
    reason,
    timestamp: new Date(),
  };

  record.score += delta;

  // Enforce AI cap after adjustment
  if (record.contributorType === 'ai') {
    record = enforceAICap(record);
  }

  // Score floor at 0
  if (record.score < 0) record.score = 0;

  record.history.push(event);
  reputationStore.set(contributorId, record);

  console.log(
    `[Reputation] ${record.contributorType.toUpperCase()} ${contributorId}: ` +
    `${delta >= 0 ? '+' : ''}${delta} → ${record.score}${record.cap !== undefined ? ` (cap: ${record.cap?.toFixed(1)})` : ''} | ${reason}`
  );

  return record;
}

// ─────────────────────────────────────────────────────────────
//  AI Cap Enforcement
// ─────────────────────────────────────────────────────────────

/**
 * Recalculate and enforce the AI reputation cap.
 * Cap = (average human reputation) × (AI_REPUTATION_CAP_PERCENT / 100)
 *
 * Called automatically on every AI reputation change,
 * and can be called manually to recompute after human scores shift.
 */
export function enforceAICap(record: ReputationRecord): ReputationRecord {
  const config = loadConfig();
  const humanAvg = getAverageHumanReputation();
  const cap = humanAvg * (config.aiReputationCapPercent / 100);

  record.cap = cap;

  if (record.score > cap) {
    record.score = cap;
  }

  return record;
}

/**
 * Recompute caps for ALL AI contributors.
 * Should be called whenever human reputation scores shift significantly.
 */
export function recomputeAllAICaps(): void {
  for (const [id, record] of reputationStore) {
    if (record.contributorType === 'ai') {
      const updated = enforceAICap(record);
      reputationStore.set(id, updated);
    }
  }
}

// ─────────────────────────────────────────────────────────────
//  Queries
// ─────────────────────────────────────────────────────────────

/**
 * Get a contributor's reputation record.
 */
export function getReputation(contributorId: string): ReputationRecord {
  const record = reputationStore.get(contributorId);
  if (!record) {
    throw new Error(`No reputation record found for: ${contributorId}`);
  }
  return record;
}

/**
 * Calculate the average reputation score across all human contributors.
 */
export function getAverageHumanReputation(): number {
  const humans = Array.from(reputationStore.values()).filter(
    (r) => r.contributorType === 'human'
  );

  if (humans.length === 0) return 0;

  const total = humans.reduce((sum, r) => sum + r.score, 0);
  return total / humans.length;
}

/**
 * Get all reputation records, optionally filtered by type.
 */
export function listReputations(
  type?: ContributorType
): ReputationRecord[] {
  const all = Array.from(reputationStore.values());
  return type ? all.filter((r) => r.contributorType === type) : all;
}

// ─────────────────────────────────────────────────────────────
//  Reputation Deltas (Standard Events)
// ─────────────────────────────────────────────────────────────

export const REPUTATION_DELTAS = {
  CONTRIBUTION_ACCEPTED: 10,
  CONTRIBUTION_REJECTED: -5,
  VALIDATION_CORRECT: 5,    // Validator was on winning side
  VALIDATION_INCORRECT: -2, // Validator was on losing side
  GOVERNANCE_PARTICIPATION: 2,
} as const;
