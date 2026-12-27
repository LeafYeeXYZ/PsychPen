import { Check, ChevronDown, ChevronRight, Search, X } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'

import { useStates } from '../../hooks/useStates'
import { groupFor, methodDetails, searchMethods, type CatalogMethod } from './methodCatalog'

export function CatalogPicker<T extends CatalogMethod>({
  active,
  onChange,
  groups,
  recent,
  title,
}: {
  active: T
  onChange: (next: T) => void
  groups: Record<string, T[]>
  recent?: T[]
  title: '绘图' | '统计'
}) {
  const disabled = useStates((s) => s.disabled)
  const [category, setCategory] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const host = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const groupList = useRef<HTMLDivElement>(null)
  const choices = useRef<HTMLDivElement>(null)
  const id = useId()
  const open = category !== null && !disabled
  const filtering = Boolean(query.trim())
  const menu: Record<string, T[]> = recent?.length ? { 最近使用: recent, ...groups } : groups
  const categories = Object.keys(menu)
  const methods = filtering ? searchMethods(groups, query) : category ? (menu[category] ?? []) : []
  const label = '选择' + title + '功能'

  useEffect(() => {
    if (disabled || open) return
    function shortcut(event: globalThis.KeyboardEvent) {
      if (
        event.key !== '/' ||
        event.isComposing ||
        event.defaultPrevented ||
        event.altKey ||
        event.metaKey ||
        event.ctrlKey ||
        event.repeat
      )
        return
      if (
        event.target instanceof Element &&
        event.target.closest(
          'input, textarea, select, [contenteditable], [role="combobox"], [role="textbox"], [role="dialog"], dialog',
        )
      )
        return
      if (document.querySelector('dialog[open],.ant-drawer-open,.ant-select-open')) return
      event.preventDefault()
      setQuery('')
      setCategory(groupFor(groups, active))
    }
    document.addEventListener('keydown', shortcut)
    return () => document.removeEventListener('keydown', shortcut)
  }, [active, disabled, groups, open])
  useEffect(() => {
    if (!open) return
    function outside(event: Event) {
      if (event.target instanceof Node && !host.current?.contains(event.target)) setCategory(null)
    }
    function blur() {
      setCategory(null)
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside, true)
    window.addEventListener('blur', blur)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside, true)
      window.removeEventListener('blur', blur)
    }
  }, [open])
  useLayoutEffect(() => {
    if (!open) return
    // 触屏打开时不唤起软键盘。键盘用户可以直接输入缩写或按方向键。
    if (matchMedia('(pointer: fine)').matches) search.current?.focus({ preventScroll: true })
    else
      choices.current
        ?.querySelector<HTMLButtonElement>('[aria-current="true"]')
        ?.focus({ preventScroll: true })
    groupList.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [open])

  function close() {
    setCategory(null)
    trigger.current?.focus({ preventScroll: true })
  }
  function show() {
    setQuery('')
    setCategory(groupFor(groups, active))
  }
  function choose(method: T) {
    close()
    if (method !== active) onChange(method)
  }
  function keyboard(event: KeyboardEvent<HTMLElement>) {
    if (event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey) return
    const { key, target } = event
    if (!open) {
      if (key === 'ArrowDown' || key === 'ArrowUp') {
        event.preventDefault()
        show()
      }
      return
    }
    const inGroups = target instanceof Node && groupList.current?.contains(target)
    const inSearch = target === search.current
    const items = Array.from(
      (inGroups ? groupList : choices).current?.querySelectorAll('button') ?? [],
    )
    const index = items.findIndex((item) => item === target)
    if (key === 'Escape') close()
    else if (inSearch && key === 'Enter' && filtering && methods.length) choose(methods[0])
    else if (inGroups && key === 'ArrowRight') choices.current?.querySelector('button')?.focus()
    else if (!inSearch && key === 'ArrowLeft' && !filtering)
      groupList.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus()
    else if (
      key === 'ArrowDown' ||
      key === 'ArrowUp' ||
      (!inSearch && (key === 'Home' || key === 'End'))
    ) {
      if (!items.length) return
      const next =
        key === 'Home'
          ? 0
          : key === 'End'
            ? items.length - 1
            : key === 'ArrowDown'
              ? index + 1
              : index < 0
                ? items.length - 1
                : index - 1
      if (next < 0 || next >= items.length) search.current?.focus()
      else {
        if (inGroups) setCategory(categories[next])
        items[next].focus()
      }
    } else return
    event.preventDefault()
    event.stopPropagation()
  }

  return (
    <div
      className="method-picker"
      role="group"
      aria-label={label}
      data-wide={title === '统计'}
      ref={host}
    >
      <button
        onKeyDown={keyboard}
        type="button"
        ref={trigger}
        className="header-control method-trigger"
        aria-label={label + '，当前为' + active}
        aria-haspopup="dialog"
        aria-controls={open ? id : undefined}
        aria-expanded={open}
        title={active + '　按 / 搜索'}
        aria-keyshortcuts="/"
        disabled={disabled}
        onClick={open ? close : show}
      >
        <span>{active}</span>
        <kbd aria-hidden>/</kbd>
        <ChevronDown size={16} aria-hidden />
      </button>
      {open && (
        <div id={id} className="method-catalog" role="dialog" aria-label={label}>
          <div className="catalog-search">
            <Search size={17} aria-hidden />
            <input
              onKeyDown={keyboard}
              type="search"
              ref={search}
              autoComplete="off"
              aria-label={'搜索全部' + title + '方法'}
              placeholder={
                title === '统计' ? '搜索方法，如「中介」或 EFA' : '搜索图表，如「散点」或 3D'
              }
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            {query && (
              <button
                onKeyDown={keyboard}
                type="button"
                aria-label="清空搜索"
                onClick={() => {
                  setQuery('')
                  search.current?.focus()
                }}
              >
                <X size={16} aria-hidden />
              </button>
            )}
          </div>
          <div className="catalog-body" data-searching={filtering}>
            {!filtering && (
              <div ref={groupList} className="catalog-groups" role="group" aria-label="分类">
                {categories.map((name) => (
                  <button
                    onKeyDown={keyboard}
                    key={name}
                    type="button"
                    aria-pressed={category === name}
                    tabIndex={category === name ? 0 : -1}
                    onClick={() => setCategory(name)}
                  >
                    <span>{name}</span>
                    {category === name ? (
                      <ChevronRight size={16} aria-hidden />
                    ) : (
                      <small>{menu[name].length}</small>
                    )}
                  </button>
                ))}
              </div>
            )}
            <div
              className="catalog-methods"
              key={category + query}
              ref={choices}
              role="group"
              aria-label={filtering ? '搜索结果' : (category ?? '')}
            >
              <p role="status">
                {filtering
                  ? `找到 ${methods.length} 个结果`
                  : `${category}  ·  ${methods.length} 项`}
              </p>
              {methods.map((method) => (
                <button
                  onKeyDown={keyboard}
                  type="button"
                  key={method}
                  aria-current={method === active}
                  onClick={() => choose(method)}
                >
                  <span>
                    {method}
                    <small>{methodDetails[method].summary}</small>
                  </span>
                  {method === active && <Check size={17} aria-hidden />}
                </button>
              ))}
              {!methods.length && <p>试试其他名称或英文缩写</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
