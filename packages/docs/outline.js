// Use native disclosures on small screens and keep the current section in view.
const wide = matchMedia('(min-width: 57rem)')
const menus = document.querySelectorAll('aside details')
function sizeOutline() {
  for (const menu of menus) menu.open = wide.matches
}
sizeOutline()
wide.addEventListener('change', sizeOutline)

const links = [...document.querySelectorAll('aside a[href^="#"]')]
const headings = links.map((link) =>
  document.getElementById(decodeURIComponent(link.hash.slice(1))),
)
let selected
function showSection() {
  const active =
    links[headings.findLastIndex((heading) => heading.getBoundingClientRect().top <= 90)]
  if (selected === active) return
  selected?.removeAttribute('aria-current')
  selected = active
  selected?.setAttribute('aria-current', 'location')
}
showSection()
document.addEventListener('scroll', showSection, { passive: true })
window.addEventListener('resize', showSection)
