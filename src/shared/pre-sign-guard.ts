import type { KnownScriptMatch } from './known-scripts.ts'
import type { LockAuthorityDetails } from './lock-authority.ts'
import type { VmReferenceInfo, HashType } from './vm-semantics.ts'

export type GuardPolicy = 'off' | 'smart' | 'strict'
export type GuardLevel = 'standard' | 'fixed-custom' | 'upgradeable-custom' | 'critical'

export type GuardReason = {
  en: string
  vi: string
}

export type GuardItem = {
  role: string
  script: { code_hash: string; hash_type: HashType; args: string }
  level: GuardLevel
  known_label: string | null
  vm_version: string
  reasons: GuardReason[]
}

export type GuardAction = 'bypassed' | 'silent-pass' | 'notice' | 'warn-before-sign' | 'block-recommended'

export type PreSignGuardReport = {
  policy: GuardPolicy
  overall_level: GuardLevel
  action: GuardAction
  would_prompt: boolean
  headline_en: string
  headline_vi: string
  connector_note_en: string
  connector_note_vi: string
  items: GuardItem[]
}

const LEVEL_RANK: Record<GuardLevel, number> = {
  'standard': 0,
  'fixed-custom': 1,
  'upgradeable-custom': 2,
  'critical': 3,
}

export function maxGuardLevel(levels: GuardLevel[]): GuardLevel {
  let best: GuardLevel = 'standard'
  for (const level of levels) {
    if (LEVEL_RANK[level] > LEVEL_RANK[best]) best = level
  }
  return best
}

/**
 * Determine how a CCC wallet connector extension acts for a given policy and classification tier.
 */
export function decideGuardAction(
  policy: GuardPolicy,
  level: GuardLevel,
): { action: GuardAction; would_prompt: boolean; connector_note_en: string; connector_note_vi: string } {
  if (policy === 'off') {
    return {
      action: 'bypassed',
      would_prompt: false,
      connector_note_en: 'CCC Guard Off: transaction passes directly to the wallet without pre-sign inspection.',
      connector_note_vi: 'CCC Guard đang Tắt: giao dịch chuyển thẳng tới ví mà không kiểm tra trước khi ký.',
    }
  }

  if (policy === 'smart') {
    if (level === 'standard') {
      return {
        action: 'silent-pass',
        would_prompt: false,
        connector_note_en: 'CCC Smart Mode: accepted standard script detected — no extra popup interrupts the user.',
        connector_note_vi: 'Chế độ Thông minh (Smart): khớp script chuẩn được công nhận — cho qua êm, không làm phiền popup.',
      }
    }
    if (level === 'fixed-custom') {
      return {
        action: 'notice',
        would_prompt: false,
        connector_note_en: 'CCC Smart Mode: non-standard script with fixed or frozen code — subtle info badge shown in wallet summary.',
        connector_note_vi: 'Chế độ Thông minh (Smart): script ngoài danh mục chuẩn nhưng mã cố định/đóng băng — chỉ hiện nhãn thông tin nhẹ.',
      }
    }
    if (level === 'upgradeable-custom') {
      return {
        action: 'warn-before-sign',
        would_prompt: true,
        connector_note_en: 'CCC Smart Mode: pre-sign confirmation prompt triggered — non-standard upgradeable or unresolved Type reference.',
        connector_note_vi: 'Chế độ Thông minh (Smart): bật cảnh báo trước khi ký — gặp script lạ có khả năng nâng cấp hoặc chưa xác minh.',
      }
    }
    return {
      action: 'block-recommended',
      would_prompt: true,
      connector_note_en: 'CCC Smart Mode: high-attention warning triggered — code/authority changed since saved snapshot or open AlwaysSuccess lock.',
      connector_note_vi: 'Chế độ Thông minh (Smart): bật cảnh báo đỏ trước khi ký — code/quyền nâng cấp vừa đổi hoặc gặp lock mở AlwaysSuccess.',
    }
  }

  // Strict policy: always present pre-sign contract breakdown before opening wallet.
  if (level === 'critical') {
    return {
      action: 'block-recommended',
      would_prompt: true,
      connector_note_en: 'CCC Strict Mode: high-attention warning triggered — review critical findings before signing.',
      connector_note_vi: 'Chế độ Nghiêm ngặt (Strict): bật cảnh báo đỏ — bắt buộc rà soát phát hiện quan trọng trước khi ký.',
    }
  }
  return {
    action: 'warn-before-sign',
    would_prompt: true,
    connector_note_en: 'CCC Strict Mode: always displays full script & authority breakdown before handing off to the wallet.',
    connector_note_vi: 'Chế độ Nghiêm ngặt (Strict): luôn hiện bảng tóm tắt script & quyền nâng cấp trước khi mở ví.',
  }
}

