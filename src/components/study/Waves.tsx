import { ArrowLeftRight, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'

import { useData } from '../../hooks/useData'
import { suggestRole, uniqueRole, type Role } from '../../lib/study/fields'
import {
  observations,
  wavesReport,
  toLong,
  type Shape,
  type LongStep,
  type Policy,
  type Observation,
} from '../../lib/study/waves'
import type { Variable } from '../../types'
import {
  Choose,
  Count,
  ResultGrid,
  ResetButton,
  errorMessage,
  useConfirmChange,
  words,
} from './shared'

function roleName(role: Role) {
  const { study, dataCols } = useData.getState()
  const names = new Set(dataCols.map((c) => c.name))
  const saved = study?.fields?.filter((f) => names.has(f.name)) ?? []
  const confirmed = new Set(saved.filter((f) => f.role).map((f) => f.name))
  return uniqueRole(
    [
      ...saved,
      ...dataCols
        .filter((c) => !confirmed.has(c.name))
        .map((c) => ({ name: c.name, role: suggestRole(c.name) })),
    ],
    role,
  )
}

function inspect(rows: Observation[], cols: Variable[], step: Shape, group: string, score: string) {
  try {
    if (step.kind === 'wide') {
      const info = wavesReport(rows, step.id, step.time, group, score, step.policy)
      const issue =
        (info.missing.length || info.duplicates.length) && step.policy === 'ask'
          ? '请在左侧选择重复和缺失键的处理方式'
          : !info.kept.size
            ? '没有可转换的观测'
            : ''
      return { info, count: info.kept.size, issue }
    }
    if (!step.markers && step.waves.length > 100) throw new Error('一次最多手动设置 100 个时点')
    const seen = new Set<string | number>()
    let count = 0
    for (const { row, index } of rows) {
      const id = row[step.id]
      if (!step.id || id === undefined || seen.has(id))
        throw new Error('宽表要求被试 ID 唯一且非空，请核对源行 ' + index)
      seen.add(id)
      count += step.markers
        ? step.markers.filter((n) => row[n] !== undefined).length
        : step.waves.length
    }
    const preview = toLong(rows.slice(0, 12), cols, step)
    return { preview, count }
  } catch (e) {
    return { issue: errorMessage(e) }
  }
}

export function Waves() {
  const cols = useData((s) => s.dataCols)
  const input = useData((s) => s.data)
  const filtered = useData((s) => s.dataRows)
  const study = useData((s) => s.study)
  const { dialog, disabled, ask } = useConfirmChange()
  const inverse = study?.inverse
  const [wide, switchMode] = useState(!inverse)
  const [auto, setAuto] = useState(!!inverse)
  const [id, setID] = useState(() => inverse?.id || roleName('被试 ID'))
  const [time, setTime] = useState(() => roleName('时点'))
  const [group, setGroup] = useState(() => roleName('组别'))
  const [score, setScore] = useState(() => cols.find((c) => c.scored?.scale === c.name)?.name ?? '')
  const [policy, setPolicy] = useState<Policy>('ask')
  const [waveName, setName] = useState('时点')
  const [labels, setLabels] = useState('0，1')
  const [series, edit] = useState<LongStep['series']>([{ name: '得分', columns: ['', ''] }])
  const filter = study?.recipe.filter ?? '',
    seed = study?.recipe.seed ?? 2026
  const rows = useMemo(
    () =>
      filter && input
        ? observations(input, cols, filter, seed).rows
        : filtered.map((row, i) => ({ row, index: i + 1 })),
    [filter, input, cols, seed, filtered],
  )
  const step: Shape = useMemo(() => {
    if (wide) return { kind: 'wide', id, time, policy, filter, seed }
    if (auto && inverse) return { ...inverse, filter, seed }
    const waves = words(labels)
      .slice(0, 101)
      .map((v) => (String(Number(v)) === v && Number.isFinite(Number(v)) ? Number(v) : v))
    return {
      kind: 'long',
      id,
      time: waveName.trim(),
      waves,
      series: series.map((s) => ({
        name: s.name.trim(),
        columns: waves.map((_, i) => s.columns[i] ?? ''),
      })),
      filter,
      seed,
    }
  }, [wide, id, time, policy, filter, seed, auto, inverse, labels, waveName, series])
  const result = useMemo(
    () => inspect(rows, cols, step, group, score),
    [rows, cols, step, group, score],
  )
  const info = result.info
  function patch(index: number, value: Partial<LongStep['series'][number]>) {
    edit((items) => items.map((s, i) => (i === index ? { ...s, ...value } : s)))
  }
  function apply() {
    ask({
      label: wide ? '转为宽表' : '转为长表',
      body: (
        <>
          <p>
            把当前筛选后的 {rows.length} 行转为 {result.count}{' '}
            行，保留源行号。新表使用当前缺失处理、插值和计算后的值，原有筛选和变量处理设置会归入历史步骤
          </p>
          {info && (
            <p>
              暂不纳入缺失键 {info.missing.length} 行，重复键涉及 {info.ambiguous} 行。
              {
                {
                  ask: '没有重复键。',
                  hold: '重复键的全部观测暂缓。',
                  first: '每组重复键只保留首条。',
                  last: '每组重复键只保留末条。',
                }[policy]
              }
              核查用得分不筛除其他观测
            </p>
          )}
          <p>需要回到导入时的数据，可用「恢复原表」</p>
        </>
      ),
      action: () => useData.getState().convert(step),
    })
  }
  return (
    <div className="component-main study-page">
      <section className="component-form">
        <div className="panel-heading">
          <h1>
            <ArrowLeftRight size={17} />
            追踪与宽长转换
          </h1>
          <span>{rows.length} 行</span>
        </div>
        <div className="study-form">
          <div className="panel-options" role="group" aria-label="转换方向">
            <button type="button" aria-pressed={wide} onClick={() => switchMode(true)}>
              长表核查与转宽
            </button>
            <button type="button" aria-pressed={!wide} onClick={() => switchMode(false)}>
              宽表转长
            </button>
          </div>
          {!wide && inverse && (
            <label>
              <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />{' '}
              按上次转换的映射还原
            </label>
          )}
          {(wide || !inverse || !auto) && (
            <Choose title="被试 ID" value={id} set={setID} cols={cols} />
          )}
          {wide ? (
            <>
              <Choose title="时点" value={time} set={setTime} cols={cols} />
              <Choose title="组别" value={group} set={setGroup} cols={cols} optional />
              <Choose title="核查用得分" value={score} set={setScore} cols={cols} optional />
              <label>
                重复和缺失键
                <select
                  value={policy}
                  onChange={(e) => {
                    const v = e.target.value
                    if (v === 'first' || v === 'last' || v === 'ask' || v === 'hold') setPolicy(v)
                  }}
                >
                  <option value="ask">检查后再决定</option>
                  <option value="hold">暂缓全部重复记录</option>
                  <option value="first">每个重复键保留首条</option>
                  <option value="last">每个重复键保留末条</option>
                </select>
              </label>
              <p>缺少被试或时点时，明确选择处理方式后才会暂缓对应记录。首条和末条按当前行序确定</p>
            </>
          ) : inverse && auto ? (
            <p>
              按 {inverse.id} 展开 {inverse.waves.length}{' '}
              个时点，以原始行号还原实际存在的记录，保留所有测量值都缺失的原始观测
            </p>
          ) : (
            <>
              <label>
                时点列名
                <input value={waveName} onChange={(e) => setName(e.target.value)} />
              </label>
              <label>
                时点标签 · 按顺序输入
                <input
                  value={labels}
                  onChange={(e) => setLabels(e.target.value)}
                  placeholder="0，1"
                />
              </label>
              {series.map((s, i) => (
                <fieldset key={i}>
                  <label>
                    测量列名 {i + 1}
                    <input value={s.name} onChange={(e) => patch(i, { name: e.target.value })} />
                  </label>
                  {words(labels)
                    .slice(0, 100)
                    .map((t, j) => (
                      <Choose
                        key={j}
                        title={'时点 ' + t + ' 对应列'}
                        value={s.columns[j] ?? ''}
                        set={(v) => {
                          const names = s.columns.slice()
                          names[j] = v
                          patch(i, { columns: names })
                        }}
                        cols={cols}
                      />
                    ))}
                  {series.length > 1 && (
                    <button
                      type="button"
                      className="action-button"
                      onClick={() => edit((all) => all.filter((_, k) => k !== i))}
                    >
                      <Trash2 size={14} />
                      移除此组
                    </button>
                  )}
                </fieldset>
              ))}
              <button
                type="button"
                className="action-button"
                onClick={() => edit((s) => [...s, { name: '', columns: [] }])}
              >
                <Plus size={14} />
                添加测量组
              </button>
              <p>未映射的列会随被试带到各时点。一次可手动设置 100 个时点</p>
            </>
          )}
          <div className="study-commit">
            <button
              type="button"
              className="action-button primary"
              disabled={disabled || !!result.issue || !result.count}
              onClick={apply}
            >
              <ArrowLeftRight size={15} />
              {wide ? '转为宽表' : '转为长表'}
            </button>
          </div>
        </div>
      </section>
      <section className="study-content">
        <div className="study-title">
          <h2>{wide ? '被试与时点核查' : '长表预览'}</h2>
          <ResetButton ask={ask} />
        </div>
        {result.issue && (
          <p role="status" className="sheet-warning">
            {result.issue}
          </p>
        )}
        {info && (
          <>
            <p>
              {score
                ? '仅在下面的样本统计中要求「' + score + '」非缺失。'
                : '按被试和时点有效的观测统计。'}
              {policy === 'ask' && info.duplicates.length
                ? '冲突记录暂不计入，转换前需明确处理方式。'
                : ''}
              各波按时点值排序，流失和新增以第一波为基准
            </p>
            <dl className="study-counts">
              <Count name="有效观测" value={info.usable} />
              <Count name="被试" value={info.people} />
              <Count name="全波完整" value={info.complete} />
              <Count name="重复键" value={info.duplicates.length} />
            </dl>
            <ResultGrid
              head={['时点', '有效被试', '较首波流失', '较首波新增']}
              total={info.summary.length}
              row={(i) => {
                const s = info.summary[i]
                return [s.wave, s.n, s.lost, s.added]
              }}
            />
            <h3>重复与缺失</h3>
            {info.duplicates.length ? (
              <ResultGrid
                head={['被试', '时点', '源行号', '处理']}
                total={info.duplicates.length}
                row={(i) => {
                  const d = info.duplicates[i]
                  return [
                    d.person,
                    d.wave,
                    d.indices.join('、'),
                    { ask: '待确认', hold: '全部暂缓', first: '保留首条', last: '保留末条' }[
                      policy
                    ],
                  ]
                }}
              />
            ) : (
              <p>没有重复的被试与时点</p>
            )}
            <p>
              {info.missing.length
                ? '缺失键源行号　' + info.missing.join('、')
                : '没有缺失的被试或时点'}
            </p>
            {group && (
              <>
                <h3>组别变化</h3>
                <p>
                  {info.changed.length
                    ? '组别发生变化的被试　' + info.changed.join('、')
                    : '未发现被试在纳入时点间改变组别'}
                  {info.missingGroup.length ? '　组别缺失　' + info.missingGroup.join('、') : ''}
                </p>
              </>
            )}
            <h3>转换范围</h3>
            <p>
              会生成 {info.kept.size}{' '}
              行，每个时点保留一组测量列与源行号。转换保留得分缺失的记录，具体得分只用于上方核查
            </p>
          </>
        )}
        {result.preview && (
          <>
            <p>共 {result.count} 行，将展示前 12 名被试的展开结果</p>
            <ResultGrid
              head={result.preview.columns.map((c) => c.name)}
              total={result.preview.data.length}
              row={(i) => result.preview.columns.map((c) => result.preview.data[i][c.name] ?? '—')}
            />
          </>
        )}
      </section>
      {dialog}
    </div>
  )
}
