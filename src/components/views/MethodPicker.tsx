import { Check, ChevronDown } from 'lucide-react'
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'

import { useData } from '../../hooks/useData'
import { useLanguage } from '../../hooks/useLanguage'
import {
  MAIN_PAGES_LABELS,
  PLOTS_SUB_PAGES_MAP,
  STATISTICS_SUB_PAGES_MAP,
  TOOLS_VIEW_SUB_PAGES_LABELS,
  VARIABLE_SUB_PAGES_LABELS,
  useNav,
} from '../../hooks/useNav'
import { useStates } from '../../hooks/useStates'
import { menuName } from '../../lib/menu'
import { CatalogPicker } from './CatalogPicker'
import { recentMethods } from './methodCatalog'

function Picker<T extends string>({
  active,
  onChange,
  items,
}: {
  active: T
  onChange: (page: T) => void
  items: T[]
}) {
  const lang = useLanguage()
  const disabled = useStates((s) => s.disabled)
  const title = useNav((s) => s.activeMainPage)
  const listId = useId()
  const highlighted = useRef<HTMLButtonElement>(null)
  const [cursor, setCursor] = useState<{ item: T; scroll: boolean } | null>(null)
  const open = cursor !== null && !disabled
  const label =
    lang === 'en'
      ? title === '工具'
        ? 'Choose a tool'
        : 'Choose a variable operation'
      : '选择' + title + '功能'

  useLayoutEffect(() => {
    if (cursor?.scroll) highlighted.current?.scrollIntoView({ block: 'nearest' })
  }, [cursor])

  function choose(method: T) {
    setCursor(null)
    if (method !== active) onChange(method)
  }

  function handleKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.nativeEvent.isComposing || event.ctrlKey || event.metaKey || event.altKey) return
    const index = items.indexOf(cursor?.item ?? active)
    let next: T
    switch (event.key) {
      case 'ArrowDown':
        next = open ? items[(index + 1) % items.length] : active
        break
      case 'ArrowUp':
        next = open ? items[(index + items.length - 1) % items.length] : active
        break
      case 'Home':
        next = items[0]
        break
      case 'End':
        next = items[items.length - 1]
        break
      case 'Enter':
      case ' ':
        if (!cursor) return
        event.preventDefault()
        choose(cursor.item)
        return
      case 'Escape':
        if (!open) return
        event.preventDefault()
        setCursor(null)
        return
      default: {
        if (event.key.length !== 1) return
        const prefix = event.key.toLowerCase()
        const match = [...items.slice(index + 1), ...items.slice(0, index + 1)].find((item) =>
          menuName(item, lang).toLowerCase().startsWith(prefix),
        )
        if (!match) return
        next = match
      }
    }
    event.preventDefault()
    setCursor({ item: next, scroll: true })
  }

  return (
    <div className="method-picker">
      <button
        type="button"
        role="combobox"
        className="header-control method-trigger"
        aria-label={label}
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? listId + '-' + items.indexOf(cursor.item) : undefined}
        title={menuName(active, lang)}
        disabled={disabled}
        onKeyDown={handleKey}
        onBlur={() => setCursor(null)}
        // In WebKit, blur can close the list before the same click reopens it.
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true })
          setCursor(open ? null : { item: active, scroll: true })
        }}
      >
        <span>{menuName(active, lang)}</span>
        <ChevronDown size={16} aria-hidden />
      </button>
      <div
        id={listId}
        className="method-list"
        role="listbox"
        tabIndex={-1}
        aria-label={label}
        hidden={!open}
        onMouseDown={(event) => event.preventDefault()}
      >
        {items.map((method, index) => {
          const focused = cursor?.item === method
          return (
            <button
              key={method}
              ref={focused ? highlighted : null}
              type="button"
              role="option"
              id={listId + '-' + index}
              tabIndex={-1}
              aria-selected={method === active}
              data-highlighted={focused}
              onPointerMove={(event) => {
                if (!focused && event.pointerType === 'mouse')
                  setCursor({ item: method, scroll: false })
              }}
              onClick={() => choose(method)}
            >
              {menuName(method, lang)}
              {method === active && <Check size={15} aria-hidden />}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function MethodPicker() {
  const nav = useNav()
  const records = useData((s) => (nav.activeMainPage === '统计' ? s.records : undefined))
  switch (nav.activeMainPage) {
    case MAIN_PAGES_LABELS.DATA:
      return null
    case MAIN_PAGES_LABELS.VARIABLE:
      return (
        <Picker
          items={Object.values(VARIABLE_SUB_PAGES_LABELS)}
          active={nav.activeVariableViewSubPage}
          onChange={nav.setVariableViewSubPage}
        />
      )
    case MAIN_PAGES_LABELS.PLOTS:
      return (
        <CatalogPicker
          title="绘图"
          key="plots"
          groups={PLOTS_SUB_PAGES_MAP}
          active={nav.activePlotsViewSubPage}
          onChange={nav.setPlotsViewSubPage}
        />
      )
    case MAIN_PAGES_LABELS.STATISTICS:
      return (
        <CatalogPicker
          title="统计"
          key="statistics"
          groups={STATISTICS_SUB_PAGES_MAP}
          recent={records && recentMethods(records)}
          active={nav.activeStatisticsViewSubPage}
          onChange={nav.setStatisticsViewSubPage}
        />
      )
    case MAIN_PAGES_LABELS.TOOLS:
      return (
        <Picker
          items={Object.values(TOOLS_VIEW_SUB_PAGES_LABELS)}
          active={nav.activeToolsViewSubPage}
          onChange={nav.setToolsViewSubPage}
        />
      )
  }
}