export function buildGuardSummary(policy: GuardPolicy, items: GuardItem[]): PreSignGuardReport {
  const overall = items.length ? maxGuardLevel(items.map((i) => i.level)) : 'standard'
  const decision = decideGuardAction(policy, overall)

  const headlineMap: Record<GuardLevel, { en: string; vi: string }> = {
    standard: {
      en: 'Standard · Accepted ecosystem script',
      vi: 'Chuẩn · Script hệ sinh thái được công nhận',
    },
    'fixed-custom': {
      en: 'Non-standard · Fixed binary or frozen code cell',
      vi: 'Ngoài chuẩn · Mã nhị phân cố định hoặc đã đóng băng',
    },
    'upgradeable-custom': {
      en: 'Non-standard · Upgradeable or unverified Type Script',
      vi: 'Ngoài chuẩn · Có thể nâng cấp hoặc chưa xác minh Type cell',
    },
    critical: {
      en: 'High attention · Code changed or open lock detected',
      vi: 'Chú ý cao · Code/quyền vừa thay đổi hoặc lock mở nguy hiểm',
    },
  }

  return {
    policy,
    overall_level: overall,
    action: decision.action,
    would_prompt: decision.would_prompt,
    headline_en: headlineMap[overall].en,
    headline_vi: headlineMap[overall].vi,
    connector_note_en: decision.connector_note_en,
    connector_note_vi: decision.connector_note_vi,
    items,
  }
}

export type GuardScriptInput = {
  script: { code_hash: string; hash_type: HashType; args: string }
  known_script?: KnownScriptMatch | null
  vm_info?: VmReferenceInfo
  reference?: 'fixed' | 'type'
  code_cell?: {
    lock_details?: LockAuthorityDetails | null
  } | null
  current_data_hash?: string | null
  history?: { reason?: string | null; versions?: unknown[] }
  diff?: { kind: 'unverified' | 'unchanged' | 'code-upgraded' | 'authority-changed' | 'cell-moved'; summary_en?: string; summary_vi?: string } | null
}

/**
 * Classify a single CKB script interaction into 4 Pre-Sign Guard tiers.
 */
export function classifySingleScriptGuardItem(
  input: GuardScriptInput,
  role = 'script',
): GuardItem {
  const reasons: GuardReason[] = []
  const vmVersion = input.vm_info?.vm_version ?? (input.script.hash_type === 'type' ? 'Current CKB-VM (type-resolved)' : `CKB-VM (${input.script.hash_type})`)
  const known = input.known_script ?? null
  const lockDetails = input.code_cell?.lock_details ?? null

  if (input.diff?.kind === 'code-upgraded' || input.diff?.kind === 'authority-changed') {
    reasons.push({
      en: input.diff.summary_en || `TOFU / Watchlist change detected: ${input.diff.kind}.`,
      vi: input.diff.summary_vi || `Phát hiện thay đổi so với snapshot đã ghim: ${input.diff.kind}.`,
    })
    return {
      role,
      script: input.script,
      level: 'critical',
      known_label: known?.label ?? null,
      vm_version: vmVersion,
      reasons,
    }
  }

  if (known?.caution === 'open-lock' || lockDetails?.authority_mode === 'open-anyone') {
    reasons.push({
      en: lockDetails?.summary_en || known?.summary_en || 'AlwaysSuccess / open lock allows anyone to spend without signature verification.',
      vi: lockDetails?.summary_vi || known?.summary_vi || 'Lock AlwaysSuccess cho phép bất kỳ ai chi tiêu mà không cần chữ ký.',
    })
    return {
      role,
      script: input.script,
      level: 'critical',
      known_label: known?.label ?? lockDetails?.label ?? null,
      vm_version: vmVersion,
      reasons,
    }
  }

  if (input.history?.reason && input.history.reason.includes('Multiple matching')) {
    reasons.push({
      en: 'Multiple live Type ID code cells matched this hash — authority is ambiguous.',
      vi: 'Tìm thấy nhiều live Type ID code cell khớp mã băm — quyền kiểm soát không đồng nhất.',
    })
    return {
      role,
      script: input.script,
      level: 'critical',
      known_label: known?.label ?? null,
      vm_version: vmVersion,
      reasons,
    }
  }

  if (known?.is_standard) {
    reasons.push({
      en: `Matches accepted standard script "${known.label}".`,
      vi: `Khớp script chuẩn được công nhận "${known.label}".`,
    })
    if (lockDetails) {
      reasons.push({ en: lockDetails.summary_en, vi: lockDetails.summary_vi })
    }
    return {
      role,
      script: input.script,
      level: 'standard',
      known_label: known.label,
      vm_version: vmVersion,
      reasons,
    }
  }

  if (input.script.hash_type !== 'type') {
    reasons.push({
      en: `Non-standard script, but code reference is fixed via ${input.script.hash_type} (${vmVersion}) and cannot be swapped.`,
      vi: `Script ngoài danh mục chuẩn, nhưng tham chiếu cố định bằng ${input.script.hash_type} (${vmVersion}) nên không thể tráo code.`,
    })
    return {
      role,
      script: input.script,
      level: 'fixed-custom',
      known_label: null,
      vm_version: vmVersion,
      reasons,
    }
  }

  if (lockDetails?.authority_mode === 'frozen') {
    reasons.push({
      en: `Non-standard type script, but its live code cell is frozen (${lockDetails.label}).`,
      vi: `Script type ngoài danh mục chuẩn, nhưng code cell hiện tại đã đóng băng (${lockDetails.label}).`,
    })
    return {
      role,
      script: input.script,
      level: 'fixed-custom',
      known_label: null,
      vm_version: vmVersion,
      reasons,
    }
  }

  if (lockDetails) {
    reasons.push({
      en: `Non-standard type-hash script with active code cell lock: ${lockDetails.summary_en}`,
      vi: `Script type-hash ngoài chuẩn có lock đang hoạt động: ${lockDetails.summary_vi}`,
    })
  } else {
    reasons.push({
      en: 'Non-standard type-hash script without a verified frozen code cell lock.',
      vi: 'Script type-hash ngoài danh mục chuẩn và chưa xác minh được code cell đã đóng băng.',
    })
  }

  return {
    role,
    script: input.script,
    level: 'upgradeable-custom',
    known_label: known?.label ?? null,
    vm_version: vmVersion,
    reasons,
  }
}

