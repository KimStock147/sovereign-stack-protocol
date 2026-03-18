# Sovereign Stack Protocol (SSP)

> *The contribution and validation layer of the Sovereign Stack — governing how work enters the network, gets validated, and earns rewards.*

Part of the [Sovereign Stack](https://github.com/[your-org]/sovereign-stack-blueprint) — a censorship-resistant community communications network built on the Signum blockchain.

---

## Where SSP sits

```
┌────────────────────────────────────────────┐
│          GOVERNANCE LAYER                  │
│  SSP (this repo) · SSC · SSG · SSI         │
├────────────────────────────────────────────┤
│          SIGNUM BLOCKCHAIN                 │
├────────────────────────────────────────────┤
│          PHYSICAL LAYER (Phase 4)          │
│  Starlink · HF JS8Call · LoRa Meshtastic   │
└────────────────────────────────────────────┘
```

SSP sits in the governance layer. It receives contributions — from humans submitting code, documents, or relay logs, and from AI agents — validates them through a quorum of human validators, and issues SIGNA + SST rewards for accepted work. All reputation events are routed to SSG, which is the authoritative source of truth for the entire stack.

---

## Core Responsibilities

- Accept and SHA256-hash contributions from human and AI participants
- Anchor contribution hashes on the Signum blockchain
- Manage the validation flow (minimum 3 human validators for quorum)
- Apply Human-AI governance model: human votes binding, AI votes advisory (10% weight)
- Route all reputation events to SSG with `source: 'SSP'`
- Issue SIGNA and SST rewards for accepted contributions

---

## Human-AI Governance Model

| Track | Vote Weight | Governance Rights |
|---|---|---|
| Human | Full reputation × stake | Binding |
| AI | 10% of reputation × stake | Advisory only |

AI reputation is capped at 75% of the average human validator score (SSG-managed).

---

## Reputation Deltas (SSP events)

| Event | Delta | Source tag |
|---|---|---|
| Contribution accepted | +10 | SSP |
| Contribution rejected | −5 | SSP |
| Validation correct | +5 | SSP |
| Validation incorrect | −2 | SSP |

---

## Quick Start

```bash
git clone https://github.com/[your-org]/sovereign-stack-protocol
cd sovereign-stack-protocol
npm install
cp .env.example .env    # add your Signum testnet passphrase
npm start               # runs the built-in demo
npm test                # runs unit tests
```

Or use the unified SDK:

```bash
npm install @signum/sovereign-stack
npx sstack demo
```

---

## Configuration

Config resolves via SSB precedence: programmatic > `.env` > SSB defaults.

Key parameters:

| Parameter | Default | Description |
|---|---|---|
| `MIN_HUMAN_VALIDATORS` | 3 | Quorum requirement |
| `AI_REPUTATION_CAP_PERCENT` | 75 | Cap relative to human avg |
| `BASE_SIGNA_REWARD` | 100000000 (1 SIGNA) | Per accepted contribution |
| `BASE_SST_REWARD` | 10 | Per accepted contribution |

See `.env.example` for all parameters.

---

## License

MIT
