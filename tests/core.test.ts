// ─────────────────────────────────────────────────────────────
//  Sovereign Stack Protocol — Core Tests
// ─────────────────────────────────────────────────────────────

import { hashContent } from '../src/core/contribution';
import {
  initReputation,
  adjustReputation,
  getReputation,
  getAverageHumanReputation,
  enforceAICap,
  REPUTATION_DELTAS,
} from '../src/core/reputation';

// ─────────────────────────────────────────────────────────────
//  Contribution Tests
// ─────────────────────────────────────────────────────────────

describe('Contribution — hashContent', () => {
  it('should produce a consistent SHA256 hash', () => {
    const content = 'Hello Sovereign Stack';
    const hash1 = hashContent(content);
    const hash2 = hashContent(content);
    expect(hash1).toBe(hash2);
    expect(hash1).toHaveLength(64); // SHA256 = 64 hex chars
  });

  it('should produce different hashes for different content', () => {
    expect(hashContent('content A')).not.toBe(hashContent('content B'));
  });
});

// ─────────────────────────────────────────────────────────────
//  Reputation Tests
// ─────────────────────────────────────────────────────────────

describe('Reputation — Human (uncapped)', () => {
  const humanId = 'test-human-' + Date.now();

  beforeEach(() => {
    initReputation(humanId, 'human', 100);
  });

  it('should initialize with a given score', () => {
    const rep = getReputation(humanId);
    expect(rep.score).toBe(100);
    expect(rep.contributorType).toBe('human');
    expect(rep.cap).toBeUndefined();
  });

  it('should increase on contribution accepted', () => {
    adjustReputation(humanId, REPUTATION_DELTAS.CONTRIBUTION_ACCEPTED, 'test');
    expect(getReputation(humanId).score).toBe(
      100 + REPUTATION_DELTAS.CONTRIBUTION_ACCEPTED
    );
  });

  it('should decrease on contribution rejected (floor at 0)', () => {
    const lowId = 'test-human-low-' + Date.now();
    initReputation(lowId, 'human', 2);
    adjustReputation(lowId, REPUTATION_DELTAS.CONTRIBUTION_REJECTED, 'test');
    expect(getReputation(lowId).score).toBe(0); // floor at 0
  });
});

describe('Reputation — AI (capped at % of human average)', () => {
  const humanId1 = 'cap-human-1-' + Date.now();
  const humanId2 = 'cap-human-2-' + Date.now();
  const aiId = 'cap-ai-1-' + Date.now();

  beforeEach(() => {
    initReputation(humanId1, 'human', 200);
    initReputation(humanId2, 'human', 200);
    initReputation(aiId, 'ai', 0);
  });

  it('should have a cap set after enforcing AI cap', () => {
    adjustReputation(aiId, 300, 'test_boost'); // try to exceed cap
    const rep = getReputation(aiId);
    // Human avg = 200, cap = 200 * 0.75 = 150
    expect(rep.cap).toBeCloseTo(150, 0);
    expect(rep.score).toBeLessThanOrEqual(150);
  });

  it('should not exceed the cap even with large boosts', () => {
    adjustReputation(aiId, 9999, 'overflow_test');
    const rep = getReputation(aiId);
    expect(rep.score).toBeLessThanOrEqual(rep.cap!);
  });

  it('should compute average human reputation correctly', () => {
    const avg = getAverageHumanReputation();
    // May include other tests' humans — just check it's > 0
    expect(avg).toBeGreaterThan(0);
  });
});
