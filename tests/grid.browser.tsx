import { createRoot } from 'react-dom/client'

import { Grid } from '../src/components/grid/Grid'

async function until(ready: () => boolean, message: string) {
  for (let i = 0; i < 90; i++) {
    if (ready()) return
    await new Promise(requestAnimationFrame)
  }
  throw new Error(message)
}

export async function checkGrid() {
  const host = document.createElement('div')
  host.style.cssText =
    'position:fixed;inset:0 auto auto 0;width:640px;height:360px;background:white'
  document.body.append(host)
  const root = createRoot(host)
  // Generate values only when read. Never allocate the row × column product.
  const rows = Array.from({ length: 1_000_000 }, (_, i) => i)
  let reads = 0
  const columns = Array.from({ length: 4096 }, (_, i) => ({
    field: 'c' + i,
    headerName: '列' + i,
    width: 140,
    pinned: i === 0,
    value(row: number) {
      reads++
      return row + '/' + i
    },
  }))
  try {
    root.render(<Grid label="预览" rows={rows} columns={columns} />)
    const cell = (r: number, c: number) =>
      host.querySelector<HTMLElement>(
        '[aria-rowindex="' + (r + 2) + '"] [aria-colindex="' + (c + 1) + '"]',
      )
    await until(() => cell(0, 0)?.textContent === '0/0', '未加载首行')
    const grid = host.querySelector<HTMLElement>('[role=grid]')
    if (!grid) throw new Error('未加载预览')
    const header = host.querySelector<HTMLElement>('[role=columnheader][aria-colindex="2"]')
    if (!header) throw new Error('未加载列标题')
    for (let i = 0; i < 2; i++) {
      header.click()
      await new Promise(requestAnimationFrame)
      if (header.hasAttribute('aria-sort') || cell(0, 1)?.textContent !== '0/1')
        throw new Error('点击列标题改变了行顺序')
    }
    grid.focus()
    const key = (name: string, modifiers: KeyboardEventInit = {}) =>
      grid.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, ...modifiers }))
    key('End', { ctrlKey: true })
    await until(() => cell(999999, 4095)?.textContent === '999999/4095', '无法定位右下角')
    const last = cell(999999, 4095)?.getBoundingClientRect()
    const pinned = cell(999999, 0)?.getBoundingClientRect()
    if (
      !last ||
      !pinned ||
      Math.abs(last.bottom - grid.clientHeight) > 1 ||
      Math.abs(last.right - grid.clientWidth) > 1 ||
      pinned.left !== 0
    )
      throw new Error('末行或固定列位置异常')
    for (const fraction of [0.12, 0.97, 0.5]) {
      grid.scrollTop = Math.round((grid.scrollHeight - grid.clientHeight) * fraction)
      grid.scrollLeft = Math.round((grid.scrollWidth - grid.clientWidth) * fraction)
      const index = Math.round((rows.length - 1) * fraction)
      await until(() => Boolean(cell(index, 0)), '大幅跳转后未渲染目标行')
      if (host.querySelectorAll('[role=gridcell]').length > 450) throw new Error('渲染了过多单元格')
    }
    key('Home', { ctrlKey: true })
    await until(() => cell(0, 0)?.textContent === '0/0', '无法返回首行')
    key('ArrowRight')
    await until(() => cell(0, 1)?.dataset.active === 'true', '方向键定位异常')
    key('ArrowUp')
    await until(
      () =>
        grid.getAttribute('aria-activedescendant') ===
        host.querySelector('[role=columnheader][aria-colindex="2"]')?.id,
      '无法定位列标题',
    )
    key('ArrowRight', { shiftKey: true })
    await until(
      () => cell(0, 1)?.textContent === '0/2' && cell(0, 2)?.textContent === '0/1',
      '移动列后数据错位',
    )
    key('ArrowRight', { altKey: true })
    await until(() => cell(0, 2)?.offsetWidth === 156, '无法调整列宽')
    if (reads > 10_000) throw new Error('读取了过多不可见数据')
    root.render(<Grid label="预览" rows={[]} columns={columns} empty="没有符合条件的记录" />)
    await until(
      () =>
        host.querySelector('[role=status]')?.textContent === '没有符合条件的记录' && !cell(0, 0),
      '空表仍显示旧数据',
    )
  } finally {
    root.unmount()
    host.remove()
  }
}
