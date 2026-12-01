import type { HashType } from './vm-semantics.ts'

export type KnownNetwork = 'mainnet' | 'testnet'
export type ScriptCategory =
  | 'system-lock'
  | 'wallet-lock'
  | 'fungible-token'
  | 'digital-object'
  | 'dao'
  | 'utility-lock'
  | 'vm'

export type TypeIdRef = {
  code_hash: string
  hash_type: HashType
  args: string
}

export type KnownDeployment = {
  code_hash: string
  hash_type: HashType
  type_id_script?: TypeIdRef
  known_out_point?: { tx_hash: string; index: number }
}

export type KnownScriptEntry = {
  id: string
  label: string
  category: ScriptCategory
  is_standard: boolean
  caution?: 'open-lock'
  summary_en: string
  summary_vi: string
  deployments: Partial<Record<KnownNetwork, KnownDeployment>>
}

export type KnownScriptMatch = {
  id: string
  label: string
  category: ScriptCategory
  is_standard: boolean
  caution?: 'open-lock'
  summary_en: string
  summary_vi: string
  type_id_script: TypeIdRef | null
  known_out_point: { tx_hash: string; index: number } | null
}

const TYPE_ID_CODE_HASH = '0x00000000000000000000000000000000000000000000000000545950455f4944'

