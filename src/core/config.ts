// ─────────────────────────────────────────────────────────────
//  Sovereign Stack Protocol — Configuration Loader
// ─────────────────────────────────────────────────────────────

import * as dotenv from 'dotenv';
import { SSPConfig } from '../types/index.js';

dotenv.config();

let _config: SSPConfig | null = null;

export function loadConfig(): SSPConfig {
  if (_config) return _config;

  const network = (process.env.SIGNUM_NETWORK ?? 'testnet') as
    | 'testnet'
    | 'mainnet';

  const defaultNodeUrl =
    network === 'mainnet'
      ? 'https://europe.signum.network'
      : 'https://europe3.testnet.signum.network';

  _config = {
    network,
    nodeUrl: process.env.SIGNUM_NODE_URL ?? defaultNodeUrl,
    aiReputationCapPercent: parseInt(
      process.env.AI_REPUTATION_CAP_PERCENT ?? '75',
      10
    ),
    minHumanValidators: parseInt(
      process.env.MIN_HUMAN_VALIDATORS ?? '3',
      10
    ),
    governanceMinReputation: parseInt(
      process.env.GOVERNANCE_MIN_REPUTATION ?? '100',
      10
    ),
    governanceQuorumPercent: parseInt(
      process.env.GOVERNANCE_QUORUM_PERCENT ?? '51',
      10
    ),
    baseSIGNAReward: parseInt(
      process.env.BASE_SIGNA_REWARD ?? '100000000',
      10
    ),
    baseSSTReward: parseInt(process.env.BASE_SST_REWARD ?? '10', 10),
  };

  console.log(
    `[Config] SSP loaded — Network: ${_config.network} | Node: ${_config.nodeUrl}`
  );

  return _config;
}
