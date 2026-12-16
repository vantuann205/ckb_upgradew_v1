# CKB Testnet (Pudge) Type ID Upgrade & Lock-Burn Evidence

This folder contains reproducible, live on-chain **CKB Testnet (Pudge)** Type ID contract deployments created to independently verify **CKB Upgrade Watch** against real code upgrades (`data_hash` changes), authority lock freezing (`Secp256k1 zero-args burn lock`), and Trust-On-First-Use (TOFU) Watchlist diff detection.

## Compiled CKB-JS-VM Bytecode Versions

| Version | Source | Bytecode | Size | `data_hash` (blake2b-256) | Policy Change |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `v1.0.0` | [cell-policy-v1.ts](./contracts/cell-policy-v1.ts) | [cell-policy-v1.bc](./artifacts/cell-policy-v1.bc) | 1,518 B | `0xcfb6c424e1608a99ecd3dc8bb78c1c56beb3729fe612498864ab92073171197d` | Requires `>= 100 CKB` per group output |
| `v1.1.0` | [cell-policy-v2.ts](./contracts/cell-policy-v2.ts) | [cell-policy-v2.bc](./artifacts/cell-policy-v2.bc) | 1,782 B | `0x1da4e3a310260ce0e06535727401df323a4d0e391d7b540c76e2660796e2b211` | Raises floor to `>= 150 CKB`, caps outputs at `8`, validates `"CPV2"` prefix |

---

## Contract 1 — 3-Version Frozen Lifecycle (`Deploy v1 -> Upgrade data_hash v2 -> Burn Lock v3`)

- **Consumer Script (`hash_type: "type"`):**
  ```json
  {
    "code_hash": "0x8492b59efa582773151c0e5126a5386240a5604c9479fe0c75ad066194594ca3",
    "hash_type": "type",
    "args": "0x"
  }
  ```
- **Type ID Args:** `0xc80ad2a2377a822fdbe9e7065a766ab089454e00e0731a1c2f3f3da7ec1b68e1`

| Step | Action | Block | `data_hash` | Code Cell Lock | Transaction |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | Deploy `v1.bc` | `0x1651eed` | `0xcfb6c4…71197d` | Single-sig (`ckt1qz…tcyd8`) | [0x9de4be…f2588](https://pudge.explorer.nervos.org/transaction/0x9de4be374dfcc58d9dfda753ee632d359dca45752410ccca7122547a9cdf2588) |
| 2 | Upgrade to `v2.bc` | `0x1651ef2` | `0x1da4e3…e2b211` | Single-sig (`ckt1qz…tcyd8`) | [0x93d1ed…51206](https://pudge.explorer.nervos.org/transaction/0x93d1edcabcc283a8cf753656984db09140a0da17a0b74ef1383d3572c0951206) |
| 3 | Transfer lock to zero-args burn address | `0x1651ef8` | `0x1da4e3…e2b211` | **Frozen** (`0x0000…0000` args) | [0x286c57…ac97e](https://pudge.explorer.nervos.org/transaction/0x286c57053e0748ffb6b313242013531351758afb5ac1cae1fd734c73111ac97e) |

**Expected verification result in CKB Upgrade Watch (`Testnet`):**
- Lock authority classified as **Frozen** (`Secp256k1 zero-args burn lock`).
- **History** tab renders all **3 verified versions** showing the exact `data_hash` transition from Step 1 to Step 2 and the lock transfer at Step 3.
- CCC Pre-Sign Guard classifies it as `Fixed Custom` (green/blue notice instead of upgradeable warning, because future upgrades are permanently locked).

---

## Contract 2 — 2-Version Active Upgradeable Lifecycle (`Deploy v1 -> Upgrade data_hash v2`)

- **Consumer Script (`hash_type: "type"`):**
  ```json
  {
    "code_hash": "0x06315cfa4a5d4e6463119fa412246e903386394bc397ef0e6446d76d4af02e10",
    "hash_type": "type",
    "args": "0x"
  }
  ```
- **Type ID Args:** `0xa4473d34dd536b3b45675b1f66960654b5652295964ba4ebfc3c644a34878cfc`

| Step | Action | Block | `data_hash` | Code Cell Lock | Transaction |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | Deploy `v1.bc` | `0x1651efc` | `0xcfb6c4…71197d` | Single-sig (`ckt1qz…tcyd8`) | [0x0616a5…0a2de](https://pudge.explorer.nervos.org/transaction/0x0616a50b60cde803a707be0e474ad926710686e3b0790aa9735775beb970a2de) |
| 2 | Upgrade to `v2.bc` | `0x1651f01` | `0x1da4e3…e2b211` | Single-sig (`ckt1qz…tcyd8`) | [0xb2d82b…1a0fa](https://pudge.explorer.nervos.org/transaction/0xb2d82b70b1988534de99368b1498d2a182d3a8faad1b096cfe0a9d759e91a0fa) |

---

## 30-Second Watchlist TOFU & Authority Diff Verification

1. Open [ckbwatch.dpaii.id.vn](https://ckbwatch.dpaii.id.vn/) (or click **`Sample: Testnet Lifecycle`** directly in the Pre-sign Guard hero card to inspect Contract 1 in 1 click).
2. Under **Watchlist**, click **`Import JSON`** and upload [`watchlist-baseline.json`](./watchlist-baseline.json) (which pins Contract 2 at `v1` and Contract 1 at pre-burn `v2`).
3. Click **`Check all`**:
   - Contract 2 (`0x06315cfa…`) flags **`Code upgraded!`** (`data_hash` changed from `0xcfb6c4…` to `0x1da4e3…`). Click **Analyze** on it to see the `Critical` TOFU Pre-Sign Guard alert.
   - Contract 1 (`0x8492b59e…`) flags **`Authority changed!`** (single-sig lock transitioned to frozen Secp256k1 zero-args burn lock).

Full structured metadata is saved in [`manifest.json`](./manifest.json).