export const CORE_SYSTEM_SCRIPTS: KnownScriptEntry[] = [
  {
    id: 'Secp256k1Blake160',
    label: 'Secp256k1',
    category: 'system-lock',
    is_standard: true,
    summary_en: 'Standard Nervos CKB single-signature secp256k1-blake160 lock.',
    summary_vi: 'Lock chữ ký đơn chuẩn secp256k1-blake160 của Nervos CKB.',
    deployments: {
      mainnet: {
        code_hash: '0x9bd7e06f3ecf4be0f2fcd2188b23f1b9fcc88e5d4b65a8637b17723bbda3cce8',
        hash_type: 'type',
      },
      testnet: {
        code_hash: '0x9bd7e06f3ecf4be0f2fcd2188b23f1b9fcc88e5d4b65a8637b17723bbda3cce8',
        hash_type: 'type',
      },
    },
  },
  {
    id: 'Secp256k1Multisig',
    label: 'Multisig',
    category: 'system-lock',
    is_standard: true,
    summary_en: 'Standard Nervos CKB M-of-N multisig lock with optional 8-byte since timelock.',
    summary_vi: 'Lock đa chữ ký chuẩn M-of-N của Nervos CKB (có thể kèm timelock 8 byte).',
    deployments: {
      mainnet: {
        code_hash: '0x5c5069eb0857efc65e1bca0c07df34c31663b3622fd3876c876320fc9634e2a8',
        hash_type: 'type',
      },
      testnet: {
        code_hash: '0x5c5069eb0857efc65e1bca0c07df34c31663b3622fd3876c876320fc9634e2a8',
        hash_type: 'type',
      },
    },
  },
  {
    id: 'Secp256k1MultisigV2Beta',
    label: 'Multisig V2 Beta',
    category: 'system-lock',
    is_standard: true,
    summary_en: 'Updated CKB secp256k1 multisig lock (V2 Beta deployment).',
    summary_vi: 'Lock đa chữ ký secp256k1 cập nhật (bản V2 Beta).',
    deployments: {
      mainnet: {
        code_hash: '0xd1a9f877aed3f5e07cb9c52b61ab96d06f250ae6883cc7f0a2423db0976fc821',
        hash_type: 'type',
      },
      testnet: {
        code_hash: '0x765b3ed6ae264b335d07e73ac332bf2c0f38f8d3340ed521cb447b4c42dd5f09',
        hash_type: 'type',
      },
    },
  },
  {
    id: 'Secp256k1MultisigV2',
    label: 'Multisig V2',
    category: 'system-lock',
    is_standard: true,
    summary_en: 'Fixed data1 CKB secp256k1 multisig V2 lock with enhanced since handling.',
    summary_vi: 'Lock đa chữ ký secp256k1 V2 cố định (data1), cải tiến xử lý timelock.',
    deployments: {
      mainnet: {
        code_hash: '0x36c971b8d41fbd94aabca77dc75e826729ac98447b46f91e00796155dddb0d29',
        hash_type: 'data1',
      },
      testnet: {
        code_hash: '0x36c971b8d41fbd94aabca77dc75e826729ac98447b46f91e00796155dddb0d29',
        hash_type: 'data1',
      },
    },
  },
  {
    id: 'AnyoneCanPay',
    label: 'AnyoneCanPay',
    category: 'system-lock',
    is_standard: true,
    summary_en: 'Standard Anyone-Can-Pay lock permitting minimum-threshold top-ups without owner signature.',
    summary_vi: 'Lock Anyone-Can-Pay chuẩn cho phép người gửi nạp thêm tiền mà không cần chữ ký người nhận.',
    deployments: {
      mainnet: {
        code_hash: '0xd369597ff47f29fbc0d47d2e3775370d1250b85140c670e4718af712983a2354',
        hash_type: 'type',
      },
      testnet: {
        code_hash: '0x3419a1c09eb2567f6552ee7a8ecffd64155cffe0f1796e6e61ec088d740c1356',
        hash_type: 'type',
      },
    },
  },
  {
    id: 'NervosDao',
    label: 'Nervos DAO',
    category: 'dao',
    is_standard: true,
    summary_en: 'Official Nervos DAO protocol type script for CKB inflation-shielded deposits.',
    summary_vi: 'Type script giao thức Nervos DAO chính thức cho gửi tiết kiệm CKB.',
    deployments: {
      mainnet: {
        code_hash: '0x82d76d1b75fe2fd9a27dfbaa65a039221a380d76c926f378d3f81cf3e7e13f2e',
        hash_type: 'type',
        known_out_point: { tx_hash: '0xe2fb199810d49a4d8beec56718ba2593b665db9d52299a0f9e6e75416d73ff5c', index: 2 },
      },
      testnet: {
        code_hash: '0x82d76d1b75fe2fd9a27dfbaa65a039221a380d76c926f378d3f81cf3e7e13f2e',
        hash_type: 'type',
        known_out_point: { tx_hash: '0x8f8c79eb6671709633fe6a46de93c0fedc9c1b8a6527a18d3983879542635c9f', index: 2 },
      },
    },
  },
  {
    id: 'TypeId',
    label: 'Type ID',
    category: 'vm',
    is_standard: true,
    summary_en: 'Built-in CKB Type ID consensus script enforcing unique singleton identity across upgrades.',
    summary_vi: 'Script Type ID tích hợp trong đồng thuận CKB đảm bảo định danh duy nhất khi nâng cấp.',
    deployments: {
      mainnet: { code_hash: TYPE_ID_CODE_HASH, hash_type: 'type' },
      testnet: { code_hash: TYPE_ID_CODE_HASH, hash_type: 'type' },
    },
  },
]

export const KNOWN_SCRIPTS: KnownScriptEntry[] = [...CORE_SYSTEM_SCRIPTS]

/**
 * Look up a script against known CKB system and ecosystem scripts on the given network.
 */
export function lookupKnownScript(
  script: { code_hash: string; hash_type: HashType },
  network: KnownNetwork,
): KnownScriptMatch | null {
  const codeHash = script.code_hash.toLowerCase()
  for (const entry of KNOWN_SCRIPTS) {
    const dep = entry.deployments[network]
    if (!dep) continue
    if (dep.code_hash === codeHash && dep.hash_type === script.hash_type) {
      return {
        id: entry.id,
        label: entry.label,
        category: entry.category,
        is_standard: entry.is_standard,
        caution: entry.caution,
        summary_en: entry.summary_en,
        summary_vi: entry.summary_vi,
        type_id_script: dep.type_id_script ?? null,
        known_out_point: dep.known_out_point ?? null,
      }
    }
  }
  return null
}
