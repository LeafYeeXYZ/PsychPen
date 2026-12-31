const desktop = matchMedia('(min-width: 64rem)')
const menus = document.querySelector('.menus')
const panels = menus.querySelectorAll('details')
const chapters = menus.querySelector('.chapters')
const current = chapters.querySelector('[aria-current="page"]')

function reveal(link) {
  const nav = link.parentElement
  const box = nav.getBoundingClientRect()
  const item = link.getBoundingClientRect()
  if (item.top < box.top || item.bottom > box.bottom)
    nav.scrollTop += item.top - box.top - box.height / 2
}

function sizeMenus() {
  for (const panel of panels) panel.open = desktop.matches
  if (desktop.matches) reveal(current)
}
sizeMenus()
desktop.addEventListener('change', sizeMenus)

function closeMenus() {
  if (!desktop.matches) {
    for (const panel of panels) panel.open = false
  }
}
for (const panel of panels) {
  panel.addEventListener('toggle', () => {
    if (desktop.matches || !panel.open) return
    for (const other of panels) {
      if (other !== panel) other.open = false
    }
    const active = panel.querySelector('[aria-current]')
    if (active) reveal(active)
  })
}
document.addEventListener('click', (event) => {
  if (!menus.contains(event.target) || event.target.closest('a')) closeMenus()
})
document.addEventListener('focusin', (event) => {
  if (!menus.contains(event.target)) closeMenus()
})
document.addEventListener('keydown', (event) => {
  if (!desktop.matches && event.key === 'Escape') {
    menus.querySelector('details[open] summary')?.focus()
    closeMenus()
  }
})

const links = [...menus.querySelectorAll('.outline a')]
const headings = links.map((link) =>
  document.getElementById(decodeURIComponent(link.hash.slice(1))),
)
let selected
function showSection() {
  const offset =
    menus.getBoundingClientRect().bottom || document.querySelector('header').offsetHeight
  const atEnd =
    scrollY > 0 && Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight
  const active = atEnd
    ? links.at(-1)
    : links[headings.findLastIndex((heading) => heading.getBoundingClientRect().top <= offset + 30)]
  if (selected === active) return
  selected?.removeAttribute('aria-current')
  selected = active
  selected?.setAttribute('aria-current', 'location')
  if (selected && desktop.matches) reveal(selected)
}
if (links.length) {
  showSection()
  document.addEventListener('scroll', showSection, { passive: true })
  window.addEventListener('resize', showSection)
  window.addEventListener('load', showSection)
}

const trigger = document.querySelector('.search')
const dialog = document.querySelector('dialog')
const input = dialog.querySelector('input')
const results = dialog.querySelector('.results')
const message = dialog.querySelector('[role="status"]')
const zh = document.documentElement.lang === 'zh-CN'
let index
function normalize(text) {
  return text.toLowerCase().replace(/[\s._-]+/g, '')
}
function filterResults() {
  if (!index) return
  const query = normalize(input.value)
  const matches = index.filter(([name, context]) =>
    query ? normalize(name).includes(query) : !context,
  )
  results.replaceChildren()
  for (const [name, context, href] of matches) {
    const link = document.createElement('a')
    link.href = href
    link.textContent = name
    if (context) {
      const label = document.createElement('small')
      label.textContent = context
      link.append(label)
    }
    results.append(link)
  }
  message.textContent = matches.length
    ? ''
    : zh
      ? '未找到结果，请换个关键词。'
      : 'No results. Try another keyword.'
  results.scrollTop = 0
}

async function loadIndex() {
  const response = await fetch(dialog.dataset.index)
  if (!response.ok) throw new Error(response.statusText)
  index = await response.json()
}

// Old benchmark links may point to sections now on the accuracy page.
async function followAccuracyLink() {
  const { hash, search } = location
  if (!hash || !current.pathname.endsWith('/benchmarks/') || document.querySelector(':target'))
    return
  const target = new URL('../accuracy/', current.href)
  try {
    const path = target.pathname + decodeURIComponent(hash)
    await loadIndex()
    if (hash !== location.hash || !index.some(([, , href]) => href === path)) return
  } catch {
    return
  }
  target.hash = hash
  target.search = search
  location.replace(target)
}
void followAccuracyLink()

async function openSearch() {
  closeMenus()
  dialog.showModal()
  input.select()
  if (index) return
  message.textContent = zh ? '正在加载…' : 'Loading…'
  try {
    await loadIndex()
    filterResults()
  } catch {
    message.textContent = zh
      ? '搜索暂不可用，请使用章节目录。'
      : 'Search unavailable. Browse the chapters instead.'
  }
}

trigger.hidden = false
if (!/Mac|iPhone|iPad/.test(navigator.platform)) trigger.querySelector('kbd').textContent = 'Ctrl K'
trigger.addEventListener('click', () => void openSearch())
document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    if (dialog.open) input.select()
    else void openSearch()
  }
})
input.addEventListener('input', filterResults)
dialog.addEventListener('keydown', (event) => {
  if (event.isComposing) return
  if (event.key === 'Enter' && event.target === input) results.firstElementChild?.click()
  if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return
  event.preventDefault()
  const link = event.target.closest('a')
  if (event.key === 'ArrowDown') (link?.nextElementSibling ?? results.firstElementChild)?.focus()
  else (link?.previousElementSibling ?? input).focus()
})
dialog.addEventListener('click', (event) => {
  if (event.target === dialog || event.target.closest('button, a')) dialog.close()
})
