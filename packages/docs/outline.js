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

// Most former statistics sections kept their IDs. Only renamed sections and
// sections promoted to whole chapters need explicit destinations.
const movedSections = new Map([
  ['prepare-a-file', '#import-data'],
  ['check-the-import', '#preview-and-export'],
  ['save-or-replace-a-dataset', '#storage-and-privacy'],
  ['预览导出和清除数据', '#预览与导出'],
  ['request-an-analysis', '#example-requests'],
  ['提出分析请求', '#分析示例'],
  ['check-the-sources', '#results-and-references'],
  ['核对解读来源', '#结果与引用'],
  ['上下文和缓存', '#数据发送与上下文'],
  ['t分布动态演示', '#t-分布动态演示'],
  ['统计量与p值相互转换', '#统计量与-p-值换算'],
  ['总览', '#方法选择'],
  ['overview', '#choosing-a-method'],
  ['描述与频数', 'descriptives/'],
  ['descriptives', 'descriptives/'],
  ['方差分析', 'anova/'],
  ['anova', 'anova/'],
  ['多层与追踪', 'mixed/'],
  ['mixed-models', 'mixed/'],
  ['中介与调节', 'mediation/'],
  ['mediation', 'mediation/'],
  ['信度与一致性', 'reliability/'],
  ['reliability-and-agreement', 'reliability/'],
  ['因素与结构', '#方法选择'],
  ['latent-models', '#choosing-a-method'],
  ['探索性因素分析-efa', 'efa/'],
  ['exploratory-factor-analysis-efa', 'efa/'],
  ['验证性因素分析-cfa', 'cfa/'],
  ['confirmatory-factor-analysis-cfa', 'cfa/'],
  ['潜在剖面分析-lpa', 'lpa/'],
  ['latent-profile-analysis-lpa', 'lpa/'],
  ['保留几个因子', 'efa/#因子数与平行分析'],
  ['how-many-factors', 'efa/#factor-retention-and-parallel-analysis'],
  ['哪些题目需要修订', 'efa/#载荷与题目诊断'],
  ['which-items-need-revision', 'efa/#loadings-and-item-diagnostics'],
  ['结构稳定性与因子得分', 'efa/#结构稳定性'],
  ['stability-and-scores', 'efa/#factor-stability'],
  ['单样本t检验', 'tests/#单样本-t-检验'],
  ['独立样本t检验', 'tests/#独立样本-t-检验'],
  ['配对样本t检验', 'tests/#配对样本-t-检验'],
  ['不等方差t检验-welchs-t-test', 'tests/#不等方差-t-检验-welch'],
])

async function followMovedSection() {
  const { hash, search } = location
  if (!hash || document.querySelector(':target')) return
  try {
    const id = decodeURIComponent(hash.slice(1))
    const moved = movedSections.get(id)
    if (moved?.startsWith('#') && document.getElementById(moved.slice(1))) {
      location.replace(moved)
      return
    }
    const stats = current.pathname.endsWith('/statistics/')
    if (!stats && !current.pathname.endsWith('/benchmarks/')) return
    const base = stats ? current.pathname : new URL('../accuracy/', current.href).pathname
    if (!index) await loadIndex()
    if (hash !== location.hash) return
    const entry = index.find(([, , url]) =>
      stats && moved ? url === base + moved : url.startsWith(base) && url.endsWith('#' + id),
    )
    if (!entry) return
    const target = new URL(entry[2], current.href)
    target.search = search
    location.replace(target)
  } catch {
    return
  }
}
void followMovedSection()
window.addEventListener('hashchange', () => void followMovedSection())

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
