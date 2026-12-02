const content = {
  data: {
    description: 'These hash types point directly to a script binary hash. A replacement binary has a different hash, so this reference does not follow it automatically.',
    code: 'hash_type: "data1"\ncode_hash: hash of the script binary\n\nsame reference -> same binary hash',
  },
  type: {
    description: 'A type hash locates a cell by its Type Script. Replacing the code cell can make future transactions use a different binary under the same reference.',
    code: 'hash_type: "type"\ncode_hash: Type Script hash of a code cell\n\nreplacement cell -> new binary',
  },
  lock: {
    description: 'The code cell lock authorizes spending that cell. Its Type Script also validates replacement outputs, so both scripts and the transaction matter.',
    code: 'type-hash reference\n  -> matching live code cell\n  -> inspect lock + Type Script\n  -> verify replacement transaction',
  },
  limits: {
    description: 'A reference classification is only the first check. This MVP can inspect current chain evidence, but it cannot identify an owner, explain arbitrary lock logic, or prove a script is safe.',
    code: 'Read-only RPC + indexer lookup\nType ID search capped at 2,000 cells\nHistory capped at 25 versions\nCustom lock controllers stay unknown',
  },
}

const contentVi = {
  data: { description: 'Các hash type này trỏ thẳng tới mã băm nhị phân của script. Nhị phân thay thế có mã băm khác nên tham chiếu này không tự theo nó.', code: content.data.code },
  type: { description: 'Type hash tìm cell qua Type Script. Thay thế code cell có thể khiến giao dịch sau này dùng nhị phân khác dưới cùng tham chiếu.', code: content.type.code },
  lock: { description: 'Lock của code cell cho phép chi tiêu cell đó. Type Script cũng xác thực đầu ra thay thế, nên cần kiểm tra cả hai script và giao dịch.', code: content.lock.code },
  limits: { description: 'Phân loại tham chiếu chỉ là bước đầu. MVP kiểm tra bằng chứng chain hiện tại nhưng không thể xác định chủ sở hữu, giải thích mọi lock hoặc chứng minh script an toàn.', code: content.limits.code },
}

export function bindModelNotes() {
  const vi = document.documentElement.lang === 'vi'
  const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-method-tab]'))
  const panel = document.querySelector<HTMLElement>('#method-panel')
  const description = document.querySelector<HTMLElement>('#method-copy')
  const example = document.querySelector<HTMLElement>('#method-code')
  const copyButton = document.querySelector<HTMLButtonElement>('#method-copy-button')
  const copyStatus = document.querySelector<HTMLElement>('#method-copy-status')

  if (!panel || !description || !example || !copyButton || !copyStatus || tabs.length === 0) return

  const select = (index: number) => {
    const tab = tabs[index]
    const detail = contentFor(tab.dataset.methodTab, vi)
    if (!detail) return
    tabs.forEach((item, itemIndex) => {
      const selected = itemIndex === index
      item.classList.toggle('is-active', selected)
      item.setAttribute('aria-selected', String(selected))
      item.tabIndex = selected ? 0 : -1
    })
    panel.setAttribute('aria-labelledby', tab.id)
    description.textContent = detail.description
    example.textContent = detail.code
    copyStatus.textContent = ''
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => select(index))
    tab.addEventListener('keydown', (event) => {
      const nextIndex = event.key === 'ArrowRight' ? (index + 1) % tabs.length
        : event.key === 'ArrowLeft' ? (index - 1 + tabs.length) % tabs.length
          : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1
      if (nextIndex < 0) return
      event.preventDefault()
      tabs[nextIndex].focus()
      select(nextIndex)
    })
  })

  copyButton.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(example.textContent ?? '')
      copyStatus.textContent = vi ? 'Đã sao chép ví dụ.' : 'Example copied.'
    } catch {
      copyStatus.textContent = vi ? 'Không dùng được clipboard. Hãy chọn và sao chép ví dụ thủ công.' : 'Clipboard unavailable. Select the example to copy it.'
    }
  })
}

function contentFor(key: string | undefined, vi: boolean) {
  return key && key in content ? (vi ? contentVi : content)[key as keyof typeof content] : null
}
