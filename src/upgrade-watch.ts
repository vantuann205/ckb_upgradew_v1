import {
  diffSnapshots,
  extractSnapshot,
  mergeSaved,
  normalizeSaved,
  parseShare,
  shareUrl,
  type SavedScript,
  type SessionItem,
  type SnapshotDiff,
  type WatchTag,
} from './watch-v2.ts'
import { lookupKnownScript } from './shared/known-scripts.ts'
import { describeVmReference } from './shared/vm-semantics.ts'
import {
  detectInspectInput,
  evaluateAddressGuard,
  evaluateScriptGuard,
  evaluateTransactionGuard,
  GUARD_DEMO_SCENARIOS,
  type GuardPolicy,
  type GuardScriptInput,
  type PreSignGuardReport,
} from './shared/pre-sign-guard.ts'
import { buildMarkdownReport } from './shared/report-markdown.ts'

export type HashType = 'data' | 'data1' | 'data2' | 'type'

export type CkbScript = {
  code_hash: string
  hash_type: HashType
  args: string
}

export type ScriptCheck = {
  script: CkbScript
  typeHashReference: boolean
  title: string
  summary: string
}

export const sampleTypeScript = JSON.stringify({
  code_hash: '0xd00c84f0ec8fd441c38bc3f87a371f547190f2fcff88e642bc5bf54b9e318323',
  hash_type: 'type',
  args: '0x',
}, null, 2)

export const sampleImmutableScript = JSON.stringify({
  code_hash: `0x${'2'.repeat(64)}`,
  hash_type: 'data1',
  args: '0x',
}, null, 2)

export const sampleXudtScript = JSON.stringify({
  code_hash: '0x50bd8d6680b8b9cf98b73f3c08faf8b2a21914311954118ad6609be6e78a1b95',
  hash_type: 'data1',
  args: '0x',
}, null, 2)

export function checkCkbScript(input: string): ScriptCheck {
  let value: unknown
  try {
    value = JSON.parse(input)
  } catch {
    throw new Error('Paste a valid JSON CKB Script object.')
  }

  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('The JSON must be a CKB Script object.')
  }

  const candidate = value as Record<string, unknown>
  const codeHash = candidate.code_hash
  const hashType = candidate.hash_type
  const args = candidate.args

  if (typeof codeHash !== 'string' || !/^0x[\da-fA-F]{64}$/.test(codeHash)) {
    throw new Error('code_hash must be 32 bytes written as 0x followed by 64 hex characters.')
  }
  if (hashType !== 'data' && hashType !== 'data1' && hashType !== 'data2' && hashType !== 'type') {
    throw new Error('hash_type must be data, data1, data2, or type.')
  }
  if (typeof args !== 'string' || args.length > 8_194 || !/^0x(?:[\da-fA-F]{2})*$/.test(args)) {
    throw new Error('args must be even-length hex data of no more than 4 KB.')
  }

  const script: CkbScript = { code_hash: codeHash.toLowerCase(), hash_type: hashType, args: args.toLowerCase() }
  return hashType === 'type'
    ? {
        script,
        typeHashReference: true,
        title: 'Type-hash reference needs a lock check',
        summary: 'This script uses a type-hash reference. A code cell lock authorizes spending; its Type Script also constrains replacement outputs. Analyze the live cell to inspect evidence.',
      }
    : {
        script,
        typeHashReference: false,
        title: 'Code reference is fixed',
        summary: `This ${hashType} reference points to a binary hash, so this script does not follow a replacement code cell.`,
      }
}

const WATCH_KEY = 'ckb-upgrade-watch:saved-scripts:v1'

function readSavedScripts(): SavedScript[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(WATCH_KEY) ?? '[]')
    return normalizeSaved(value)
  } catch {
    return []
  }
}