export function evaluateScriptGuard(
  input: GuardScriptInput,
  policy: GuardPolicy = 'smart',
): PreSignGuardReport {
  const item = classifySingleScriptGuardItem(input, 'script')
  return buildGuardSummary(policy, [item])
}

export type GuardAddressScanInput = {
  lock: { code_hash: string; hash_type: HashType; args: string }
  lock_known_script?: KnownScriptMatch | null
  lock_details?: LockAuthorityDetails | null
  scripts: Array<{
    script: { code_hash: string; hash_type: HashType; args: string }
    known_script?: KnownScriptMatch | null
    vm_info?: VmReferenceInfo
  }>
}

/**
 * Evaluate a CKB address scan (lock script + live Type Scripts held at the address) for Pre-Sign Guard.
 */
export function evaluateAddressGuard(
  scan: GuardAddressScanInput,
  policy: GuardPolicy = 'smart',
): PreSignGuardReport {
  const items: GuardItem[] = [
    classifySingleScriptGuardItem({
      script: scan.lock,
      known_script: scan.lock_known_script,
      code_cell: scan.lock_details ? { lock_details: scan.lock_details } : null,
    }, 'address-lock'),
  ]

  for (const row of scan.scripts) {
    items.push(
      classifySingleScriptGuardItem({
        script: row.script,
        known_script: row.known_script,
        vm_info: row.vm_info,
      }, 'cell-type'),
    )
  }

  return buildGuardSummary(policy, items)
}

export type GuardTransactionInput = {
  scripts: Array<{
    role: string
    script: { code_hash: string; hash_type: HashType; args: string }
    known_script?: KnownScriptMatch | null
    vm_info?: VmReferenceInfo
    lock_details?: LockAuthorityDetails | null
    matched_code_cell?: {
      lock_details?: LockAuthorityDetails | null
    } | null
  }>
}

/**
 * Evaluate all grouped input/output scripts of a CKB transaction for Pre-Sign Guard.
 */
export function evaluateTransactionGuard(
  tx: GuardTransactionInput,
  policy: GuardPolicy = 'smart',
): PreSignGuardReport {
  const items: GuardItem[] = tx.scripts.map((entry) => {
    const isLock = entry.role === 'input-lock' || entry.role === 'output-lock'
    const lockDetails = isLock ? entry.lock_details : entry.matched_code_cell?.lock_details
    return classifySingleScriptGuardItem({
      script: entry.script,
      known_script: entry.known_script,
      vm_info: entry.vm_info,
      code_cell: lockDetails ? { lock_details: lockDetails } : null,
    }, entry.role)
  })

  return buildGuardSummary(policy, items)
}

