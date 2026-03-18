// ─────────────────────────────────────────────────────────────
//  Sovereign Stack Protocol (SSP) — Main Entry Point
//  Full end-to-end demo of Human + AI participation flow
// ─────────────────────────────────────────────────────────────

import { loadConfig } from './core/config.js';
import {
  createHumanContributor,
  humanSubmit,
  humanValidate,
  resolveContribution,
} from './agents/humanContributor.js';
import {
  createAIContributor,
  aiSubmit,
  aiValidate,
  getAdvisoryInfluenceSummary,
} from './agents/aiContributor.js';
import {
  createProposal,
  castVote,
  finalizeProposal,
} from './core/governance.js';
import {
  adjustReputation,
  getReputation,
  getAverageHumanReputation,
} from './core/reputation.js';
import { listContributions } from './core/contribution.js';
import { getRewardTotals, formatSIGNA } from './core/rewards.js';

// ─────────────────────────────────────────────────────────────
//  Re-export public API
// ─────────────────────────────────────────────────────────────

export * from './types/index.js';
export * from './core/config.js';
export * from './core/contribution.js';
export * from './core/blockchain.js';
export * from './core/validation.js';
export * from './core/reputation.js';
export * from './core/governance.js';
export * from './core/rewards.js';
export * from './agents/humanContributor.js';
export * from './agents/aiContributor.js';

// ─────────────────────────────────────────────────────────────
//  Demo: Full End-to-End Flow
// ─────────────────────────────────────────────────────────────

async function runDemo() {
  console.log('\n╔══════════════════════════════════════════════╗');
  console.log('║   Sovereign Stack Protocol — Demo Flow       ║');
  console.log('╚══════════════════════════════════════════════╝\n');

  const config = loadConfig();
  console.log(`Network: ${config.network} | AI Cap: ${config.aiReputationCapPercent}%\n`);

  // ── 1. Create Contributors ──────────────────────────────────
  console.log('── Step 1: Create Contributors ─────────────────');
  const alice = createHumanContributor('SIGNA-ALICE-XXXX-0001');
  const bob   = createHumanContributor('SIGNA-BOB-XXXX-0002');
  const carol = createHumanContributor('SIGNA-CAROL-XXXX-0003');
  const aiAgent = createAIContributor('SIGNA-AI-AGENT-0001');

  // Seed some initial reputation for validators
  adjustReputation(alice.id, 200, 'seed_reputation');
  adjustReputation(bob.id, 150, 'seed_reputation');
  adjustReputation(carol.id, 180, 'seed_reputation');
  alice.reputation = 200;
  bob.reputation = 150;
  carol.reputation = 180;

  console.log(`\nAverage human reputation: ${getAverageHumanReputation().toFixed(1)}`);

  // ── 2. AI Contribution ─────────────────────────────────────
  console.log('\n── Step 2: AI Submits a Contribution ───────────');
  const aiContribution = await aiSubmit(
    aiAgent,
    'AI-generated analysis: Optimize block validation latency by 15% using predictive caching.'
  );

  // ── 3. Human Validation of AI Contribution ─────────────────
  console.log('\n── Step 3: Humans Validate AI Contribution ─────');
  humanValidate(alice, aiContribution.id, 'approve', 'Solid analysis, benchmarks look correct.');
  humanValidate(bob,   aiContribution.id, 'approve', 'Agree with the caching approach.');
  humanValidate(carol, aiContribution.id, 'reject',  'Needs more real-world testing data.');

  const { decision: aiDecision } = await resolveContribution(
    aiContribution.id,
    aiAgent
  );
  console.log(`\nAI Contribution Decision: ${aiDecision.toUpperCase()}`);

  // ── 4. Human Contribution ──────────────────────────────────
  console.log('\n── Step 4: Human Submits a Contribution ────────');
  const humanContribution = await humanSubmit(
    alice,
    'Proposal: Implement cross-chain bridge to Ethereum using atomic swaps.'
  );

  // ── 5. Validation (Human + AI Advisory) ───────────────────
  console.log('\n── Step 5: Validate Human Contribution ─────────');
  humanValidate(bob,     humanContribution.id, 'approve', 'Strong technical feasibility.');
  humanValidate(carol,   humanContribution.id, 'approve', 'Aligns with protocol roadmap.');
  aiValidate(aiAgent,    humanContribution.id, 'approve', 'AI: Cross-chain compatibility confirmed.');

  const { decision: humanDecision, rewardRecord } = await resolveContribution(
    humanContribution.id,
    alice
  );
  console.log(`\nHuman Contribution Decision: ${humanDecision.toUpperCase()}`);
  if (rewardRecord) {
    console.log(
      `Rewards issued: ${formatSIGNA(rewardRecord.signaAmount)} SIGNA + ${rewardRecord.sstAmount} SST`
    );
  }

  // ── 6. AI Advisory Influence Summary ──────────────────────
  console.log('\n── Step 6: AI Advisory Influence Status ────────');
  const advisory = getAdvisoryInfluenceSummary(aiAgent.id);
  console.log(
    `AI Reputation: ${advisory.score.toFixed(1)} / cap: ${advisory.cap.toFixed(1)} ` +
    `(${advisory.capPercent}% of human avg ${advisory.humanAvg.toFixed(1)})\n` +
    `Headroom remaining: ${advisory.headroom.toFixed(1)}`
  );

  // ── 7. Governance ──────────────────────────────────────────
  console.log('\n── Step 7: Governance Proposal ─────────────────');

  // Alice needs 100 rep minimum to propose (already seeded 200)
  const proposal = createProposal(
    alice,
    'SSP-001: Enable AI validators on Mainnet',
    'Proposal to allow certified AI agents to participate in validation on Mainnet.'
  );

  castVote(proposal.id, alice, 'yes');
  castVote(proposal.id, bob,   'yes');
  castVote(proposal.id, carol, 'no');

  // AI casts advisory vote (low weight, non-binding)
  adjustReputation(aiAgent.id, 5, 'seed_for_vote'); // ensure AI has some rep
  castVote(proposal.id, aiAgent, 'yes');

  // Total eligible human weight = alice + bob + carol reputation
  const totalEligibleHumanWeight = alice.reputation + bob.reputation + carol.reputation;
  const decision = finalizeProposal(proposal.id, totalEligibleHumanWeight);

  console.log(`\nProtocol Decision: ${decision.outcome.toUpperCase()}`);

  // ── 8. Final Summary ───────────────────────────────────────
  console.log('\n── Final Summary ────────────────────────────────');
  const contributions = listContributions();
  console.log(`Total contributions: ${contributions.length}`);
  console.log(
    `  Accepted: ${contributions.filter((c) => c.status === 'accepted').length}`
  );
  console.log(
    `  Rejected: ${contributions.filter((c) => c.status === 'rejected').length}`
  );

  const aliceRewards = getRewardTotals(alice.id);
  console.log(
    `\nAlice rewards: ${formatSIGNA(aliceRewards.totalSIGNA)} SIGNA + ${aliceRewards.totalSST} SST`
  );

  console.log('\n✅ SSP Demo complete.\n');
}

// Run demo when executed directly
runDemo().catch(console.error);
