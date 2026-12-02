import { lookupKnownScript, type KnownNetwork } from './known-scripts.ts'
import type { HashType } from './vm-semantics.ts'

export type LockAuthorityMode =
  | 'frozen'
  | 'open-anyone'
  | 'single-sig'
  | 'multisig'
  | 'ecosystem-wallet'
  | 'unknown'

export type LockAuthorityDetails = {
  authority_mode: LockAuthorityMode
  known_id: string | null
  label: string
  timelock: {
    active: boolean
    mode: 'absolute' | 'relative'
    metric: 'block' | 'epoch' | 'timestamp' | 'reserved'
    value: string
    display_en: string
    display_vi: string
  } | null
  multisig: {
    verified: boolean
    threshold: number
    signers: number
    require_first_n: number
  } | null
  omnilock_auth_mode: string | null
  summary_en: string
  summary_vi: string
}

export type MinimalLockScript = {
  code_hash: string
  hash_type: HashType
  args: string
}

const ZERO_CODE_HASH = `0x${'0'.repeat(64)}`
const ZERO_20B_ARGS = `0x${'0'.repeat(40)}`
const SECP256K1_CODE_HASH = '0x9bd7e06f3ecf4be0f2fcd2188b23f1b9fcc88e5d4b65a8637b17723bbda3cce8'

/**
 * Detect unspendable / burn lock patterns used to permanently freeze CKB code cells.
 */
export function detectBurnOrOpenLock(
  lock: MinimalLockScript,
  network: KnownNetwork,
): Pick<LockAuthorityDetails, 'authority_mode' | 'known_id' | 'label' | 'summary_en' | 'summary_vi'> | null {
  const codeHash = lock.code_hash.toLowerCase()
  const args = lock.args.toLowerCase()
  const known = lookupKnownScript(lock, network)

  if (codeHash === ZERO_CODE_HASH) {
    return {
      authority_mode: 'frozen',
      known_id: 'ZeroLock',
      label: 'Zero code_hash burn lock',
      summary_en: 'Code cell uses an all-zero code_hash burn lock (unspendable under CKB consensus, freezing upgrades).',
      summary_vi: 'Code cell dùng burn lock toàn số 0 (không thể chi tiêu theo đồng thuận CKB, đóng băng nâng cấp).',
    }
  }

  if (
    codeHash === SECP256K1_CODE_HASH &&
    lock.hash_type === 'type' &&
    args.startsWith(ZERO_20B_ARGS)
  ) {
    return {
      authority_mode: 'frozen',
      known_id: 'Secp256k1BurnLock',
      label: 'Secp256k1 zero-args burn lock',
      summary_en: 'Code cell uses secp256k1-blake160 with an all-zero 20-byte key hash (conventional CKB unspendable burn address).',
      summary_vi: 'Code cell dùng secp256k1-blake160 với khóa 20-byte toàn số 0 (địa chỉ đốt không thể chi tiêu theo quy ước CKB).',
    }
  }

  if (known?.id === 'TypeBurnLock') {
    return {
      authority_mode: 'frozen',
      known_id: known.id,
      label: known.label,
      summary_en: 'Code cell uses TypeBurnLock; spending requires burning the referenced Type Script.',
      summary_vi: 'Code cell dùng TypeBurnLock; chỉ chi tiêu được khi đốt Type Script tham chiếu.',
    }
  }

  if (known?.id === 'AlwaysSuccess' || known?.caution === 'open-lock') {
    return {
      authority_mode: 'open-anyone',
      known_id: known.id,
      label: known.label,
      summary_en: 'Code cell uses AlwaysSuccess: any actor can satisfy this lock without a signature (only Type Script rules constrain updates).',
      summary_vi: 'Code cell dùng AlwaysSuccess: bất kỳ ai cũng vượt qua lock này mà không cần chữ ký (chỉ còn Type Script ràng buộc).',
    }
  }

  return null
}