export type DetectedInput =
  | { kind: 'address'; value: string }
  | { kind: 'tx'; value: string }
  | { kind: 'script'; value: string }
  | { kind: 'invalid'; reason_en: string; reason_vi: string }

/**
 * Auto-detect whether user pasted a CKB address, 32-byte tx_hash, or Script JSON object.
 */
export function detectInspectInput(raw: string): DetectedInput {
  const trimmed = raw.trim()
  if (!trimmed) {
    return {
      kind: 'invalid',
      reason_en: 'Paste a CKB address (ckb1… / ckt1…), a transaction hash (0x…), or a Script JSON object.',
      reason_vi: 'Hãy dán địa chỉ ví CKB (ckb1… / ckt1…), transaction hash (0x…) hoặc Script JSON.',
    }
  }
  if (/^(?:ckb1|ckt1)[0-9a-zA-Z]{20,}$/.test(trimmed)) {
    return { kind: 'address', value: trimmed }
  }
  if (/^0x[\da-fA-F]{64}$/.test(trimmed)) {
    return { kind: 'tx', value: trimmed.toLowerCase() }
  }
  if (trimmed.startsWith('{')) {
    return { kind: 'script', value: trimmed }
  }
  return {
    kind: 'invalid',
    reason_en: 'Unrecognized input. Enter a ckb1/ckt1 address, 0x + 64 hex tx_hash, or Script JSON.',
    reason_vi: 'Không nhận diện được định dạng. Nhập địa chỉ ckb1/ckt1, tx_hash 0x + 64 ký tự hex hoặc Script JSON.',
  }
}

export type GuardDemoScenario = {
  id: 'standard-joyid' | 'standard-xudt' | 'custom-fixed-data2' | 'silent-upgrade-tofu' | 'risky-always-success'
  label_en: string
  label_vi: string
  network: 'mainnet' | 'testnet'
  input_text: string
  simulated_diff?: {
    kind: 'code-upgraded'
    summary_en: string
    summary_vi: string
    previous_data_hash: string
    current_data_hash: string
  }
}

export const GUARD_DEMO_SCENARIOS: GuardDemoScenario[] = [
  {
    id: 'standard-joyid',
    label_en: '1. Standard JoyID (Live)',
    label_vi: '1. JoyID chuẩn (Live)',
    network: 'mainnet',
    input_text: JSON.stringify({
      code_hash: '0xd00c84f0ec8fd441c38bc3f87a371f547190f2fcff88e642bc5bf54b9e318323',
      hash_type: 'type',
      args: '0x',
    }, null, 2),
  },
  {
    id: 'standard-xudt',
    label_en: '2. Standard xUDT',
    label_vi: '2. xUDT chuẩn',
    network: 'mainnet',
    input_text: JSON.stringify({
      code_hash: '0x50bd8d6680b8b9cf98b73f3c08faf8b2a21914311954118ad6609be6e78a1b95',
      hash_type: 'data1',
      args: '0x',
    }, null, 2),
  },
  {
    id: 'custom-fixed-data2',
    label_en: '3. Custom fixed (data2)',
    label_vi: '3. Custom cố định (data2)',
    network: 'mainnet',
    input_text: JSON.stringify({
      code_hash: `0x${'2'.repeat(64)}`,
      hash_type: 'data2',
      args: '0x',
    }, null, 2),
  },
  {
    id: 'silent-upgrade-tofu',
    label_en: '4. Silent upgrade (TOFU)',
    label_vi: '4. Nâng cấp ngầm (TOFU)',
    network: 'mainnet',
    input_text: JSON.stringify({
      code_hash: `0x${'9'.repeat(64)}`,
      hash_type: 'type',
      args: '0x01',
    }, null, 2),
    simulated_diff: {
      kind: 'code-upgraded',
      previous_data_hash: `0x${'a'.repeat(64)}`,
      current_data_hash: `0x${'b'.repeat(64)}`,
      summary_en: 'Simulated TOFU alert: live code cell data_hash changed from 0xaaaa… to 0xbbbb… since your last pinned interaction.',
      summary_vi: 'Mô phỏng cảnh báo TOFU: data_hash của code cell đã đổi từ 0xaaaa… sang 0xbbbb… kể từ lần ghim trước.',
    },
  },
  {
    id: 'risky-always-success',
    label_en: '5. AlwaysSuccess lock',
    label_vi: '5. Lock AlwaysSuccess',
    network: 'mainnet',
    input_text: JSON.stringify({
      code_hash: '0x3b521cc4b552f109d092d8cc468a8048acb53c5952dbe769d2b2f9cf6e47f7f1',
      hash_type: 'data1',
      args: '0x',
    }, null, 2),
  },
]
