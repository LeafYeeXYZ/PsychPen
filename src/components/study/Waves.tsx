import { ArrowLeftRight, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'

import { useData } from '../../hooks/useData'
import { useText, useLanguage } from '../../hooks/useLanguage'
import { tx } from '../../lib/locale'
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
  StudySelect,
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
          ? tx(
              '请在左侧选择重复和缺失键的处理方式',
              'Choose how to handle missing and duplicate keys.',
            )
          : !info.kept.size
            ? tx('没有可转换的观测', 'No observations to reshape.')
            : ''
      return { info, count: info.kept.size, issue }
    }
    if (!step.markers && step.waves.length > 100)
      throw new Error(tx('一次最多手动设置 100 个时点', 'Set up to 100 time points manually.'))
    const seen = new Set<string | number>()
    let count = 0
    for (const { row, index } of rows) {
      const id = row[step.id]
      if (!step.id || id === undefined || seen.has(id))
        throw new Error(
          tx(
            '宽表要求被试 ID 唯一且非空，请核对源行 {0}',
            'Wide data require unique, nonempty subject IDs. Check source row {0}.',
            index,
          ),
        )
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
  const tr = useText()

  const language = useLanguage()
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
  const [waveName, setName] = useState(tr('时点', 'Time'))
  const [labels, setLabels] = useState(tr('0，1', '0, 1'))
  const [series, edit] = useState<LongStep['series']>([
    { name: tr('得分', 'Score'), columns: ['', ''] },
  ])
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
    const english = language === 'en' || undefined
    if (wide) return { kind: 'wide', english, id, time, policy, filter, seed }
    if (auto && inverse) return { ...inverse, filter, seed }
    const waves = words(labels)
      .slice(0, 101)
      .map((v) => (String(Number(v)) === v && Number.isFinite(Number(v)) ? Number(v) : v))
    return {
      kind: 'long',
      english,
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
  }, [wide, id, time, policy, filter, seed, auto, inverse, labels, waveName, series, language])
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
      label: wide ? tr('转为宽表', 'Convert to wide') : tr('转为长表', 'Convert to long'),
      body: (
        <>
          <p>
            {tr(
              '将筛选后的 {0} 行转为 {1} 行，保留源行号。新表使用处理后的值，原有筛选和变量设置不再生效。',
              'Reshape {0} filtered rows into {1} rows. Keep source row numbers and processed values. The original filters and variable settings no longer apply.',
              rows.length,
              result.count,
            )}
          </p>
          {info && (
            <p>
              {tr(
                '缺失键排除 {0} 行，重复键涉及 {1} 行。',
                'Rows excluded for missing keys: {0}. Rows with duplicate keys: {1}. ',
                info.missing.length,
                info.ambiguous,
              )}
              {
                {
                  ask: tr('没有重复键。', 'All keys are unique. '),
                  hold: tr(
                    '重复键的全部观测暂缓。',
                    'All rows with duplicate keys will be set aside. ',
                  ),
                  first: tr('每组重复键只保留首条。', 'Only the first row per key will be kept. '),
                  last: tr('每组重复键只保留末条。', 'Only the last row per key will be kept. '),
                }[policy]
              }
              {tr('核查用得分不筛除其他观测', 'The score is used only for checks.')}
            </p>
          )}
          <p>
            {tr(
              '需要回到导入时的数据，可用「恢复原表」',
              'Use Restore original data to return to the imported table.',
            )}
          </p>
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
            {tr('追踪与宽长转换', 'Longitudinal data and reshaping')}
          </h1>
          <span>
            {rows.length} {tr('行', 'rows')}
          </span>
        </div>
        <div className="study-form">
          <div
            className="panel-options"
            role="group"
            aria-label={tr('转换方向', 'Reshape direction')}
          >
            <button type="button" aria-pressed={wide} onClick={() => switchMode(true)}>
              {tr('长表核查与转宽', 'Long to wide')}
            </button>
            <button type="button" aria-pressed={!wide} onClick={() => switchMode(false)}>
              {tr('宽表转长', 'Wide to long')}
            </button>
          </div>
          {!wide && inverse && (
            <label>
              <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />{' '}
              {tr('按上次转换的映射还原', 'Reuse the previous mapping')}
            </label>
          )}
          {(wide || !inverse || !auto) && (
            <Choose title={tr('被试 ID', 'Subject ID')} value={id} set={setID} cols={cols} />
          )}
          {wide ? (
            <>
              <Choose title={tr('时点', 'Time')} value={time} set={setTime} cols={cols} />
              <Choose
                title={tr('组别', 'Group')}
                value={group}
                set={setGroup}
                cols={cols}
                optional
              />
              <Choose
                title={tr('核查用得分', 'Score for checks')}
                value={score}
                set={setScore}
                cols={cols}
                optional
              />
              <StudySelect<Policy>
                title={tr('重复和缺失键', 'Duplicate and missing keys')}
                value={policy}
                set={setPolicy}
                choices={[
                  ['ask', tr('检查后再决定', 'Review first')],
                  ['hold', tr('暂缓全部重复记录', 'Set aside all duplicate rows')],
                  ['first', tr('每个重复键保留首条', 'Keep first per key')],
                  ['last', tr('每个重复键保留末条', 'Keep last per key')],
                ]}
              />
              <p>
                {tr(
                  '缺少被试或时点时，明确选择处理方式后才会暂缓对应记录。首条和末条按当前行序确定',
                  'Choosing a policy sets aside rows with missing IDs or times. First and last follow the current row order.',
                )}
              </p>
            </>
          ) : inverse && auto ? (
            <p>
              {tr(
                '按 {0} 展开 {1} 个时点。用源行号恢复原始观测，包括所有测量值都缺失的行。',
                'Expand {1} time points by {0}. Source row numbers restore original observations, including rows with all measures missing.',
                inverse.id,
                inverse.waves.length,
              )}
            </p>
          ) : (
            <>
              <label>
                {tr('时点列名', 'Time column name')}
                <input value={waveName} onChange={(e) => setName(e.target.value)} />
              </label>
              <label>
                {tr('时点标签 · 按顺序输入', 'Time labels in order')}
                <input
                  value={labels}
                  onChange={(e) => setLabels(e.target.value)}
                  placeholder={tr('0，1', '0, 1')}
                />
              </label>
              {series.map((s, i) => (
                <fieldset key={i}>
                  <label>
                    {tr('测量列名', 'Measure name')} {i + 1}
                    <input value={s.name} onChange={(e) => patch(i, { name: e.target.value })} />
                  </label>
                  {words(labels)
                    .slice(0, 100)
                    .map((t, j) => (
                      <Choose
                        key={j}
                        title={tr('时点 {0} 对应列', 'Column at time {0}', t)}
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
                      {tr('移除此组', 'Remove series')}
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
                {tr('添加测量组', 'Add series')}
              </button>
              <p>
                {tr(
                  '未映射的列会随被试带到各时点。一次可手动设置 100 个时点',
                  'Unmapped columns are copied to each time point. Set up to 100 time points manually.',
                )}
              </p>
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
              {wide ? tr('转为宽表', 'Convert to wide') : tr('转为长表', 'Convert to long')}
            </button>
          </div>
        </div>
      </section>
      <section className="study-content">
        <div className="study-title">
          <h2>
            {wide
              ? tr('被试与时点核查', 'Subject and time checks')
              : tr('长表预览', 'Long table preview')}
          </h2>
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
                ? tr(
                    '仅在下面的样本统计中要求「{0}」非缺失。',
                    'These counts require a valid “{0}” score. ',
                    score,
                  )
                : tr('按被试和时点有效的观测统计。', 'Counts use valid subject IDs and times. ')}
              {policy === 'ask' && info.duplicates.length
                ? tr(
                    '冲突记录暂不计入，转换前需明确处理方式。',
                    'Resolve duplicate keys before reshaping. Conflicting rows are excluded from the preview. ',
                  )
                : ''}
              {tr(
                '各波按时点值排序，流失和新增以第一波为基准',
                'Waves follow time order. Dropouts and new participants are relative to the first wave.',
              )}
            </p>
            <dl className="study-counts">
              <Count name={tr('有效观测', 'Valid rows')} value={info.usable} />
              <Count name={tr('被试', 'Participants')} value={info.people} />
              <Count name={tr('全波完整', 'All waves')} value={info.complete} />
              <Count name={tr('重复键', 'Duplicate keys')} value={info.duplicates.length} />
            </dl>
            <ResultGrid
              head={[
                tr('时点', 'Time'),
                tr('有效被试', 'Valid participants'),
                tr('较首波流失', 'Lost since first wave'),
                tr('较首波新增', 'New since first wave'),
              ]}
              total={info.summary.length}
              row={(i) => {
                const s = info.summary[i]
                return [s.wave, s.n, s.lost, s.added]
              }}
            />
            <h3>{tr('重复与缺失', 'Duplicate and missing keys')}</h3>
            {info.duplicates.length ? (
              <ResultGrid
                head={[
                  tr('被试', 'participants'),
                  tr('时点', 'Time'),
                  tr('源行号', 'Source row'),
                  tr('处理', 'Action'),
                ]}
                total={info.duplicates.length}
                row={(i) => {
                  const d = info.duplicates[i]
                  return [
                    d.person,
                    d.wave,
                    d.indices.join(tr('、', ', ')),
                    {
                      ask: tr('待确认', 'Pending'),
                      hold: tr('全部暂缓', 'Set aside all'),
                      first: tr('保留首条', 'Keep first'),
                      last: tr('保留末条', 'Keep last'),
                    }[policy],
                  ]
                }}
              />
            ) : (
              <p>{tr('没有重复的被试与时点', 'No duplicate subject–time pairs')}</p>
            )}
            <p>
              {info.missing.length
                ? tr(
                    '缺失键源行号　{0}',
                    'Rows with missing keys: {0}',
                    info.missing.join(tr('、', ', ')),
                  )
                : tr('没有缺失的被试或时点', 'All subjects and time points are present')}
            </p>
            {group && (
              <>
                <h3>{tr('组别变化', 'Group changes')}</h3>
                <p>
                  {info.changed.length
                    ? tr(
                        '组别发生变化的被试　{0}',
                        'Subjects who changed groups: {0}',
                        info.changed.join(tr('、', ', ')),
                      )
                    : tr(
                        '未发现被试在纳入时点间改变组别',
                        'Group membership is stable across observed waves',
                      )}
                  {info.missingGroup.length
                    ? tr(
                        '　组别缺失　{0}',
                        ' · Missing group: {0}',
                        info.missingGroup.join(tr('、', ', ')),
                      )
                    : ''}
                </p>
              </>
            )}
            <h3>{tr('转换范围', 'Output')}</h3>
            <p>
              {tr(
                '生成 {0} 行。每个时点保留测量列与源行号，包括得分缺失的记录。',
                'Output rows: {0}. Each time point keeps its measurements and source row number, including rows with missing scores.',
                info.kept.size,
              )}
            </p>
          </>
        )}
        {result.preview && (
          <>
            <p>
              {tr('共 {0} 行，预览前 12 名被试', '{0} rows · First 12 participants', result.count)}
            </p>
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
