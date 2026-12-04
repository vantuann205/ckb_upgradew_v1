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
