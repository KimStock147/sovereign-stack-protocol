// ─────────────────────────────────────────────────────────────
//  Sovereign Stack Protocol — Blockchain Module
//  Anchors SHA256 hashes to the Signum blockchain via @signumjs
// ─────────────────────────────────────────────────────────────

import { Ledger, LedgerClientFactory } from '@signumjs/core';
import { generateMasterKeys } from '@signumjs/crypto';
import { Amount } from '@signumjs/util';
import { loadConfig } from './config.js';

let _ledger: Ledger | null = null;

/**
 * Get or create the Signum Ledger client (singleton).
 */
export async function getLedger(): Promise<Ledger> {
  if (_ledger) return _ledger;

  const config = loadConfig();
  _ledger = LedgerClientFactory.createClient({ nodeHost: config.nodeUrl });

  // Verify node connectivity
  try {
    const info = await _ledger.network.getBlockchainStatus();
    console.log(
      `[Blockchain] Connected to Signum ${config.network}\n` +
      `  Node:   ${config.nodeUrl}\n` +
      `  Height: ${info.numberOfBlocks}`
    );
  } catch (err) {
    throw new Error(
      `[Blockchain] Failed to connect to Signum node at ${config.nodeUrl}: ${err}`
    );
  }

  return _ledger;
}

/**
 * Anchor a SHA256 content hash to the Signum blockchain
 * using an arbitrary message transaction.
 *
 * @param contentHash - SHA256 hex string of the contribution
 * @param passphrase  - Sender wallet passphrase
 * @returns Signum transaction ID
 */
export async function anchorHashOnChain(
  contentHash: string,
  passphrase: string
): Promise<{ txId: string; blockHeight?: number }> {
  const ledger = await getLedger();
  const keys = generateMasterKeys(passphrase);

  // Encode hash as UTF-8 message in a self-send (0 SIGNA value) transaction
  const response = await ledger.message.sendMessage({
    message: JSON.stringify({
      ssp: 'v1',
      type: 'contribution_hash',
      hash: contentHash,
      timestamp: new Date().toISOString(),
    }),
    messageIsText: true,
    feePlanck: Amount.fromSigna(0.01).getPlanck(),
    recipientId: keys.publicKey, // self-send
    senderPublicKey: keys.publicKey,
    senderPrivateKey: keys.signPrivateKey,
  });

  console.log(
    `[Blockchain] Hash anchored on Signum\n` +
    `  TxID: ${response.transaction}\n` +
    `  Hash: ${contentHash}`
  );

  return { txId: response.transaction };
}

/**
 * Verify that a previously anchored hash exists on chain.
 *
 * @param txId - Signum transaction ID to look up
 * @param expectedHash - The SHA256 hash to verify against
 */
export async function verifyHashOnChain(
  txId: string,
  expectedHash: string
): Promise<boolean> {
  const ledger = await getLedger();

  try {
    const tx = await ledger.transaction.getTransaction(txId);

    if (!tx.attachment || !('message' in tx.attachment)) {
      return false;
    }

    const payload = JSON.parse(tx.attachment.message as string);
    const verified = payload.hash === expectedHash;

    console.log(
      `[Blockchain] Hash verification ${verified ? '✓ PASSED' : '✗ FAILED'}\n` +
      `  TxID:     ${txId}\n` +
      `  Expected: ${expectedHash}\n` +
      `  OnChain:  ${payload.hash ?? 'N/A'}`
    );

    return verified;
  } catch {
    return false;
  }
}

/**
 * Get the current block height of the connected Signum node.
 */
export async function getCurrentBlockHeight(): Promise<number> {
  const ledger = await getLedger();
  const status = await ledger.network.getBlockchainStatus();
  return status.numberOfBlocks;
}
