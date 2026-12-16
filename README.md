# CKB Upgrade Watch

![CI](https://github.com/vantuann205/ckb_upgradew_v1/actions/workflows/ci.yml/badge.svg)
![GitHub stars](https://img.shields.io/github/stars/vantuann205/ckb_upgradew_v1?style=for-the-badge&logo=github)
![GitHub forks](https://img.shields.io/github/forks/vantuann205/ckb_upgradew_v1?style=for-the-badge&logo=github)
![GitHub issues](https://img.shields.io/github/issues/vantuann205/ckb_upgradew_v1?style=for-the-badge)
![Astro](https://img.shields.io/badge/Astro-7.x-BC52EE?style=for-the-badge&logo=astro&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22.23.4%2B-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)

**A read-only inspection prototype for understanding how CKB scripts reference code, who controls the referenced code cell, and what on-chain replacement history can be verified.**

> **Live demo:** [ckbwatch.dpaii.id.vn](https://ckbwatch.dpaii.id.vn/)

## What it does

- **Pre-sign Guard Preview (CCC):** Paste a CKB address, transaction hash, or Script JSON (or click 5 built-in scenarios) to preview `Off` / `Smart` / `Strict` pre-sign classification without connecting a wallet.
- **Script JSON & Tx-Hint Inspector:** Distinguish `CKB-VM v0/v1/v2` (`data`/`data1`/`data2`) from `type` references, resolve Known Scripts in O(1), pass an optional `hint_tx_hash` to resolve custom Type Scripts, and match binary `data_hash` against published ecosystem releases.
- **Deep Lock Authority Decoding:** Detect zero/burn freeze locks, `AlwaysSuccess` open locks, `OmniLock` auth modes, RFC-0017 `since` timelocks, and verified `M-of-N` multisig parameters from historical upgrade witnesses.
- **Transaction & Wallet Inspector:** Unpack any transaction (`POST /api/tx`) including `dep_group` cells, or scan a CKB address with automatic Known Script badges (`xUDT`, `Spore DOB`, `Nervos DAO`, `JoyID`, `OmniLock`, etc.).
- **Watchlist V3 & Markdown Reports:** Pin chain snapshots locally, detect `No change` / `Code upgraded!` / `Authority changed!` diffs individually or via **Check all**, export/import JSON, share read-only links, and copy Markdown or JSON reports.
- **Bilingual & Accessible:** English `/` and Vietnamese `/vi/`, light/dark themes, reduced motion, keyboard tabs, and offline app shell.

The app queries the selected public CKB RPC and indexer through server API routes. It does not connect to a wallet, sign or submit transactions, calculate token balances, identify real-world owners, monitor in the background, or send alerts. A lock script is on-chain evidence; this prototype does not prove who controls the corresponding keys or whether an organization has disclosed its governance process.

## Run locally

Requirements: Node.js 22.23.4 or newer. Run the commands below from the `ckb_upgradew_v1` directory.

```sh
npm ci
npm run dev
```

Run the checks and create a production build:

```sh
npm test
npm run build
```

## How to Verify (Live Testnet Pudge Evidence)

Real Type ID upgrade and lock-burn vectors are deployed on **CKB Testnet (Pudge)** with full source contracts (`cell-policy-v1.ts` -> `cell-policy-v2.ts`), compiled bytecode binaries, and transaction links in [`evidence/testnet-pudge/`](./evidence/testnet-pudge/README.md):

1. Click **`Sample: Testnet Lifecycle`** in the live web app ([ckbwatch.dpaii.id.vn](https://ckbwatch.dpaii.id.vn/)) to inspect Contract `0x8492b59e…` (`type`), showing **3 verified on-chain versions** (code `data_hash` upgraded from `0xcfb6c4…` to `0x1da4e3…`, then code cell lock burned to `0x0000…0000` Secp256k1 zero-args lock).
2. Under **Watchlist**, click **`Import JSON`** and load [`evidence/testnet-pudge/watchlist-baseline.json`](./evidence/testnet-pudge/watchlist-baseline.json), then click **`Check all`** to verify live **`Code upgraded!`** and **`Authority changed!`** diff alerts against Pudge Testnet.

## Configuration

The app automatically tries public `ckbapp.dev` and `ckb.dev` RPC and indexer endpoints with automatic failover (`CKB_RPC_TIMEOUT_MS` defaults to `5500` ms per attempt). Set these optional server environment variables to override endpoints or timeouts:

```text
CKB_MAINNET_RPC_URL
CKB_MAINNET_RPC_FALLBACK_URL
CKB_MAINNET_INDEXER_URL
CKB_MAINNET_INDEXER_FALLBACK_URL
CKB_TESTNET_RPC_URL
CKB_TESTNET_RPC_FALLBACK_URL
CKB_TESTNET_INDEXER_URL
CKB_TESTNET_INDEXER_FALLBACK_URL
CKB_RPC_TIMEOUT_MS
```

Provider rate limits and availability can affect results. Address scans return at most 500 cells, Type ID searches inspect at most 2,000 live Type ID cells, and history follows at most 25 versions or 100 transaction lookups. A capped result does not prove that no other match exists.

The API exposes `GET /api/health?network=mainnet|testnet` plus `POST /api/analyze`, `POST /api/scan`, and `POST /api/tx`. Lookup responses are cached (with in-flight coalescing) for 60 seconds and rate limited per identity (60 req/min). Set `TRUST_PROXY_IP=true` only behind a trusted proxy that overwrites `X-Forwarded-For`; otherwise the limit is shared by all visitors on an app instance (or uses `X-Forwarded-For` automatically when `VERCEL` or `RAILWAY_ENVIRONMENT` is set).

## Project status

V3 + Pre-Sign Guard Preview is a read-only inspection prototype. Chain analysis is bounded and read-only. Watchlist tags and CCC Guard simulation tiers are investigation aids, not automatic risk verdicts, wallet extensions, or security audits.

## License

Released under the [MIT License](./LICENSE).

## References

- [CKB: Data hash vs. type hash](https://docs.nervos.org/docs/tech-explanation/data-type-diff)
- [CKB: Recommended script upgrade workflow](https://docs.nervos.org/docs/script/script-upgrade-workflow)
- [CKB Contract Flow](https://github.com/gpBlockchain/ckb-contract-flow-html)

## Contributing

Issues and focused pull requests are welcome. Please include reproducible steps for bug reports and avoid submitting secrets, private keys, or wallet recovery phrases.