export function bindUpgradeWatch() {
  const vi = document.documentElement.lang === 'vi'
  const l = (en: string, translated: string) => vi ? translated : en
  const localizedMessage = (message: string) => {
    if (!vi) return message
    const translations: Record<string, string> = {
      'Paste a valid JSON CKB Script object.': 'Hãy dán một đối tượng CKB Script JSON hợp lệ.',
      'The JSON must be a CKB Script object.': 'JSON phải là đối tượng CKB Script.',
      'code_hash must be 32 bytes written as 0x followed by 64 hex characters.': 'code_hash phải gồm 32 byte: 0x và 64 ký tự hex.',
      'hash_type must be data, data1, data2, or type.': 'hash_type phải là data, data1, data2 hoặc type.',
      'args must be even-length hex data of no more than 4 KB.': 'args phải là dữ liệu hex có số ký tự chẵn, tối đa 4 KB.',
      'Enter a valid CKB address.': 'Hãy nhập địa chỉ CKB hợp lệ.',
      'This address is invalid or belongs to the other network.': 'Địa chỉ không hợp lệ hoặc thuộc mạng khác.',
      'The CKB data provider did not respond. Try again shortly.': 'Nhà cung cấp dữ liệu CKB không phản hồi. Hãy thử lại sau.',
      'The CKB data provider could not complete this lookup.': 'Nhà cung cấp dữ liệu CKB không thể hoàn tất tra cứu.',
      'History search stopped at the 100-request limit.': 'Đã dừng tìm lịch sử ở giới hạn 100 truy vấn.',
      'History search stopped at the 25-version limit.': 'Đã dừng tìm lịch sử ở giới hạn 25 phiên bản.',
      'More than one predecessor matched this Type Script.': 'Có nhiều cell trước đó khớp Type Script này.',
      'The full replacement history could not be verified.': 'Không thể xác minh toàn bộ lịch sử thay thế.',
      'Multiple matching live code cells were found.': 'Tìm thấy nhiều code cell hiện tại khớp.',
      'No matching live Type ID code cell was verified.': 'Chưa xác minh được Type ID code cell hiện tại khớp.',
      'Recognized CKB single-signature lock. The args value is a key fingerprint, not a verified real-world identity.': 'Đã nhận diện lock chữ ký đơn CKB. Giá trị args là dấu vân tay khóa, không phải danh tính thực đã xác minh.',
      'Custom or unclassified lock. This report shows its on-chain script but does not identify its controller.': 'Lock tùy chỉnh hoặc chưa phân loại. Báo cáo hiển thị script trên chain nhưng không xác định người kiểm soát.',
    }
    return translations[message] ?? message
  }
  const form = document.querySelector<HTMLFormElement>('#script-check-form')
  const input = document.querySelector<HTMLTextAreaElement>('#script-json')
  const status = document.querySelector<HTMLElement>('#check-status')
  const title = document.querySelector<HTMLElement>('#result-title')
  const summary = document.querySelector<HTMLElement>('#result-summary')
  const state = document.querySelector<HTMLElement>('#result-state')
  const breakdown = document.querySelector<HTMLElement>('#result-breakdown')
  const evidence = document.querySelector<HTMLElement>('#result-evidence')
  const scripts = document.querySelector<HTMLElement>('#result-scripts')
  const resultScroll = document.querySelector<HTMLElement>('#result-scroll')
  const addressInput = document.querySelector<HTMLInputElement>('#wallet-address')
  const networkInput = document.querySelector<HTMLSelectElement>('#network-select')
  const submitButton = document.querySelector<HTMLButtonElement>('#inspect-submit')
  const saveButton = document.querySelector<HTMLButtonElement>('#save-script')
  const savedList = document.querySelector<HTMLUListElement>('#saved-script-list')
  const sampleButtons = document.querySelectorAll<HTMLButtonElement>('[data-script-sample]')
  const scriptTxHintInput = document.querySelector<HTMLInputElement>('#script-tx-hint')
  const txHashInput = document.querySelector<HTMLInputElement>('#tx-hash-input')
  const copyReport = document.querySelector<HTMLButtonElement>('#copy-report')
  const copyMarkdown = document.querySelector<HTMLButtonElement>('#copy-markdown')
  const shareButton = document.querySelector<HTMLButtonElement>('#share-report')
  const checkAllButton = document.querySelector<HTMLButtonElement>('#check-all-watchlist')
  const exportButton = document.querySelector<HTMLButtonElement>('#export-watchlist')
  const importButton = document.querySelector<HTMLButtonElement>('#import-watchlist')
  const importInput = document.querySelector<HTMLInputElement>('#import-watchlist-file')
  const historyPanel = document.querySelector<HTMLElement>('#session-history')
  const chainHistory = document.querySelector<HTMLElement>('#chain-history')
  const jsonPanel = document.querySelector<HTMLElement>('#result-json')
  const compareInput = document.querySelector<HTMLTextAreaElement>('#compare-script-json')
  const compareButton = document.querySelector<HTMLButtonElement>('#compare-scripts')
  const compareOutput = document.querySelector<HTMLElement>('#compare-output')
  const rpcHealth = document.querySelector<HTMLElement>('#rpc-health')
  const modeButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-inspect-mode]')]
  const modeFields = [...document.querySelectorAll<HTMLElement>('[data-inspect-field]')]
  const guardTargetInput = document.querySelector<HTMLTextAreaElement>('#guard-target')
  const guardPolicyButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-guard-policy]')]
  const guardPresetButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-guard-preset]')]
  const guardCard = document.querySelector<HTMLElement>('#guard-verdict-card')
  const guardTier = document.querySelector<HTMLElement>('#guard-tier')
  const guardPolicyPill = document.querySelector<HTMLElement>('#guard-policy-pill')
  const guardHeadline = document.querySelector<HTMLElement>('#guard-headline')
  const guardConnector = document.querySelector<HTMLElement>('#guard-connector')
  const guardReasons = document.querySelector<HTMLUListElement>('#guard-reasons')
  if (!form || !input || !status || !title || !summary || !state || !breakdown || !evidence || !scripts || !addressInput || !networkInput || !submitButton || !saveButton || !savedList) return

  type InspectMode = 'guard' | 'script' | 'tx' | 'address'
  let mode: InspectMode = 'guard'
  let guardPolicy: GuardPolicy = 'smart'
  let simulatedGuardDiff: { kind: 'code-upgraded'; summary_en: string; summary_vi: string } | null = null
  let lastScript: CkbScript | null = null
  let busy = false
  let saved = readSavedScripts()
  let lastReport: Record<string, any> | null = null
  let lastGuardReport: PreSignGuardReport | null = null
  const watchDiffs = new Map<string, SnapshotDiff>()
  let sessions: SessionItem[] = []
  try { sessions = JSON.parse(sessionStorage.getItem('ckb-upgrade-watch:session:v2') ?? '[]') } catch { /* storage unavailable */ }
  if (!Array.isArray(sessions)) sessions = []
  sessions = sessions.filter(item => item && typeof item === 'object' && item.script && (item.network === 'mainnet' || item.network === 'testnet') && typeof item.at === 'string').slice(0, 5)

  const persistSaved = (next: SavedScript[]) => {
    localStorage.setItem(WATCH_KEY, JSON.stringify(next))
    saved = next
    renderSaved()
  }
  const copyText = async (value: string, message: string) => {
    try { await navigator.clipboard.writeText(value); status.textContent = message }
    catch { status.textContent = 'Clipboard access is unavailable. Copy the value manually.' }
  }
  const submitLabel = (currentMode: InspectMode) => {
    if (currentMode === 'guard') return l('Check before signing', 'Kiểm tra trước khi ký')
    if (currentMode === 'tx') return l('Inspect transaction', 'Kiểm tra giao dịch')
    if (currentMode === 'address') return l('Scan address', 'Quét địa chỉ')
    return l('Analyze script', 'Phân tích script')
  }
  const updateReport = (report: Record<string, any> | null) => {
    lastReport = report
    if (report && resultScroll) resultScroll.scrollTop = 0
    if (jsonPanel) jsonPanel.textContent = report ? JSON.stringify(report, null, 2) : l('No report yet.', 'Chưa có báo cáo.')
    if (copyReport) copyReport.disabled = !report
    if (copyMarkdown) copyMarkdown.disabled = !report
    if (shareButton) shareButton.disabled = !lastScript
  }
  const guardTierLabel = (level: PreSignGuardReport['overall_level']) => {
    if (level === 'standard') return l('Standard · Accepted', 'Chuẩn · Được công nhận')
    if (level === 'fixed-custom') return l('Custom · Fixed / Frozen', 'Tùy chỉnh · Cố định')
    if (level === 'upgradeable-custom') return l('Custom · Upgradeable', 'Tùy chỉnh · Có thể nâng cấp')
    return l('Critical · Attention', 'Cảnh báo đỏ · Chú ý')
  }
  const renderGuardCard = (guardReport: PreSignGuardReport | null) => {
    lastGuardReport = guardReport
    if (!guardCard || !guardTier || !guardPolicyPill || !guardHeadline || !guardConnector || !guardReasons) return
    if (!guardReport) {
      guardCard.hidden = true
      return
    }
    guardCard.hidden = false
    guardCard.dataset.guardLevel = guardReport.overall_level
    guardTier.textContent = guardTierLabel(guardReport.overall_level)
    guardPolicyPill.textContent = `CCC · ${guardReport.policy.toUpperCase()}${guardReport.would_prompt ? l(' · PROMPT', ' · CẢNH BÁO') : l(' · PASS', ' · QUA ÊM')}`
    guardHeadline.textContent = vi ? guardReport.headline_vi : guardReport.headline_en
    guardConnector.textContent = vi ? guardReport.connector_note_vi : guardReport.connector_note_en
    guardReasons.replaceChildren()
    const seenReasons = new Set<string>()
    for (const item of guardReport.items) {
      for (const reason of item.reasons) {
        const text = vi ? reason.vi : reason.en
        if (seenReasons.has(text)) continue
        seenReasons.add(text)
        const li = document.createElement('li')
        li.textContent = `${item.known_label ? `[${item.known_label}] ` : `[${item.role}] `}${text}`
        guardReasons.append(li)
        if (seenReasons.size >= 5) break
      }
      if (seenReasons.size >= 5) break
    }
  }
  const computeGuardForReport = (report: Record<string, any>): PreSignGuardReport | null => {
    if (report.kind === 'script') {
      const savedHit = saved.find((s) => s.network === report.network && JSON.stringify(s.script) === JSON.stringify(report.script))
      const liveSnap = extractSnapshot(report)
      const diff = simulatedGuardDiff ?? (savedHit?.snapshot && liveSnap ? diffSnapshots(savedHit.snapshot, liveSnap) : null)
      return evaluateScriptGuard({ ...(report as GuardScriptInput), diff }, guardPolicy)
    }
    if (report.kind === 'address') return evaluateAddressGuard(report as any, guardPolicy)
    if (report.kind === 'transaction') return evaluateTransactionGuard(report as any, guardPolicy)
    return null
  }
  const renderSessions = () => {
    if (!historyPanel) return
    historyPanel.replaceChildren()
    for (const item of sessions.slice(0, 5)) {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = `${new Date(item.at).toLocaleString()} · ${item.network} · ${item.script.code_hash.slice(0, 12)}…`
      button.addEventListener('click', () => {
        input.value = JSON.stringify(item.script, null, 2)
        networkInput.value = item.network
        modeButtons.find(button => button.dataset.inspectMode === 'script')?.click()
        void runAnalyze(item.script, item.network)
      })
      historyPanel.append(button)
    }
    if (!sessions.length) historyPanel.textContent = l('No lookups in this session.', 'Chưa có tra cứu nào trong phiên này.')
  }
  const recordSession = (script: CkbScript, network: SavedScript['network']) => {
    sessions = [{ script, network, at: new Date().toISOString() }, ...sessions].slice(0, 5)
    try { sessionStorage.setItem('ckb-upgrade-watch:session:v2', JSON.stringify(sessions)) } catch { /* storage unavailable */ }
    renderSessions()
  }

  const element = <K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string) => {
    const node = document.createElement(tag)
    if (className) node.className = className
    if (text) node.textContent = text
    return node
  }
  const setState = (label: string, kind: 'ready' | 'warning' | 'error' | '') => {
    state.textContent = label
    state.dataset.state = kind
  }
  const showError = (message: string) => {
    updateReport(null)
    renderGuardCard(null)
    if (resultScroll) resultScroll.scrollTop = 0
    title.textContent = l('Could not complete the lookup', 'Không thể hoàn tất tra cứu')
    summary.textContent = localizedMessage(message)
    status.textContent = l('No conclusion was made. Check the input or try again when the chain provider is available.', 'Chưa có kết luận. Kiểm tra dữ liệu nhập hoặc thử lại khi nhà cung cấp chain hoạt động.')
    status.dataset.state = 'error'
    setState(l('Lookup failed', 'Tra cứu lỗi'), 'error')
    breakdown.hidden = true
    evidence.hidden = true
    scripts.hidden = true
    lastScript = null
    if (shareButton) shareButton.disabled = true
    saveButton.disabled = true
  }
  const formatCapacity = (shannons: string) => {
    const value = BigInt(shannons)
    const whole = (value / 100_000_000n).toLocaleString()
    const fraction = (value % 100_000_000n).toString().padStart(8, '0').replace(/0+$/, '')
    return `${whole}${fraction ? `.${fraction}` : ''} CKB`
  }
  const addDetail = (label: string, value: string, link?: string) => {
    const row = element('div')
    row.append(element('dt', '', label))
    const dd = element('dd')
    if (link) {
      const a = element('a', 'evidence-link', value) as HTMLAnchorElement
      a.href = link
      a.target = '_blank'
      a.rel = 'noreferrer noopener'
      dd.append(a)
    } else dd.append(element('code', '', value))
    row.append(dd)
    breakdown.append(row)
  }
  const addEvidence = (label: string, value: string, href?: string) => {
    const row = element('div', 'evidence-row')
    row.append(element('span', '', label))
    const valWrap = element('div', 'evidence-val')
    if (href) {
      const a = element('a', 'evidence-link', value) as HTMLAnchorElement
      a.href = href
      a.target = '_blank'
      a.rel = 'noreferrer noopener'
      valWrap.append(a)
    } else valWrap.append(element('code', '', value))
    const hash = value.match(/0x[\da-fA-F]{64}/)?.[0]
    if (hash) {
      const copy = element('button', 'evidence-copy', l('Copy', 'Sao chép')) as HTMLButtonElement
      copy.type = 'button'
      copy.setAttribute('aria-label', `${l('Copy', 'Sao chép')} ${label} hash`)
      copy.addEventListener('click', () => void copyText(hash, l(`${label} hash copied.`, `Đã sao chép hash ${label}.`)))
      valWrap.append(copy)
    }
    row.append(valWrap)
    evidence.append(row)
  }
  const scriptTone = (known: ReturnType<typeof lookupKnownScript>, hashType: HashType): 'ok' | 'info' | 'warn' | 'crit' => {
    if (known?.caution === 'open-lock') return 'crit'
    if (known?.is_standard) return 'ok'
    return hashType === 'type' ? 'warn' : 'info'
  }
  const explorer = (network: string, hash: string) => `https://${network === 'testnet' ? 'testnet.' : ''}explorer.nervos.org/transaction/${hash}`
  const checkHealth = async (network: string) => {
    if (!rpcHealth) return
    rpcHealth.textContent = l('Checking indexer…', 'Đang kiểm tra indexer…')
    try {
      const healthResponse = await fetch(`/api/health?network=${network}`)
      const health = await healthResponse.json()
      rpcHealth.textContent = healthResponse.ok
        ? `${l('Indexer block', 'Block indexer')} ${health.block_number} · ${health.latency_ms} ms${health.latency_ms > 2500 ? l(' · slow provider', ' · nhà cung cấp chậm') : ''}`
        : l('Indexer health unavailable', 'Không xem được trạng thái indexer')
    } catch { rpcHealth.textContent = l('Indexer health unavailable', 'Không xem được trạng thái indexer') }
  }
  const runAnalyze = async (script: CkbScript, network = networkInput.value, hintTxHash?: string | null) => {
    if (busy) return
    busy = true
    submitButton.disabled = true
    submitButton.textContent = l('Checking…', 'Đang kiểm tra…')
    lastScript = script
    breakdown.replaceChildren()
    evidence.replaceChildren()
    scripts.replaceChildren()
    if (chainHistory) chainHistory.textContent = l('No verified code history for this lookup.', 'Chưa có lịch sử code đã xác minh cho lần tra cứu này.')
    status.dataset.state = ''
    saveButton.disabled = true
    title.textContent = l('Checking chain data…', 'Đang kiểm tra dữ liệu chain…')
    summary.textContent = l('Looking for a matching live code cell and its replacement history.', 'Đang tìm code cell hiện tại và lịch sử thay thế khớp.')
    status.textContent = l('Querying the selected CKB network. Larger histories can take longer.', 'Đang truy vấn mạng CKB đã chọn. Lịch sử dài có thể mất thêm thời gian.')
    setState(l('Checking', 'Đang kiểm tra'), '')
    try {
      await checkHealth(network)
      const hint = (hintTxHash ?? scriptTxHintInput?.value ?? '').trim()
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ network, script, ...(hint ? { hint_tx_hash: hint } : {}) }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'The lookup failed.')
      updateReport(result)
      recordSession(script, network as SavedScript['network'])
      const liveSnap = extractSnapshot(result)
      const savedHit = saved.find((s) => s.network === network && JSON.stringify(s.script) === JSON.stringify(script))
      if (savedHit && liveSnap) {
        watchDiffs.set(`${network}:${JSON.stringify(script)}`, diffSnapshots(savedHit.snapshot, liveSnap))
        renderSaved()
      }
      renderGuardCard(computeGuardForReport(result))
      title.textContent = result.reference === 'fixed' ? l('Code reference is fixed', 'Tham chiếu code cố định') : result.code_cell ? l('Live code cell found', 'Đã tìm thấy code cell hiện tại') : l('Type reference needs review', 'Cần xem lại tham chiếu type')
      summary.textContent = vi ? result.reference === 'fixed' ? 'Tham chiếu data hash trỏ tới mã băm nhị phân cố định và không tự theo code cell thay thế.' : result.code_cell ? 'Đã tìm thấy code cell có Type ID khớp. Lock cho phép chi tiêu; Type Script cũng ràng buộc đầu ra thay thế.' : 'Chưa xác minh được code cell khớp trong phạm vi tìm kiếm. Hãy xem giới hạn và bằng chứng bên dưới.' : result.summary
      addDetail(l('Network', 'Mạng'), network)
      addDetail(l('Reference', 'Tham chiếu'), script.hash_type)
      if (result.known_script) addDetail(l('Known script', 'Script chuẩn'), `${result.known_script.label} (${result.known_script.id})`)
      if (result.vm_info) addDetail('CKB-VM', `${result.vm_info.vm_version}`)
      addDetail('Code hash', script.code_hash)
      addDetail(l('Script args', 'Tham số script'), script.args || '0x')
      evidence.hidden = false
      if (result.vm_info) addEvidence(l('VM semantics', 'Ngữ nghĩa VM'), vi ? result.vm_info.summary_vi : result.vm_info.summary_en)
      if (typeof result.current_binary_bytes === 'number') addEvidence(l('Binary size', 'Dung lượng code'), `${(result.current_binary_bytes / 1024).toFixed(2)} KB (${result.current_binary_bytes} bytes)`)
      if (result.published_binary) addEvidence(l('Published binary', 'Binary công khai'), vi ? result.published_binary.note_vi : result.published_binary.note_en)
      if (result.code_cell) {
        addEvidence(l('Live code cell', 'Code cell hiện tại'), `${result.code_cell.out_point.tx_hash} · output ${Number(BigInt(result.code_cell.out_point.index))}`, explorer(network, result.code_cell.out_point.tx_hash))
        addEvidence(l('Created at block', 'Tạo tại block'), result.code_cell.block_number)
        addEvidence('Cell lock', `${result.code_cell.lock.code_hash} · ${result.code_cell.lock.hash_type}`)
        const lockDetails = result.code_cell.lock_details
        addEvidence(l('Lock authority', 'Quyền nâng cấp'), lockDetails ? (vi ? lockDetails.summary_vi : lockDetails.summary_en) : localizedMessage(result.code_cell.lock_assessment))
        if (lockDetails?.timelock?.active) addEvidence('Timelock (since)', vi ? lockDetails.timelock.display_vi : lockDetails.timelock.display_en)
        if (result.search?.resolution_method) addEvidence(l('Lookup method', 'Cách tìm cell'), result.search.resolution_method)
        if (result.search?.block_number) addEvidence('Indexer tip block', result.search.block_number)
        if (result.search?.block_hash) addEvidence('Indexer tip hash', result.search.block_hash)
        if (result.history?.versions?.length) {
          const sectionTitle = element('p', 'result-section-title', vi ? `Lịch sử code đã xác minh (${result.history.versions.length} phiên bản)` : `Verified code history (${result.history.versions.length} version${result.history.versions.length === 1 ? '' : 's'})`)
          const list = element('div', 'history-list')
          for (const [index, version] of result.history.versions.entries()) {
            const item = element('div', 'history-item')
            const change = result.history.changes?.[index - 1]
            const sizeText = typeof version.data_bytes === 'number' ? ` · ${version.data_bytes} B` : ''
            item.append(element('strong', '', `${l('Version', 'Phiên bản')} ${index + 1} · block ${version.block_number}${sizeText}${change ? ` · ${change.code_changed ? l('code changed', 'code đã đổi') : l('same data hash', 'data hash không đổi')}` : ''}`))
            const tx = element('a', '', version.transaction_hash) as HTMLAnchorElement
            tx.href = explorer(network, version.transaction_hash)
            tx.target = '_blank'
            tx.rel = 'noreferrer noopener'
            item.append(tx)
            item.append(element('code', '', `Code data hash ${version.data_hash}`))
            list.append(item)
          }
          chainHistory?.replaceChildren(sectionTitle, list)
        }
        if (!result.history?.complete) addEvidence(l('History', 'Lịch sử'), result.history?.reason ? localizedMessage(result.history.reason) : l('History is incomplete; no claim about earlier versions.', 'Lịch sử chưa đầy đủ; không kết luận về phiên bản trước.'))
      } else if (result.search) {
        addEvidence(l('Type ID cells checked', 'Type ID cell đã kiểm tra'), String(result.search.cells_checked))
        addEvidence(l('Search coverage', 'Phạm vi tìm kiếm'), result.search.complete ? l('Complete for current live Type ID cells', 'Đã kiểm tra hết Type ID cell hiện tại') : l('Search limit reached; more candidates may exist', 'Đã đạt giới hạn; có thể còn cell khác'))
        if (result.search.block_number) addEvidence('Indexer tip block', result.search.block_number)
        if (result.search.block_hash) addEvidence('Indexer tip hash', result.search.block_hash)
      }
      breakdown.hidden = false
      const partial = result.history?.complete === false || result.search?.complete === false
      status.textContent = result.reference === 'fixed'
        ? l('Hash type checked. A fixed data hash does not follow a replacement code cell.', 'Đã kiểm tra hash type. Data hash cố định không theo code cell thay thế.')
        : partial
          ? l('Partial evidence. The report does not conclude that this code is upgradeable.', 'Bằng chứng chưa đủ. Báo cáo không kết luận code này có thể nâng cấp.')
          : l('Live chain data checked. Review the evidence and limits below.', 'Đã kiểm tra dữ liệu chain hiện tại. Xem bằng chứng và giới hạn bên dưới.')
      status.dataset.state = partial ? 'review' : 'ready'
      setState(partial ? l('Partial evidence', 'Bằng chứng chưa đủ') : result.reference === 'fixed' ? l('Hash checked', 'Đã kiểm tra hash') : l('Verified data', 'Đã kiểm tra dữ liệu'), partial ? 'warning' : 'ready')
      saveButton.disabled = false
      return result
    } catch (error) { showError(error instanceof Error ? error.message : 'The lookup failed.'); return null }
    finally {
      busy = false
      submitButton.disabled = false
      submitButton.textContent = submitLabel(mode)
    }
  }
  const runTransaction = async (txHash: string, network = networkInput.value) => {
    if (busy) return null
    busy = true
    submitButton.disabled = true
    submitButton.textContent = l('Checking…', 'Đang kiểm tra…')
    lastScript = null
    breakdown.replaceChildren()
    evidence.replaceChildren()
    scripts.replaceChildren()
    if (chainHistory) chainHistory.textContent = l('Transaction mode lists all scripts and cell_deps in the transaction.', 'Chế độ giao dịch liệt kê toàn bộ script và cell_deps trong giao dịch.')
    status.dataset.state = ''
    saveButton.disabled = true
    title.textContent = l('Inspecting transaction…', 'Đang kiểm tra giao dịch…')
    summary.textContent = l('Reading inputs, outputs, and cell_deps (including dep_group cells).', 'Đang đọc inputs, outputs và cell_deps (kể cả dep_group).')
    setState(l('Checking', 'Đang kiểm tra'), '')
    try {
      await checkHealth(network)
      const response = await fetch('/api/tx', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ network, tx_hash: txHash }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'The transaction lookup failed.')
      updateReport(result)
      renderGuardCard(computeGuardForReport(result))
      title.textContent = l('Transaction scripts unpacked', 'Đã bóc tách script giao dịch')
      summary.textContent = l('Review every lock/type script and loaded code cell dependency below. Click Analyze on any script for full history.', 'Kiểm tra từng lock/type script và cell_deps bên dưới. Nhấn Phân tích ở từng dòng để xem lịch sử đầy đủ.')
      addDetail(l('Network', 'Mạng'), result.network)
      addDetail(l('Status', 'Trạng thái'), `${result.tx_status}${result.block_number ? ` · block ${result.block_number}` : ''}`)
      addDetail(l('Structure', 'Cấu trúc'), `${result.input_count} inputs · ${result.output_count} outputs · ${result.cell_dep_count} cell_deps`)
      breakdown.hidden = false
      evidence.hidden = false
      addEvidence('Tx Hash', result.tx_hash, explorer(result.network, result.tx_hash))
      addEvidence(l('Resolved code deps', 'Code deps đã giải mã'), `${result.code_deps.length}${result.truncated_deps ? l(' (capped at 32)', ' (giới hạn 32)') : ''}`)
      if (result.truncated_inputs) addEvidence(l('Input coverage', 'Phạm vi input'), l('Stopped at 20 unique input transactions.', 'Dừng ở 20 giao dịch input duy nhất.'))

      const heading = element('p', 'result-section-title', `${l('Scripts in transaction', 'Script trong giao dịch')} (${result.scripts.length})`)
      scripts.append(heading)
      if (!result.scripts.length) scripts.append(element('p', 'field-hint', l('No scripts decoded from this transaction.', 'Không bóc được script nào từ giao dịch này.')))
      for (const item of result.scripts) {
        const row = element('div', 'script-row')
        const info = element('div')
        const meta = element('div', 'script-meta')
        const badgeText = item.known_script ? item.known_script.label : l('Custom', 'Tùy chỉnh')
        const badge = element('span', 'script-badge', badgeText)
        badge.dataset.tone = scriptTone(item.known_script, item.script.hash_type)
        meta.append(badge, element('span', '', `${item.role} · ${item.cell_count} cell${item.cell_count === 1 ? '' : 's'} · ${item.script.hash_type}`))
        info.append(meta, element('code', '', item.script.code_hash))
        const analyze = element('button', '', l('Analyze', 'Phân tích')) as HTMLButtonElement
        analyze.type = 'button'
        analyze.addEventListener('click', () => {
          input.value = JSON.stringify(item.script, null, 2)
          if (scriptTxHintInput) scriptTxHintInput.value = result.tx_hash
          modeButtons.find((button) => button.dataset.inspectMode === 'script')?.click()
          void runAnalyze(item.script, result.network, result.tx_hash)
        })
        row.append(info, analyze)
        scripts.append(row)
      }
      scripts.hidden = false
      const partial = Boolean(result.truncated_deps || result.truncated_inputs)
      status.textContent = partial
        ? l('Bounded transaction inspection reached a lookup limit.', 'Kiểm tra giao dịch đã chạm giới hạn truy vấn.')
        : l('Transaction scripts and cell_deps inspected from the selected provider.', 'Đã kiểm tra script và cell_deps của giao dịch từ nhà cung cấp đã chọn.')
      status.dataset.state = partial ? 'review' : 'ready'
      setState(partial ? l('Partial tx scan', 'Quét tx giới hạn') : l('Tx unpacked', 'Đã bóc tx'), partial ? 'warning' : 'ready')
      return result
    } catch (error) { showError(error instanceof Error ? error.message : 'The transaction lookup failed.'); return null }
    finally {
      busy = false
      submitButton.disabled = false
      submitButton.textContent = submitLabel(mode)
    }
  }

  const renderSaved = () => {
    savedList.replaceChildren()
    if (checkAllButton) checkAllButton.disabled = saved.length === 0 || busy
    for (const item of saved) {
      const key = `${item.network}:${JSON.stringify(item.script)}`
      const known = lookupKnownScript(item.script, item.network)
      const row = document.createElement('li')
      const top = element('div', 'watch-card-top')
      const reference = document.createElement('code')
      reference.textContent = `${item.network} · ${known ? `${known.label} · ` : ''}${item.script.hash_type} · ${item.script.code_hash.slice(0, 10)}…${item.script.code_hash.slice(-6)}`
      const diff = watchDiffs.get(key)
      const badgeText = diff
        ? (vi ? diff.label_vi : diff.label_en)
        : item.snapshot
          ? (item.snapshot.block_number ? `${l('Pinned', 'Đã ghim')} · ${item.snapshot.block_number}` : l('Pinned', 'Đã ghim'))
          : l('No baseline', 'Chưa ghim')
      const badge = element('span', 'diff-badge', badgeText)
      badge.dataset.diff = diff ? diff.kind : item.snapshot ? 'unchanged' : 'unverified'
      top.append(reference, badge)

      const controls = element('div', 'watch-card-controls')
      const tag = document.createElement('select')
      tag.setAttribute('aria-label', `Tag for ${item.script.code_hash}`)
      for (const [value, label] of [['review', l('Review', 'Cần xem lại')], ['trusted-fixed', l('Trusted fixed', 'Tin cậy cố định')], ['upgradeable-evidence', l('Upgradeable evidence', 'Có bằng chứng nâng cấp')]]) tag.add(new Option(label, value))
      tag.value = item.tag
      tag.addEventListener('change', () => {
        item.tag = tag.value as WatchTag
        try { persistSaved(saved) } catch { status.textContent = 'Could not save tag.' }
      })
      const note = document.createElement('input')
      note.type = 'text'
      note.maxLength = 500
      note.placeholder = l('Personal note', 'Ghi chú cá nhân')
      note.setAttribute('aria-label', `Note for ${item.script.code_hash}`)
      note.value = item.note
      note.addEventListener('change', () => {
        item.note = note.value
        try { persistSaved(saved) } catch { status.textContent = 'Could not save note.' }
      })

      const actions = element('div', 'watch-actions')
      const analyze = document.createElement('button')
      analyze.type = 'button'
      analyze.textContent = l('Analyze', 'Phân tích')
      analyze.setAttribute('aria-label', `Analyze ${item.script.hash_type} script on ${item.network}`)
      analyze.addEventListener('click', () => {
        input.value = JSON.stringify(item.script, null, 2)
        networkInput.value = item.network
        switchMode('script')
        void runAnalyze(item.script, item.network)
      })
      const remove = document.createElement('button')
      remove.type = 'button'
      remove.textContent = l('Remove', 'Xóa')
      remove.setAttribute('aria-label', `Remove ${item.script.code_hash} from saved scripts`)
      remove.addEventListener('click', () => {
        const next = saved.filter((entry) => !(entry.network === item.network && JSON.stringify(entry.script) === JSON.stringify(item.script)))
        watchDiffs.delete(key)
        try {
          persistSaved(next)
        } catch {
          status.textContent = 'Browser storage is unavailable. This script could not be removed from saved storage.'
          status.dataset.state = 'error'
          return
        }
      })
      actions.append(analyze, remove)
      controls.append(tag, note, actions)
      row.append(top, controls)
      savedList.append(row)
    }
    const empty = document.querySelector<HTMLElement>('#saved-empty')
    if (empty) empty.hidden = saved.length > 0
  }

  sampleButtons.forEach((button) => button.addEventListener('click', () => {
    const sample = button.dataset.scriptSample
    input.value = sample === 'immutable' ? sampleImmutableScript : sample === 'xudt' ? sampleXudtScript : sampleTypeScript
    sampleButtons.forEach((item) => item.setAttribute('aria-pressed', String(item === button)))
    if (mode === 'script') form.requestSubmit()
  }))
  const switchMode = (nextMode: InspectMode) => {
    mode = nextMode
    modeButtons.forEach((item) => item.setAttribute('aria-pressed', String(item.dataset.inspectMode === mode)))
    modeFields.forEach((field) => { field.hidden = field.dataset.inspectField !== mode })
    submitButton.textContent = submitLabel(mode)
    saveButton.disabled = !lastScript
  }
  modeButtons.forEach((button) => button.addEventListener('click', () => {
    const m = button.dataset.inspectMode
    switchMode(m === 'guard' || m === 'tx' || m === 'address' ? m : 'script')
  }))
  guardPolicyButtons.forEach((button) => button.addEventListener('click', () => {
    const p = button.dataset.guardPolicy
    guardPolicy = p === 'off' || p === 'strict' ? p : 'smart'
    guardPolicyButtons.forEach((item) => item.setAttribute('aria-pressed', String(item.dataset.guardPolicy === guardPolicy)))
    if (lastReport) renderGuardCard(computeGuardForReport(lastReport))
  }))
  guardPresetButtons.forEach((button) => button.addEventListener('click', () => {
    const preset = GUARD_DEMO_SCENARIOS.find((s) => s.id === button.dataset.guardPreset)
    if (!preset || !guardTargetInput) return
    guardPresetButtons.forEach((item) => item.setAttribute('aria-pressed', String(item === button)))
    guardTargetInput.value = preset.input_text
    networkInput.value = preset.network
    simulatedGuardDiff = preset.simulated_diff
      ? { kind: preset.simulated_diff.kind, summary_en: preset.simulated_diff.summary_en, summary_vi: preset.simulated_diff.summary_vi }
      : null
    if (preset.simulated_diff) {
      const parsed = checkCkbScript(preset.input_text).script
      const simReport: Record<string, any> = {
        kind: 'script',
        network: preset.network,
        script: parsed,
        reference: 'type',
        known_script: null,
        vm_info: describeVmReference('type'),
        current_data_hash: preset.simulated_diff.current_data_hash,
        summary: preset.simulated_diff.summary_en,
        simulated_demo: true,
        code_cell: null,
        history: { versions: [], complete: false, reason: 'Simulated TOFU scenario.' },
      }
      lastScript = parsed
      updateReport(simReport)
      renderGuardCard(computeGuardForReport(simReport))
      title.textContent = l('Simulated TOFU silent-upgrade alert', 'Mô phỏng cảnh báo nâng cấp ngầm (TOFU)')
      summary.textContent = vi ? preset.simulated_diff.summary_vi : preset.simulated_diff.summary_en
      breakdown.replaceChildren()
      evidence.replaceChildren()
      scripts.replaceChildren()
      addDetail(l('Mode', 'Chế độ'), l('Simulated TOFU demo', 'Mô phỏng TOFU'))
      addDetail('Code hash', parsed.code_hash)
      addEvidence(l('Previous pinned hash', 'Hash đã ghim trước'), preset.simulated_diff.previous_data_hash)
      addEvidence(l('New observed hash', 'Hash mới phát hiện'), preset.simulated_diff.current_data_hash)
      breakdown.hidden = false
      evidence.hidden = false
      scripts.hidden = true
      status.textContent = l('Simulated Trust-On-First-Use alert: CCC Guard flags silent code swaps before signing.', 'Mô phỏng cảnh báo TOFU: CCC Guard chặn cảnh báo khi code đổi ngầm trước lúc ký.')
      status.dataset.state = 'error'
      setState(l('TOFU Alert', 'Cảnh báo TOFU'), 'error')
      saveButton.disabled = false
      return
    }
    form.requestSubmit()
  }))
  guardTargetInput?.addEventListener('input', () => {
    simulatedGuardDiff = null
    guardPresetButtons.forEach((item) => item.setAttribute('aria-pressed', 'false'))
  })
  saveButton.addEventListener('click', () => {
    if (!lastScript) return
    const net = networkInput.value as SavedScript['network']
    const existing = saved.find((item) => item.network === net && JSON.stringify(item.script) === JSON.stringify(lastScript))
    const snapshot = lastReport && !lastReport.simulated_demo ? extractSnapshot(lastReport) : null
    const next: SavedScript = {
      script: lastScript,
      network: net,
      tag: existing?.tag ?? 'review',
      note: existing?.note ?? '',
      ...(snapshot ? { snapshot } : existing?.snapshot ? { snapshot: existing.snapshot } : {}),
    }
    const updated = mergeSaved(saved, [next])
    if (snapshot) watchDiffs.set(`${net}:${JSON.stringify(lastScript)}`, diffSnapshots(snapshot, snapshot))
    try {
      persistSaved(updated)
    } catch {
      status.textContent = 'Browser storage is unavailable. This script could not be saved.'
      status.dataset.state = 'error'
      return
    }
    status.textContent = lastReport?.simulated_demo
      ? l('Saved script to watchlist (simulated TOFU demo has no live chain snapshot).', 'Đã lưu script vào watchlist (bản mô phỏng TOFU chưa ghim snapshot chain thật).')
      : existing
        ? l('Snapshot updated in local watchlist.', 'Đã cập nhật mốc snapshot trong watchlist.')
        : l('Saved & pinned locally. Re-check anytime to detect code or lock changes.', 'Đã lưu & ghim snapshot cục bộ. Kiểm tra lại bất cứ lúc nào để phát hiện đổi code/lock.')
  })

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    if (busy) return
    busy = true
    submitButton.disabled = true
    submitButton.textContent = l('Checking…', 'Đang kiểm tra…')
    breakdown.replaceChildren()
    evidence.replaceChildren()
    scripts.replaceChildren()
    if (chainHistory) chainHistory.textContent = l('Address scans do not include code history.', 'Quét địa chỉ không bao gồm lịch sử code.')
    evidence.hidden = true
    scripts.hidden = true
    breakdown.hidden = true
    try {
      if (mode === 'guard') {
        const detected = detectInspectInput(guardTargetInput?.value ?? '')
        if (detected.kind === 'invalid') throw new Error(vi ? detected.reason_vi : detected.reason_en)
        if (detected.kind === 'script') {
          const checked = checkCkbScript(detected.value)
          input.value = JSON.stringify(checked.script, null, 2)
          busy = false
          await runAnalyze(checked.script)
          return
        }
        if (detected.kind === 'tx') {
          if (txHashInput) txHashInput.value = detected.value
          busy = false
          await runTransaction(detected.value)
          return
        }
        addressInput.value = detected.value
      }
      if (mode === 'script') {
        const checked = checkCkbScript(input.value)
        busy = false
        await runAnalyze(checked.script)
      } else if (mode === 'tx') {
        const txHash = (txHashInput?.value ?? '').trim()
        busy = false
        await runTransaction(txHash)
      } else {
        const response = await fetch('/api/scan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ network: networkInput.value, address: addressInput.value.trim() }) })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error ?? 'The address scan failed.')
        updateReport(result)
        renderGuardCard(computeGuardForReport(result))
        lastScript = null
        if (shareButton) shareButton.disabled = true
        title.textContent = result.returned_cell_count ? l('Wallet cells scanned', 'Đã quét cell của ví') : l('No live cells found', 'Không tìm thấy live cell')
        summary.textContent = l('Scripts were grouped from live cells locked by this address. This report does not calculate token balances.', 'Script được nhóm từ live cell do địa chỉ này khóa. Báo cáo không tính số dư token.')
        addDetail(l('Network', 'Mạng'), result.network)
        addDetail('Lock Script', `${result.lock.code_hash} · ${result.lock.hash_type}`)
        if (result.lock_known_script) addDetail(l('Lock type', 'Loại lock'), result.lock_known_script.label)
        addDetail(l('Live cells returned', 'Live cell trả về'), `${result.returned_cell_count}${result.truncated ? l(' · scan limit reached', ' · đạt giới hạn quét') : ''}`)
        addDetail(l('CKB capacity', 'Dung lượng CKB'), formatCapacity(result.total_capacity_shannons))
        addDetail(l('Indexer block', 'Block indexer'), result.block?.number ?? l('Not returned', 'Không có dữ liệu'))
        breakdown.hidden = false
        evidence.hidden = false
        addEvidence(l('Indexer block hash', 'Hash block indexer'), result.block?.hash ?? l('Not returned', 'Không có dữ liệu'))
        if (result.truncated) addEvidence(l('Coverage', 'Phạm vi'), l('Stopped at 500 cells. The remaining cells were not scanned.', 'Dừng ở 500 cell. Các cell còn lại chưa được quét.'))
        const heading = element('p', 'result-section-title', `${l('Type Scripts found', 'Type Script tìm thấy')} (${result.scripts.length})`)
        scripts.append(heading)
        if (!result.scripts.length) scripts.append(element('p', 'field-hint', l('No Type Scripts were found in the returned cells.', 'Không tìm thấy Type Script trong các cell đã trả về.')))
        for (const item of result.scripts) {
          const row = element('div', 'script-row')
          const info = element('div')
          const meta = element('div', 'script-meta')
          const known = item.known_script ?? lookupKnownScript(item.script, result.network)
          const vm = item.vm_info ?? describeVmReference(item.script.hash_type)
          const badge = element('span', 'script-badge', known ? known.label : l('Custom', 'Tùy chỉnh'))
          badge.dataset.tone = scriptTone(known, item.script.hash_type)
          meta.append(badge, element('span', '', `${item.cell_count} cell${item.cell_count === 1 ? '' : 's'} · ${item.script.hash_type} · ${vm.vm_version}`))
          info.append(meta, element('code', '', item.script.code_hash))
          const analyze = element('button', '', l('Analyze', 'Phân tích')) as HTMLButtonElement
          analyze.type = 'button'
          analyze.addEventListener('click', () => { input.value = JSON.stringify(item.script, null, 2); modeButtons.find((button) => button.dataset.inspectMode === 'script')?.click(); void runAnalyze(item.script, result.network) })
          row.append(info, analyze)
          scripts.append(row)
        }
        scripts.hidden = false
        status.textContent = result.truncated ? l('Partial address scan. Some cells may not be represented.', 'Quét địa chỉ chưa đủ. Có thể còn cell chưa được hiển thị.') : l('Cell and script data is from the selected indexer snapshot.', 'Dữ liệu cell và script lấy từ snapshot của indexer đã chọn.')
        status.dataset.state = result.truncated ? 'review' : 'ready'
        setState(result.truncated ? l('Partial scan', 'Quét chưa đủ') : l('Live snapshot', 'Dữ liệu hiện tại'), result.truncated ? 'warning' : 'ready')
        saveButton.disabled = true
      }
    } catch (error) { showError(error instanceof Error ? error.message : 'The lookup failed.') }
    finally {
      busy = false
      submitButton.disabled = false
      submitButton.textContent = submitLabel(mode)
    }
  })

  renderSaved()
  renderSessions()
  copyReport?.addEventListener('click', () => { if (lastReport) void copyText(JSON.stringify(lastReport, null, 2), l('Report copied as JSON.', 'Đã sao chép báo cáo JSON.')) })
  copyMarkdown?.addEventListener('click', () => {
    if (!lastReport) return
    const md = buildMarkdownReport(lastReport, lastGuardReport, vi ? 'vi' : 'en')
    void copyText(md, l('Report copied as Markdown.', 'Đã sao chép báo cáo Markdown.'))
  })
  checkAllButton?.addEventListener('click', async () => {
    if (busy || !saved.length) return
    busy = true
    checkAllButton.disabled = true
    checkAllButton.textContent = l('Checking…', 'Đang kiểm tra…')
    let changedCount = 0
    let checkedCount = 0
    try {
      for (const item of saved) {
        const res = await fetch('/api/analyze', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ network: item.network, script: item.script }),
        })
        if (!res.ok) continue
        const payload = await res.json()
        const snap = extractSnapshot(payload)
        if (!snap) continue
        const diff = diffSnapshots(item.snapshot, snap)
        watchDiffs.set(`${item.network}:${JSON.stringify(item.script)}`, diff)
        if (diff.kind === 'code-upgraded' || diff.kind === 'authority-changed') changedCount++
        if (!item.snapshot) item.snapshot = snap
        checkedCount++
      }
      persistSaved(saved)
      status.textContent = changedCount > 0
        ? (vi ? `Đã kiểm tra ${checkedCount} script: phát hiện ${changedCount} thay đổi code/quyền lock!` : `Checked ${checkedCount} scripts: ${changedCount} code or authority change(s) detected!`)
        : (vi ? `Đã kiểm tra ${checkedCount} script trong watchlist: chưa phát hiện thay đổi so với mốc đã ghim.` : `Checked ${checkedCount} saved script${checkedCount === 1 ? '' : 's'}: no changes from pinned baselines.`)
      status.dataset.state = changedCount > 0 ? 'review' : 'ready'
    } catch {
      status.textContent = l('Batch check stopped early due to a network or provider error.', 'Kiểm tra hàng loạt bị gián đoạn do lỗi mạng hoặc nhà cung cấp.')
      status.dataset.state = 'error'
    } finally {
      busy = false
      checkAllButton.textContent = l('Check all', 'Kiểm tra tất cả')
      renderSaved()
    }
  })
  shareButton?.addEventListener('click', () => {
    if (lastScript) void copyText(shareUrl(lastScript, networkInput.value as SavedScript['network'], `${location.origin}${vi ? '/vi/' : '/'}`), l('Read-only link copied.', 'Đã sao chép liên kết chỉ đọc.'))
  })
  exportButton?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(saved, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'ckb-upgrade-watchlist.json'
    anchor.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  })
  importButton?.addEventListener('click', () => importInput?.click())
  importInput?.addEventListener('change', async () => {
    const file = importInput.files?.[0]
    if (!file) return
    try {
      if (file.size > 1_000_000) throw new Error('Watchlist file is too large.')
      const incoming = normalizeSaved(JSON.parse(await file.text()))
      persistSaved(mergeSaved(saved, incoming))
      status.textContent = vi ? `Đã nhập ${incoming.length} script. Script cũ được giữ trừ khi trùng với script vừa nhập.` : `Imported ${incoming.length} scripts. Existing entries were kept unless the same script was imported.`
    } catch (error) { status.textContent = error instanceof Error ? error.message : 'Import failed.'; status.dataset.state = 'error' }
    importInput.value = ''
  })
  const resultTabs = [...document.querySelectorAll<HTMLButtonElement>('[data-result-tab]')]
  const selectResultTab = (button: HTMLButtonElement) => {
    const target = button.dataset.resultTab
    if (resultScroll) resultScroll.scrollTop = 0
    resultTabs.forEach(tab => { tab.setAttribute('aria-selected', String(tab === button)); tab.tabIndex = tab === button ? 0 : -1 })
    document.querySelectorAll<HTMLElement>('[data-result-panel]').forEach(panel => { panel.hidden = panel.dataset.resultPanel !== target })
  }
  resultTabs.forEach((button, index) => {
    button.addEventListener('click', () => selectResultTab(button))
    button.addEventListener('keydown', event => {
      const next = event.key === 'ArrowRight' ? (index + 1) % resultTabs.length : event.key === 'ArrowLeft' ? (index - 1 + resultTabs.length) % resultTabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? resultTabs.length - 1 : -1
      if (next < 0) return
      event.preventDefault()
      selectResultTab(resultTabs[next])
      resultTabs[next].focus()
    })
  })
  compareButton?.addEventListener('click', () => {
    if (!compareOutput || !compareInput) return
    try {
      const first = checkCkbScript(input.value).script
      const second = checkCkbScript(compareInput.value).script
      compareOutput.textContent = `${l('Hash type', 'Loại hash')}: ${first.hash_type} → ${second.hash_type} (${first.hash_type === second.hash_type ? l('same', 'giống') : l('different', 'khác')}). Code hash: ${first.code_hash === second.code_hash ? l('same', 'giống') : l('different', 'khác')}. Args: ${first.args === second.args ? l('same', 'giống') : l('different', 'khác')}. ${l('Client-side comparison only.', 'Chỉ so sánh tại trình duyệt.')}`
    } catch (error) { compareOutput.textContent = error instanceof Error ? error.message : 'Comparison failed.' }
  })
  form.addEventListener('keydown', event => {
    if (event.ctrlKey && event.key === 'Enter') { event.preventDefault(); form.requestSubmit() }
  })
  let initialMode: InspectMode = 'guard'
  try {
    const shared = parseShare(location.href)
    if (shared) {
      initialMode = 'script'
      input.value = JSON.stringify(shared.script, null, 2)
      networkInput.value = shared.network
      void runAnalyze(shared.script, shared.network)
    }
  } catch (error) { status.textContent = error instanceof Error ? error.message : 'Invalid shared link.'; status.dataset.state = 'error' }
  switchMode(initialMode)
}
