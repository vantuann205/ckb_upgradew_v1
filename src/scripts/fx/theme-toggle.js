const key = 'ckb-upgrade-watch:theme:v2'
const root = document.documentElement
let saved = null
try { saved = localStorage.getItem(key) } catch { /* storage unavailable */ }
root.dataset.theme = saved === 'dark' || saved === 'light' ? saved : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
const buttons = [...document.querySelectorAll('.theme-toggle')]
const sync = () => buttons.forEach(button => button.setAttribute('aria-pressed', String(root.dataset.theme === 'dark')))
buttons.forEach(button => button.addEventListener('click', () => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'
  try { localStorage.setItem(key, root.dataset.theme) } catch { /* storage unavailable */ }
  sync()
}))
sync()
