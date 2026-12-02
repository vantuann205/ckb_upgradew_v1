import { mergeSaved, normalizeSaved, parseShare, shareUrl, type SavedScript, type SessionItem, type WatchTag } from './watch-v2.ts'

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
  const addressInput = document.querySelector<HTMLInputElement>('#wallet-address')
  const networkInput = document.querySelector<HTMLSelectElement>('#network-select')
  const submitButton = document.querySelector<HTMLButtonElement>('#inspect-submit')
  const saveButton = document.querySelector<HTMLButtonElement>('#save-script')
  const savedList = document.querySelector<HTMLUListElement>('#saved-script-list')
  const sampleButtons = document.querySelectorAll<HTMLButtonElement>('[data-script-sample]')
  const copyReport = document.querySelector<HTMLButtonElement>('#copy-report')
  const shareButton = document.querySelector<HTMLButtonElement>('#share-report')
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
  if (!form || !input || !status || !title || !summary || !state || !breakdown || !evidence || !scripts || !addressInput || !networkInput || !submitButton || !saveButton || !savedList) return

  let mode: 'address' | 'script' = 'address'
  let lastScript: CkbScript | null = null
  let busy = false
  let saved = readSavedScripts()
  let lastReport: unknown = null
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
  const updateReport = (report: unknown) => {
    lastReport = report
    if (jsonPanel) jsonPanel.textContent = JSON.stringify(report, null, 2)
    if (copyReport) copyReport.disabled = !report
    if (shareButton) shareButton.disabled = !lastScript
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
    if (href) {
      const a = element('a', 'evidence-link', value) as HTMLAnchorElement
      a.href = href
      a.target = '_blank'
      a.rel = 'noreferrer noopener'
      row.append(a)
    } else row.append(element('code', '', value))
    const hash = value.match(/0x[\da-fA-F]{64}/)?.[0]
    if (hash) {
      const copy = element('button', 'evidence-copy', l('Copy', 'Sao chép')) as HTMLButtonElement
      copy.type = 'button'
      copy.setAttribute('aria-label', `${l('Copy', 'Sao chép')} ${label} hash`)
      copy.addEventListener('click', () => void copyText(hash, `${label} hash copied.`))
      row.append(copy)
    }
    evidence.append(row)
  }
  const explorer = (network: string, hash: string) => `https://${network === 'testnet' ? 'testnet.' : ''}explorer.nervos.org/transaction/${hash}`
  const runAnalyze = async (script: CkbScript, network = networkInput.value) => {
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
      if (rpcHealth) {
        rpcHealth.textContent = l('Checking indexer…', 'Đang kiểm tra indexer…')
        try {
          const healthResponse = await fetch(`/api/health?network=${network}`)
          const health = await healthResponse.json()
          rpcHealth.textContent = healthResponse.ok ? `${l('Indexer block', 'Block indexer')} ${health.block_number} · ${health.latency_ms} ms${health.latency_ms > 2500 ? l(' · slow provider', ' · nhà cung cấp chậm') : ''}` : l('Indexer health unavailable', 'Không xem được trạng thái indexer')
        } catch { rpcHealth.textContent = l('Indexer health unavailable', 'Không xem được trạng thái indexer') }
      }
      const response = await fetch('/api/analyze', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ network, script }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'The lookup failed.')
      updateReport(result)
      recordSession(script, network as SavedScript['network'])
      title.textContent = result.reference === 'fixed' ? l('Code reference is fixed', 'Tham chiếu code cố định') : result.code_cell ? l('Live code cell found', 'Đã tìm thấy code cell hiện tại') : l('Type reference needs review', 'Cần xem lại tham chiếu type')
      summary.textContent = vi ? result.reference === 'fixed' ? 'Tham chiếu data hash trỏ tới mã băm nhị phân cố định và không tự theo code cell thay thế.' : result.code_cell ? 'Đã tìm thấy code cell có Type ID khớp. Lock cho phép chi tiêu; Type Script cũng ràng buộc đầu ra thay thế.' : 'Chưa xác minh được code cell khớp trong phạm vi tìm kiếm. Hãy xem giới hạn và bằng chứng bên dưới.' : result.summary
      addDetail(l('Network', 'Mạng'), network)
      addDetail(l('Reference', 'Tham chiếu'), script.hash_type)
      addDetail('Code hash', script.code_hash)
      addDetail(l('Script args', 'Tham số script'), script.args || '0x')
      evidence.hidden = false
      if (result.code_cell) {
        addEvidence(l('Live code cell', 'Code cell hiện tại'), `${result.code_cell.out_point.tx_hash} · output ${Number(BigInt(result.code_cell.out_point.index))}`, explorer(network, result.code_cell.out_point.tx_hash))
        addEvidence(l('Created at block', 'Tạo tại block'), result.code_cell.block_number)
        addEvidence('Cell lock', `${result.code_cell.lock.code_hash} · ${result.code_cell.lock.hash_type}`)
        addEvidence(l('Lock assessment', 'Đánh giá lock'), localizedMessage(result.code_cell.lock_assessment))
        if (result.search?.block_number) addEvidence('Indexer tip block', result.search.block_number)
        if (result.search?.block_hash) addEvidence('Indexer tip hash', result.search.block_hash)
        if (result.history?.versions?.length) {
          const sectionTitle = element('p', 'result-section-title', vi ? `Lịch sử code đã xác minh (${result.history.versions.length} phiên bản)` : `Verified code history (${result.history.versions.length} version${result.history.versions.length === 1 ? '' : 's'})`)
          const list = element('div', 'history-list')
          for (const [index, version] of result.history.versions.entries()) {
            const item = element('div', 'history-item')
            const change = result.history.changes?.[index - 1]
            item.append(element('strong', '', `${l('Version', 'Phiên bản')} ${index + 1} · block ${version.block_number}${change ? ` · ${change.code_changed ? l('code changed', 'code đã đổi') : l('same data hash', 'data hash không đổi')}` : ''}`))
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
    } catch (error) { showError(error instanceof Error ? error.message : 'The lookup failed.') }
    finally {
      busy = false
      submitButton.disabled = false
      submitButton.textContent = mode === 'address' ? l('Scan address', 'Quét địa chỉ') : l('Analyze script', 'Phân tích script')
    }
  }

  const renderSaved = () => {
    savedList.replaceChildren()
    for (const item of saved) {
      const row = document.createElement('li')
      const reference = document.createElement('code')
      reference.textContent = `${item.network} · ${item.script.hash_type} · ${item.script.code_hash.slice(0, 10)}…${item.script.code_hash.slice(-6)}`
      const analyze = document.createElement('button')
      analyze.type = 'button'
      analyze.textContent = l('Analyze', 'Phân tích')
      analyze.setAttribute('aria-label', `Analyze ${item.script.hash_type} script on ${item.network}`)
      analyze.addEventListener('click', () => {
        input.value = JSON.stringify(item.script, null, 2)
        networkInput.value = item.network
        modeButtons.find((button) => button.dataset.inspectMode === 'script')?.click()
        void runAnalyze(item.script, item.network)
      })
      const remove = document.createElement('button')
      remove.type = 'button'
      remove.textContent = l('Remove', 'Xóa')
      remove.setAttribute('aria-label', `Remove ${item.script.code_hash} from saved scripts`)
      remove.addEventListener('click', () => {
        const next = saved.filter((entry) => !(entry.network === item.network && JSON.stringify(entry.script) === JSON.stringify(item.script)))
        try {
          persistSaved(next)
        } catch {
          status.textContent = 'Browser storage is unavailable. This script could not be removed from saved storage.'
          status.dataset.state = 'error'
          return
        }
      })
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
      row.append(reference, tag, note, analyze, remove)
      savedList.append(row)
    }
    const empty = document.querySelector<HTMLElement>('#saved-empty')
    if (empty) empty.hidden = saved.length > 0
  }

  sampleButtons.forEach((button) => button.addEventListener('click', () => {
    input.value = button.dataset.scriptSample === 'immutable' ? sampleImmutableScript : sampleTypeScript
    sampleButtons.forEach((item) => item.setAttribute('aria-pressed', String(item === button)))
    if (mode === 'script') form.requestSubmit()
  }))
  modeButtons.forEach((button) => button.addEventListener('click', () => {
    mode = button.dataset.inspectMode === 'script' ? 'script' : 'address'
    modeButtons.forEach((item) => item.setAttribute('aria-pressed', String(item === button)))
    modeFields.forEach((field) => { field.hidden = field.dataset.inspectField !== mode })
    submitButton.textContent = mode === 'address' ? l('Scan address', 'Quét địa chỉ') : l('Analyze script', 'Phân tích script')
    saveButton.disabled = !lastScript
  }))
  saveButton.addEventListener('click', () => {
    if (!lastScript) return
    const next: SavedScript = { script: lastScript, network: networkInput.value as SavedScript['network'], tag: 'review', note: '' }
    if (saved.some((item) => item.network === next.network && JSON.stringify(item.script) === JSON.stringify(next.script))) {
      status.textContent = 'This script is already saved in this browser.'
      return
    }
    const updated = mergeSaved(saved, [next])
    try {
      persistSaved(updated)
    } catch {
      status.textContent = 'Browser storage is unavailable. This script could not be saved.'
      status.dataset.state = 'error'
      return
    }
    status.textContent = l('Saved on this device. Use Analyze to refresh its chain data.', 'Đã lưu trên máy này. Chọn Phân tích để cập nhật dữ liệu chain.')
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
      if (mode === 'script') {
        const checked = checkCkbScript(input.value)
        busy = false
        await runAnalyze(checked.script)
      } else {
        const response = await fetch('/api/scan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ network: networkInput.value, address: addressInput.value.trim() }) })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error ?? 'The address scan failed.')
        updateReport(result)
        lastScript = null
        if (shareButton) shareButton.disabled = true
        title.textContent = result.returned_cell_count ? l('Wallet cells scanned', 'Đã quét cell của ví') : l('No live cells found', 'Không tìm thấy live cell')
        summary.textContent = l('Scripts were grouped from live cells locked by this address. This report does not calculate token balances.', 'Script được nhóm từ live cell do địa chỉ này khóa. Báo cáo không tính số dư token.')
        addDetail(l('Network', 'Mạng'), result.network)
        addDetail('Lock Script', `${result.lock.code_hash} · ${result.lock.hash_type}`)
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
          info.append(element('span', '', `${item.cell_count} cell${item.cell_count === 1 ? '' : 's'} · ${item.script.hash_type}`))
          info.append(element('code', '', item.script.code_hash))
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
      submitButton.textContent = mode === 'address' ? l('Scan address', 'Quét địa chỉ') : l('Analyze script', 'Phân tích script')
    }
  })

  renderSaved()
  renderSessions()
  copyReport?.addEventListener('click', () => { if (lastReport) void copyText(JSON.stringify(lastReport, null, 2), l('Report copied as JSON.', 'Đã sao chép báo cáo JSON.')) })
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
  try {
    const shared = parseShare(location.href)
    if (shared) {
      input.value = JSON.stringify(shared.script, null, 2)
      networkInput.value = shared.network
      void runAnalyze(shared.script, shared.network)
    }
  } catch (error) { status.textContent = error instanceof Error ? error.message : 'Invalid shared link.'; status.dataset.state = 'error' }
  mode = 'script'
  modeButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.inspectMode === mode)))
  modeFields.forEach((field) => { field.hidden = field.dataset.inspectField !== mode })
  submitButton.textContent = l('Analyze script', 'Phân tích script')
}
