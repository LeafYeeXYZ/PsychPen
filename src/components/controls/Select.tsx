import { Check, ChevronDown, X } from 'lucide-react'
import { useId, useLayoutEffect, useRef, useState } from 'react'

import { useText } from '../../hooks/useLanguage'
import { useControl } from './Form'
import { usePopup } from './usePopup'

type Item = string | number
type Option<T extends Item> = {
  value: T
  label: string
  title?: string
  hint?: string
  disabled?: boolean
}

export type SelectProps<T extends Item = Item> = {
  options?: readonly Option<T>[]
  value?: T | null
  onChange?: (value: T) => void
  placeholder?: string
  emptyText?: string
  searchable?: boolean
  mode?: 'multiple' | 'tags'
  allowClear?: boolean
  maxCount?: number
  disabled?: boolean
  className?: string
  id?: string
  'aria-label'?: string
}

export function Select<T extends Item>(props: SelectProps<T>) {
  if (props.searchable || props.mode) return <Combo {...props} />
  return <NativeSelect {...props} />
}

function NativeSelect<T extends Item>({
  options = [],
  value,
  onChange,
  id,
  className = '',
  disabled,
  placeholder,
  emptyText,
  allowClear,
  'aria-label': label,
}: SelectProps<T>) {
  const tr = useText()
  const { field, attributes, disabled: busy } = useControl()
  const current = field ? field.value : value
  const index = options.findIndex((o) => o.value === current)
  return (
    <div className={`native-select ${className}`}>
      <select
        id={id}
        {...attributes}
        disabled={busy || disabled}
        aria-label={label ?? (field?.labelId ? undefined : placeholder)}
        value={index < 0 ? '' : String(index)}
        data-empty={index < 0}
        onChange={(event) => {
          const raw = event.currentTarget.value
          const choice = raw === '' ? undefined : options[Number(raw)]
          field?.update(choice?.value)
          if (choice) onChange?.(choice.value)
        }}
      >
        <option value="" disabled={!allowClear} hidden={!allowClear && options.length > 0}>
          {options.length
            ? (placeholder ?? tr('请选择', 'Select'))
            : (emptyText ?? tr('没有可选项', 'No options'))}
        </option>
        {options.map((o, i) => (
          <option key={o.value} value={i} disabled={o.disabled} title={o.title}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown size={15} aria-hidden />
    </div>
  )
}

const pageSize = 64

function Combo<T extends Item>({
  options = [],
  id,
  value,
  onChange,
  className = '',
  disabled,
  placeholder,
  emptyText,
  mode,
  allowClear,
  maxCount,
  'aria-label': label,
}: SelectProps<T>) {
  const tr = useText()
  const { field, attributes, disabled: busy } = useControl()
  const inactive = disabled || busy
  const current = field ? field.value : value
  const multiple = !!mode
  const tags = mode === 'tags'
  const selected: Item[] = Array.isArray(current)
    ? current
    : typeof current === 'string' || typeof current === 'number'
      ? [current]
      : []
  const input = useRef<HTMLInputElement>(null)
  const list = useId()
  const [show, setShow] = useState(false)
  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState(0)
  const [limit, setLimit] = useState(pageSize)
  const open = show && !inactive
  function close() {
    setShow(false)
    setQuery('')
    setCursor(0)
    setLimit(pageSize)
  }
  const { anchor, panel } = usePopup(open, close, true)
  const term = query.trim()
  const matched = !open
    ? []
    : !term
      ? options
      : options.filter((o) =>
          [o.label, o.value, o.title].some(
            (s) => s != null && String(s).toLocaleLowerCase().includes(term.toLocaleLowerCase()),
          ),
        )
  const choices: readonly Option<Item>[] =
    tags && term && !matched.some((o) => o.value === term)
      ? [{ value: term, label: term }, ...matched]
      : matched
  const full = maxCount !== undefined && selected.length >= maxCount
  function blocked(option: Option<Item>) {
    return !!option.disabled || (full && !selected.includes(option.value))
  }
  const active =
    choices[cursor] && !blocked(choices[cursor]) ? cursor : choices.findIndex((o) => !blocked(o))
  const activeId = active < 0 ? undefined : list + '-' + active
  const selectedLabels = selected.map(
    (item) => options.find((o) => o.value === item)?.label ?? String(item),
  )

  useLayoutEffect(() => {
    const box = panel.current
    const item = activeId && document.getElementById(activeId)
    if (!box || !item) return
    if (item.offsetTop < box.scrollTop) box.scrollTo(0, item.offsetTop)
    else if (item.offsetTop + item.offsetHeight > box.scrollTop + box.clientHeight)
      box.scrollTo(0, item.offsetTop + item.offsetHeight - box.clientHeight)
  }, [activeId, panel])

  function remove(item: Item) {
    field?.update(selected.filter((v) => v !== item))
    setQuery('')
    input.current?.focus()
  }
  function choose(option: Option<Item>) {
    if (blocked(option) || inactive) return
    const item = option.value
    if (multiple) {
      if (selected.includes(item)) remove(item)
      else field?.update([...selected, item])
      setQuery('')
      setCursor(0)
      if (
        tags ||
        (maxCount !== undefined && selected.length + 1 >= maxCount && !selected.includes(item))
      )
        close()
      input.current?.focus()
    } else {
      field?.update(item)
      close()
      const original = options.find((o) => o.value === item)
      if (original) onChange?.(original.value)
    }
  }

  function move(direction: 1 | -1) {
    if (!open) {
      setShow(true)
      setCursor(
        Math.max(
          0,
          options.findIndex((o) => o.value === current),
        ),
      )
      return
    }
    const size = choices.length
    for (let step = 1; step <= size; step++) {
      const pos = (active + step * direction + size) % size
      if (!blocked(choices[pos])) {
        setCursor(pos)
        return
      }
    }
  }
  return (
    <div
      className={`combo ${className}`}
      ref={anchor}
      data-open={open}
      data-disabled={inactive}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !inactive) {
          event.preventDefault()
          input.current?.focus()
          setShow(true)
        }
      }}
    >
      {multiple &&
        selected.map((item, index) => (
          <span className="combo-token" key={item}>
            <span title={selectedLabels[index]}>{selectedLabels[index]}</span>
            <button
              type="button"
              aria-label={tr('移除 {0}', 'Remove {0}', selectedLabels[index])}
              disabled={inactive}
              onClick={() => remove(item)}
            >
              <X size={13} aria-hidden />
            </button>
          </span>
        ))}
      <input
        id={id}
        {...attributes}
        ref={input}
        type="text"
        role="combobox"
        aria-label={label ?? (field?.labelId ? undefined : placeholder)}
        aria-autocomplete="list"
        autoComplete="off"
        spellCheck={false}
        aria-expanded={open}
        aria-controls={open ? list : undefined}
        aria-activedescendant={activeId}
        disabled={inactive}
        placeholder={
          multiple && selected.length
            ? ''
            : !multiple && open && selectedLabels.length
              ? selectedLabels[0]
              : placeholder
        }
        title={!multiple ? selectedLabels[0] : undefined}
        value={open ? query : multiple ? '' : (selectedLabels[0] ?? '')}
        onClick={() => {
          if (!open) {
            setCursor(
              Math.max(
                0,
                options.findIndex((o) => o.value === current),
              ),
            )
            setShow(true)
          }
        }}
        onChange={(event) => {
          let text = event.currentTarget.value
          if (!open && !multiple && selectedLabels[0] && text.startsWith(selectedLabels[0]))
            text = text.slice(selectedLabels[0].length)
          setQuery(text)
          setCursor(0)
          setLimit(pageSize)
          setShow(true)
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || event.keyCode === 229) return
          const key = event.key
          if (key === 'ArrowDown' || key === 'ArrowUp') {
            event.preventDefault()
            move(key === 'ArrowDown' ? 1 : -1)
          } else if (key === 'Enter' && open) {
            event.preventDefault()
            if (active >= 0) choose(choices[active])
            else close()
          } else if (key === 'Escape' && open) {
            event.preventDefault()
            event.stopPropagation()
            close()
          } else if (key === 'Tab') close()
          else if (key === 'Backspace' && !query && multiple && selected.length) {
            event.preventDefault()
            remove(selected[selected.length - 1])
          }
        }}
      />
      {allowClear && selected.length > 0 && (
        <button
          type="button"
          className="combo-clear"
          disabled={inactive}
          aria-label={tr('清空选择', 'Clear selection')}
          onClick={() => {
            field?.update(multiple ? [] : undefined)
            close()
            input.current?.focus()
          }}
        >
          <X size={15} aria-hidden />
        </button>
      )}
      {!tags && <ChevronDown className="combo-arrow" size={15} aria-hidden />}
      {open && (
        <div
          ref={panel}
          id={list}
          role="listbox"
          tabIndex={-1}
          popover="manual"
          className="control-popup options-popup"
          aria-label={label ?? placeholder ?? tr('选项', 'Options')}
          aria-multiselectable={multiple || undefined}
          onMouseDown={(e) => e.preventDefault()}
          onScroll={(event) => {
            const el = event.currentTarget
            if (el.scrollTop + el.clientHeight >= el.scrollHeight - 45 && limit < choices.length)
              setLimit(limit + pageSize)
          }}
        >
          {choices.slice(0, Math.max(limit, active + 1)).map((option, i) => {
            const chosen = selected.includes(option.value)
            return (
              <div
                role="option"
                tabIndex={-1}
                key={option.value}
                id={list + '-' + i}
                aria-disabled={blocked(option)}
                data-active={i === active}
                aria-selected={chosen}
                aria-posinset={i + 1}
                aria-setsize={choices.length}
                title={option.title ?? option.label}
                onClick={() => choose(option)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    choose(option)
                  }
                }}
              >
                {option.hint ? (
                  <span className="variable-option">
                    <span>{option.label}</span>
                    <small>{option.hint}</small>
                  </span>
                ) : (
                  <span>{option.label}</span>
                )}
                {chosen && <Check size={15} aria-hidden />}
              </div>
            )
          })}
          {!choices.length && (
            <div className="empty-choice" role="presentation">
              {tags
                ? tr('输入后按回车确认', 'Press Enter to add')
                : (emptyText ?? tr('没有可选项', 'No options'))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
