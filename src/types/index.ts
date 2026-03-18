// ─────────────────────────────────────────────────────────────
//  Sovereign Stack Protocol — Shared Types
// ─────────────────────────────────────────────────────────────

export type ContributorType = 'human' | 'ai';

export type ContributionStatus =
  | 'pending'
  | 'validating'
  | 'accepted'
  | 'rejected';

export type ValidationVote = 'approve' | 'reject';

export interface Contributor {
  id: string;
  type: ContributorType;
  accountId: string;          // Signum account ID
  reputation: number;
  createdAt: Date;
}

export interface Contribution {
  id: string;
  contributor: Contributor;
  content: string;            // Raw contribution content
  contentHash: string;        // SHA256 hash anchored on Signum
  blockchainTxId?: string;    // Signum transaction ID after anchoring
  blockchainHeight?: number;  // Block height when anchored
  status: ContributionStatus;
  submittedAt: Date;
  resolvedAt?: Date;
}

export interface ValidationRecord {
  id: string;
  contributionId: string;
  validatorId: string;
  validatorType: ContributorType;
  vote: ValidationVote;
  rationale?: string;
  weight: number;             // Weighted by validator reputation
  timestamp: Date;
}

export interface ReputationRecord {
  contributorId: string;
  contributorType: ContributorType;
  score: number;
  cap?: number;               // Only set for AI contributors
  history: ReputationEvent[];
}

export interface ReputationEvent {
  delta: number;
  reason: string;
  timestamp: Date;
}

export interface GovernanceProposal {
  id: string;
  title: string;
  description: string;
  proposerId: string;
  votes: GovernanceVote[];
  status: 'open' | 'passed' | 'rejected' | 'expired';
  createdAt: Date;
  expiresAt: Date;
}

export interface GovernanceVote {
  voterId: string;
  voterType: ContributorType;
  decision: 'yes' | 'no' | 'abstain';
  weight: number;             // AI votes are advisory only (weight < 1)
  timestamp: Date;
}

export interface ProtocolDecision {
  id: string;
  proposalId: string;
  outcome: 'passed' | 'rejected';
  humanVoteWeight: number;
  aiAdvisoryWeight: number;
  decidedAt: Date;
}

export interface RewardRecord {
  contributionId: string;
  recipientId: string;
  signaAmount: number;        // In Planck (1 SIGNA = 100_000_000 Planck)
  sstAmount: number;
  txId?: string;              // Signum transaction ID
  issuedAt: Date;
}

export interface SSPConfig {
  network: 'testnet' | 'mainnet';
  nodeUrl: string;
  aiReputationCapPercent: number;
  minHumanValidators: number;
  governanceMinReputation: number;
  governanceQuorumPercent: number;
  baseSIGNAReward: number;
  baseSSTReward: number;
}
