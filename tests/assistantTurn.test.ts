import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import type { Message } from '../src/agent/completion'
import { systemPrompt } from '../src/agent/prompt'
import { reportLinks } from '../src/agent/sources'
import { runTurn } from '../src/agent/turn'
import { analysisEntry } from '../src/hooks/useAnalysis'
import {
  invalidateCalculation,
  showAnalysis,
  useAnalysisState,
} from '../src/hooks/useAnalysisState'
import { useData } from '../src/hooks/useData'
import { useExperimentRequest } from '../src/hooks/useExperimentRequest'
import { useNav, STATISTICS_SUB_PAGES_LABELS } from '../src/hooks/useNav'
import { usePlotRequest } from '../src/hooks/usePlotRequest'
import { setLanguage } from '../src/lib/locale'
import { Funcs } from '../src/tools/enum'
import { executeTool, type Confirm } from '../src/tools/executeTool'
import { analysisTools } from '../src/tools/funcs/statistics'
import { funcsTools } from '../src/tools/tools'
import { call, completedResponse, type SentRequest } from './fixtures/responses'

vi.mock('../src/hooks/useStates', () => ({
  useStates: { getState: () => ({ disabled: false, setDisabled: vi.fn() }) },
}))
vi.mock('../src/agent/sandbox/execute', () => ({
  executeIsolated: () => Promise.reject(new Error('机密记录不应离开浏览器')),
}))

function stream(...calls: ReturnType<typeof call>[]) {
  return streamWithUsage(12_000, ...calls)
}
function streamWithUsage(promptTokens: number, ...calls: ReturnType<typeof call>[]) {
  // Only the tool rounds report usage. Token counts must stay local.
  return calls.length ? completedResponse('', calls, promptTokens, 8192) : completedResponse('完毕')
}
const question = '分析一下'

// Even cancelled, denied or failed calls need matching replies before the next request.
function checkReceipts(input: SentRequest['input']) {
  const pending: string[] = []
  for (const item of input) {
    if (item.type === 'function_call') {
      if (!item.call_id) throw new Error('缺少工具调用 ID')
      pending.push(item.call_id)
      expect(item).toEqual({
        type: 'function_call',
        call_id: item.call_id,
        name: expect.any(String),
        arguments: expect.any(String),
      })
    } else if (item.type === 'function_call_output') {
      expect(pending.length).toBeGreaterThan(0)
      expect(item).toEqual({
        type: 'function_call_output',
        call_id: pending.shift(),
        output: expect.any(String),
      })
    } else {
      expect(pending).toHaveLength(0)
      expect(['user', 'assistant']).toContain(item.role)
      expect(item).toEqual({ role: item.role, content: expect.any(String) })
    }
  }
  expect(pending).toHaveLength(0)
}

function runner(confirm: Confirm = () => Promise.resolve(true)) {
  const controller = new AbortController()
  const request = vi.fn<typeof fetch>()
  vi.stubGlobal('fetch', request)
  let localMessages: Message[] = []
  const submit = (signal = controller.signal) =>
    runTurn({
      ai: { endpoint: 'https://example.org/v1', model: 'test', apiKey: 'mock' },
      input: question,
      messages: localMessages,
      signal,
      confirm,
      onMessages: (next) => {
        localMessages = next
      },
      onWaiting: vi.fn(),
      onUsage: vi.fn(),
    })
  function body(i: number) {
    const value = request.mock.calls[i][1]?.body
    if (typeof value !== 'string') throw new Error('缺少请求体')
    return value
  }
  function payload(i: number): SentRequest {
    return JSON.parse(body(i))
  }
  function checkPrefix() {
    const sent: SentRequest['input'][] = []
    for (const [i, [url]] of request.mock.calls.entries()) {
      if (typeof url === 'string' && url.startsWith('/datasets/')) continue
      expect(url).toBe('https://example.org/v1/responses')
      const { input, tools, instructions } = payload(i)
      expect(JSON.stringify(tools)).toBe(JSON.stringify(funcsTools))
      expect(instructions).toBe(systemPrompt)
      expect(input[0].role).toBe('user')
      const previous = sent.at(-1)
      if (previous) {
        expect(input.length).toBeGreaterThan(previous.length)
        expect(JSON.stringify(input.slice(0, previous.length))).toBe(JSON.stringify(previous))
      }
      checkReceipts(input)
      sent.push(input)
    }
    expect(sent.length).toBeGreaterThan(1)
    return sent
  }
  return {
    request,
    submit,
    controller,
    history: () => localMessages,
    body,
    payload,
    checkPrefix,
  }
}

const filter = call(Funcs.APPLY_FILTER, { filter_expression: ':::x::: > 1' })
const description = call(Funcs.DESCRIPTION, { variables: ['x'], statistic: ['count', 'mean'] })
const pendingExperiment = () => useExperimentRequest.getState().request
const rows = [
  { x: 1, y: 8, text: '私有原始记录' },
  { x: 2, y: 2 },
  { x: 3, y: 4 },
  { x: 4, y: 5 },
]

beforeEach(async () => {
  useNav.setState(useNav.getInitialState())
  useData.setState({ temporary: true })
  await useData.getState().setData(rows)
})
afterEach(() => {
  setLanguage('zh')
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('助手与软件集成', () => {
  it('从单样本 t 检验跳到直方图后，返回统计恢复原结果和参数，不自动加入报告', async () => {
    const signal = new AbortController().signal
    const confirm = vi.fn<Confirm>()
    const values = { variable: 'x', expect: 2, alternative: 'greater', alpha: 0.01 }
    const result = await executeTool(call(Funcs.ONE_SAMPLE_T_TEST, values), signal, confirm)
    const { entry } = useAnalysisState.getState()
    expect(entry?.method).toBe('ONE_SAMPLE_T_TEST')
    useNav.setState({ activeMainPage: '绘图', activePlotsViewSubPage: '直方图' })
    expect(useAnalysisState.getState().report).toBe('')
    await expect(executeTool(call(Funcs.GET_USER_STAT_RESULT), signal, confirm)).rejects.toThrow(
      '当前页面没有统计结果',
    )
    useNav.getState().setMainPage('统计')
    expect(useAnalysisState.getState()).toMatchObject({
      report: result.content,
      initialValues: values,
    })
    expect(useAnalysisState.getState().entry).toBe(entry)
    expect(useData.getState().report).toEqual([])

    useNav.getState().setMainPage('变量')
    await useData.getState().setFilterExpression(':::x::: > 1')
    useNav.getState().setMainPage('统计')
    expect(useAnalysisState.getState()).toMatchObject({
      report: '',
      entry: undefined,
      initialValues: {},
    })
  })
  it('工具结果与统计结果互不覆盖，切换统计方法不带入上次结果', () => {
    showAnalysis({ method: '描述统计', values: { variables: ['x'] }, report: '描述结果' })
    useNav.getState().setMainPage('工具')
    useAnalysisState.setState({ report: '检验力结果' })
    useNav.getState().setMainPage('统计')
    expect(useAnalysisState.getState().report).toBe('描述结果')
    useNav.getState().setMainPage('绘图')
    useNav.setState({ activeMainPage: '统计', activeStatisticsViewSubPage: '单样本T检验' })
    expect(useAnalysisState.getState().report).toBe('')
  })
  it('修改计算参数后，助手不能读回或导出旧结果，已经加入报告的快照保持不变', async () => {
    const signal = new AbortController().signal
    const input = { method: 'oneT', n: 25, mean: 2, sd: 4 }
    const result = await executeTool(call(Funcs.SUMMARY, { input }), signal, vi.fn())
    const { calculation } = useAnalysisState.getState()
    if (!calculation) throw new Error('没有计算结果')
    useData.getState().setReport([calculation])
    const download = call(Funcs.EXPORT_RESULT, { target: 'report' })
    await expect(
      executeTool(download, signal, () => {
        invalidateCalculation('汇总数据分析')
        return Promise.resolve(true)
      }),
    ).rejects.toThrow('报告已变更')
    expect(useAnalysisState.getState()).toMatchObject({
      report: '',
      tables: undefined,
      calculation: undefined,
    })
    await expect(executeTool(call(Funcs.GET_USER_STAT_RESULT), signal, vi.fn())).rejects.toThrow(
      '当前页面没有统计结果',
    )
    expect(useData.getState().report).toMatchObject([{ report: result.content }])
    useData.getState().setReport([])
  })
  it('最近使用仅保留当前数据的五种不同方法，重复计算不自动加入报告', async () => {
    const m = STATISTICS_SUB_PAGES_LABELS
    for (const method of [
      m.SHAPIRO,
      m.FREQUENCY,
      m.CFA,
      m.DESCRIPTION,
      m.EFA,
      m.CROSS_TAB,
      m.CFA,
      m.CFA,
    ]) {
      analysisEntry({ method, values: {}, report: 'result' })
    }
    expect(useAnalysisState.getState().recent).toEqual([
      m.CFA,
      m.CROSS_TAB,
      m.EFA,
      m.DESCRIPTION,
      m.FREQUENCY,
    ])
    expect(useData.getState().report).toEqual([])
    await useData.getState().setData(rows)
    expect(useAnalysisState.getState().recent).toEqual([])
  })
  it('只把同一轮成功的完整计算报告连接到存在的表格行，原始数值和内部编号只保留在本地', async () => {
    const { request, submit, body, history } = runner()
    request
      .mockResolvedValueOnce(stream(description, call(Funcs.GET_USER_STAT_RESULT)))
      .mockResolvedValueOnce(stream())
    await submit()
    const messages = history()
    expect(body(1)).toContain('本轮报告 R1')
    expect(body(1)).toContain('本轮报告 R2')
    expect(useData.getState().report).toEqual([])
    const entry = useAnalysisState.getState().entry
    if (!entry) throw new Error('未生成统计结果')
    expect(messages.filter((m) => m.display?.analysis?.entry?.id === entry.id)).toHaveLength(2)
    expect(entry.tables).toHaveLength(1)
    expect(body(1)).not.toContain(entry.id)
    expect(body(1)).not.toContain('"entry"')
    expect(body(1)).not.toContain('"tables"')
    const answer = {
      role: 'assistant',
      id: 'text',
      content: '均值 987【R1.1.1】【R1.1.1】【R2】【R1.1.2】【R1.2.1】【R99】',
    } as const
    const read = (list: Message[]) => reportLinks([...list, answer], list.length)
    const sources = read(messages)
    expect(sources).toMatchObject({ numeric: true, missing: true })
    expect(sources.links).toHaveLength(2)
    expect(sources.links[0]).toMatchObject({ id: 'R1.1.1', table: 1, row: 1, report: entry.report })
    expect(sources.links[1].id).toBe('R2')
    expect(sources.links[0].report).not.toContain('987')
    expect(read([...messages, { role: 'user', id: 'other', content: '下一轮' }]).links).toEqual([])
    expect(read(messages.map((m) => ({ ...m, excerpt: '已省略' }))).links).toEqual([])
    expect(
      read(messages.map((m) => ({ ...m, display: m.display && { ...m.display, detached: true } })))
        .links,
    ).toEqual([])
    expect(read(messages.map((m) => ({ ...m, content: '冒充原报告' }))).links).toEqual([])
  })
  it('剖面归属文件仅保留在当前结果，既不传给模型也不保留在工具历史', async () => {
    const attachment = new Blob(['individual-posterior'])
    const worker = await import('../src/lib/calculates/runProfiles')
    const run = vi.spyOn(worker, 'profileReport').mockResolvedValue({
      report: '剖面概况',
      tables: [],
      chart: { title: '剖面图', x: '指标', y: '均值', series: [] },
      attachment,
    })
    const signal = new AbortController().signal
    const result = await executeTool(
      call(Funcs.LATENT_PROFILE, { variables: ['x', 'y'] }),
      signal,
      vi.fn<Confirm>(),
    )
    expect(run).toHaveBeenCalledWith(
      expect.any(Array),
      expect.objectContaining({ maxClasses: 4, variance: 'equal', starts: 20 }),
      signal,
    )
    expect(result.content).toBe('剖面概况')
    expect(result.display.analysis).not.toHaveProperty('attachment')
    expect(useAnalysisState.getState().attachment).toBe(attachment)
    useNav.setState({ activeMainPage: '变量' })
    expect(useAnalysisState.getState().attachment).toBeUndefined()
    useNav.getState().setMainPage('统计')
    expect(useAnalysisState.getState().attachment).toBe(attachment)
    expect(useAnalysisState.getState().chart?.title).toBe('剖面图')
    useNav.getState().setStatisticsViewSubPage('描述统计')
    expect(useAnalysisState.getState().attachment).toBeUndefined()
    expect(useAnalysisState.getState().chart).toBeUndefined()
  })
  it('待保存的变量只留在当前工作区，模型收到统计报告正文', async () => {
    const derived = [{ name: 'PC1', values: [0.123456789, 1, 2, 3] }]
    const worker = await import('../src/lib/calculates/runMultivariate')
    vi.spyOn(worker, 'pcaReport').mockResolvedValue({
      report: '主成分概况',
      chart: {
        title: '双标图',
        x: 'PC1',
        y: 'PC2',
        series: [{ name: '个案', data: [[0.987654321, 1]] }],
      },
      derived,
    })
    const { request, submit, body, history } = runner()
    request
      .mockResolvedValueOnce(
        stream(call(Funcs.PCA, { variables: ['x', 'y'] }), call(Funcs.GET_USER_STAT_RESULT)),
      )
      .mockResolvedValueOnce(stream())
    await submit()
    expect(body(1)).toContain('主成分概况')
    expect(body(1)).not.toContain('0.123456789')
    expect(body(1)).not.toContain('0.987654321')
    expect(useAnalysisState.getState().derived).toEqual(derived)
    expect(useAnalysisState.getState().entry).not.toHaveProperty('derived')
    for (const message of history())
      if (message.display?.analysis) expect(message.display.analysis).not.toHaveProperty('derived')
    const analysis = history().find((m) => m.display?.analysis)?.display?.analysis
    if (!analysis) throw new Error('缺少主成分报告')
    showAnalysis(analysis)
    expect(useAnalysisState.getState().derived).toEqual(derived)
    useNav.getState().setStatisticsViewSubPage('描述统计')
    showAnalysis(analysis)
    expect(useAnalysisState.getState().derived).toBeUndefined()
  })
  it('分块分析回填区块与本地图表，给模型的工具回执仅含 Markdown', async () => {
    const signal = new AbortController().signal
    const confirm = vi.fn<Confirm>()
    const values = { blocks: [['x']], y: 'y' }
    const result = await executeTool(call(Funcs.BLOCK_REGRESSION, values), signal, confirm)
    expect(result.content).toContain('分块回归')
    expect(result.content).not.toContain('"series"')
    expect(useAnalysisState.getState().initialValues).toEqual(values)
    expect(useAnalysisState.getState().chart?.title).toBe('残差图')
    const saved = await executeTool(call(Funcs.GET_USER_STAT_RESULT), signal, confirm)
    expect(saved.display.analysis?.chart).toEqual(useAnalysisState.getState().chart)
    await executeTool(call(Funcs.SPEARMAN, { variables: ['x', 'y'] }), signal, confirm)
    expect(useAnalysisState.getState().chart).toBeUndefined()
    await expect(
      executeTool(call(Funcs.CROSS_TAB, { row: 'x', column: 'x' }), signal, confirm),
    ).rejects.toThrow('不重复')
  })
  it('每个统计页面均有计算入口，工具定义固定且公开数据集入口排在最后', () => {
    expect([...new Set(analysisTools.map((tool) => tool.method))].toSorted()).toEqual(
      Object.values(STATISTICS_SUB_PAGES_LABELS).toSorted(),
    )
    expect(funcsTools).toHaveLength(111)
    expect(funcsTools.at(-1)).toMatchObject({ name: Funcs.OPEN_PUBLIC_DATASET })
    for (const tool of funcsTools) {
      expect(tool.type).toBe('function')
      const { parameters, strict } = tool
      expect(parameters).toMatchObject({ type: 'object', additionalProperties: false })
      if (strict)
        expect(parameters?.required ?? []).toEqual(Object.keys(parameters?.properties ?? {}))
    }
  })
  it.each(['zh', 'en'] as const)(
    '引导用户自行选取合并和追加文件，保留当前表和空表状态（%s）',
    async (lang) => {
      setLanguage(lang)
      const confirm = vi.fn<Confirm>()
      const signal = new AbortController().signal
      const navigate = (action: string) =>
        executeTool(call(Funcs.NAV_TO_DATA_VIEW, { action }), signal, confirm)
      useNav.getState().setMainPage('统计')
      const before = useData.getState()
      const merge = await navigate('merge')
      expect(merge.display.kind).toBe('manual')
      expect(merge.content).toContain(lang === 'zh' ? '按 ID 合并' : 'Merge by ID')
      expect(useNav.getState().activeMainPage).toBe('数据')
      expect((await navigate('append')).content).toContain(lang === 'zh' ? '追加行' : 'Append rows')
      expect(useData.getState()).toBe(before)
      await before.setData(null)
      expect((await navigate('append')).content).toContain(
        lang === 'zh' ? '多个文件' : 'multiple files',
      )
      expect((await navigate('merge')).content).toContain(lang === 'zh' ? '主表' : 'main table')
      await expect(navigate('overwrite')).rejects.toThrow()
      expect(useData.getState().data).toBeNull()
      expect(confirm).not.toHaveBeenCalled()
    },
  )
  it('仅把试次预览送入变量页，不发送逐行记录，也不对原表继续执行分析', async () => {
    await useData.getState().setData([
      { who: 'private-subject', condition: 'A', rt: 100, response: 1 },
      { who: 'private-subject', condition: 'A', rt: 350, response: 1 },
      { who: 'private-subject', condition: 'B', rt: 450, response: 1 },
      { who: 'private-subject', condition: 'B', rt: 700, response: 0 },
    ])
    const before = useData.getState()
    const settings = {
      subject: 'who',
      conditions: ['condition'],
      rt: 'rt',
      minRT: 150,
      outcome: { column: 'response', correct: '1', error: '0' },
      contrasts: [{ left: ['B'], right: ['A'], metric: 'mean' }],
      layout: 'wide',
    }
    const confirm = vi.fn<Confirm>()
    const { request, submit, history, checkPrefix } = runner(confirm)
    request.mockResolvedValueOnce(stream(call(Funcs.PREVIEW_EXPERIMENT, settings), description))
    await submit()
    expect(request).toHaveBeenCalledOnce()
    expect(confirm).not.toHaveBeenCalled()
    const replies = history().filter((m) => m.role === 'tool')
    expect(replies.map((m) => m.display?.kind)).toEqual(['manual', 'skipped'])
    expect(replies[0].content).toContain('核对预览')
    expect(JSON.stringify(replies)).not.toContain('private-subject')
    expect(useNav.getState().activeVariableViewSubPage).toBe('实验数据处理')
    expect(pendingExperiment()).toMatchObject({
      layout: 'wide',
      preview: { revision: before.revision, counts: { tooFast: 1, valid: 2, error: 1 } },
    })
    expect(pendingExperiment()?.preview.result.wide[0].differences).toEqual([100])
    expect(useData.getState()).toBe(before)
    useNav.getState().setMainPage('数据')
    expect(pendingExperiment()).toBeUndefined()
    request.mockResolvedValueOnce(stream())
    await submit()
    checkPrefix()
    setLanguage('en')
    const repeat = (layout: string) =>
      executeTool(
        call(Funcs.PREVIEW_EXPERIMENT, { ...settings, layout }),
        new AbortController().signal,
        confirm,
      )
    await expect(repeat('long')).rejects.toThrow('wide')
    expect(pendingExperiment()).toBeUndefined()
    expect((await repeat('wide')).content).not.toMatch(/\p{Script=Han}/u)
    await before.setFilterExpression(':::rt::: > 200')
    expect(pendingExperiment()).toBeUndefined()
    const stale = repeat('wide')
    useNav.getState().setMainPage('数据')
    await expect(stale).rejects.toThrow('workspace changed')
    expect(pendingExperiment()).toBeUndefined()
  })
  it('没有正式试次时仍可核查原因，取消或参数无效不会覆盖预览', async () => {
    const before = useData.getState()
    const confirm = vi.fn<Confirm>()
    const preview = (rt: string, signal = new AbortController().signal) =>
      executeTool(
        call(Funcs.PREVIEW_EXPERIMENT, {
          subject: 'x',
          rt,
          layout: 'long',
          practice: { column: 'text', value: '私有原始记录' },
          conditions: ['condition'],
        }),
        signal,
        confirm,
      )
    await before.setData(rows.map((row) => ({ ...row, condition: row.x === 1 ? 'A' : undefined })))
    const original = useData.getState()
    expect((await preview('y')).content).toContain('没有可汇总的试次')
    const active = pendingExperiment()
    expect(active?.preview.counts).toMatchObject({ practice: 1, missingGroup: 3 })
    await expect(preview('x')).rejects.toThrow()
    await expect(preview('y', AbortSignal.abort())).rejects.toThrow()
    expect(pendingExperiment()).toBe(active)
    expect(useData.getState()).toBe(original)
    expect(confirm).not.toHaveBeenCalled()
  })
  it('同一轮等待确认，依次新增、筛选、计算、读回工作区；下一轮获得最新摘要', async () => {
    const waiting = Promise.withResolvers<boolean>()
    const confirm = vi.fn<Confirm>().mockReturnValueOnce(waiting.promise).mockResolvedValue(true)
    const { request, submit, history, body, checkPrefix } = runner(confirm)
    request
      .mockResolvedValueOnce(
        stream(
          call(Funcs.CREATE_NEW_VAR, { variable_name: '双倍', calc_expression: ':::x::: * 2' }),
          filter,
          call(Funcs.DESCRIPTION, { variables: ['双倍'], statistic: ['count', 'mean'] }),
          call(Funcs.GET_USER_STAT_RESULT),
        ),
      )
      .mockResolvedValueOnce(stream())
    const result = submit()
    await vi.waitFor(() => expect(confirm).toHaveBeenCalledOnce())
    expect(useData.getState().dataCols).toHaveLength(3)
    expect(request).toHaveBeenCalledOnce()
    waiting.resolve(true)
    await result
    expect(confirm).toHaveBeenCalledTimes(2)
    const replies = history().filter((m) => m.role === 'tool')
    expect(replies.map((m) => m.display?.kind)).toEqual(['action', 'action', 'report', 'report'])
    expect(replies[2].content).toContain('| 双倍 | 3 | 6.00 |')
    expect(replies[3].content).toBe(replies[2].content)
    expect(useAnalysisState.getState().report).toBe(replies[2].content)
    expect(useAnalysisState.getState().initialValues).toMatchObject({
      type: 'peer',
      variables: ['双倍'],
    })
    expect(body(1)).toContain('\\"usableCount\\":3')
    expect(body(1)).not.toContain('私有原始记录')
    expect(body(1)).not.toContain('"preview":')
    await useData.getState().setFilterExpression(':::x::: < 4')
    expect(useAnalysisState.getState().report).toBe('')
    request.mockResolvedValueOnce(stream())
    await submit()
    const requests = checkPrefix()
    expect(requests[2].at(-1)?.content).toContain('历史结果，数据已变更')
    expect(requests[2].at(-1)?.content).toContain(':::x::: < 4')
  })
  it('同批先出报告再改数据，旧报告完整保留，新状态只追加到本批末尾', async () => {
    const { request, submit, history, checkPrefix } = runner()
    request.mockResolvedValueOnce(stream(description, filter)).mockResolvedValueOnce(stream())
    await submit()
    const report = history().find((m) => m.display?.kind === 'report')?.content
    expect(report).toContain('| x | 4 |')
    expect(useAnalysisState.getState().report).toBe('')
    useNav.getState().setMainPage('变量')
    useNav.getState().setVariableViewSubPage('生成新变量')
    request.mockResolvedValueOnce(stream())
    await submit()
    const [, batch, next] = checkPrefix()
    expect(batch.at(-2)?.output).toContain(report)
    expect(batch.at(-1)?.output).toContain('历史结果，数据已变更')
    expect(batch.at(-1)?.output).toContain(':::x::: > 1')
    expect(next.at(-1)?.content).toContain('生成新变量')
    expect(history().at(-2)?.content).toBe(question)
  })
  it('连续读取三份长报告不因新结果到达而重写前面已发送的正文', async () => {
    const { request, submit, checkPrefix } = runner()
    const reports = ['第一份', '第二份', '第三份'].map((title) => title + '数据'.repeat(10000))
    for (const [i, report] of reports.entries()) {
      showAnalysis({ method: '描述统计', values: {}, report })
      request
        .mockResolvedValueOnce(stream(call(Funcs.GET_USER_STAT_RESULT, {}, 'report-' + i)))
        .mockResolvedValueOnce(stream())
      await submit()
    }
    const sent = checkPrefix().at(-1)
    const results = sent?.filter((m) => m.type === 'function_call_output')
    expect(results).toHaveLength(3)
    for (const [i, report] of reports.entries())
      expect(results?.find((m) => m.call_id === 'report-' + i)?.output).toContain(report)
  })
  it('批量修改再读取变量时，回执与最新数据状态保留在一个可解析的 JSON 对象里', async () => {
    const { request, submit, history, checkPrefix } = runner()
    request
      .mockResolvedValueOnce(stream(filter, call(Funcs.GET_VARIABLE_INFO, { query: 'x' })))
      .mockResolvedValueOnce(stream())
    await submit()
    const sent = checkPrefix()[1].at(-1)
    const result: unknown = JSON.parse(sent?.output ?? '')
    expect(result).toMatchObject({
      variables: [
        { name: 'x', afterFilter: { valid: 3 } },
        { name: 'text', afterFilter: { valid: 0, missing: 3 } },
      ],
      workspace: {
        note: expect.stringContaining('历史结果，数据已变更'),
        usableCount: 3,
        filterExpression: ':::x::: > 1',
      },
    })
    const raw = history().at(-2)?.content
    if (typeof raw !== 'string') throw new Error('本地JSON缺失')
    expect(JSON.parse(raw)).not.toHaveProperty('workspace')
  })
  it('单个提问已占满预算时，修改前即停止，不留下待确认或已生效的筛选', async () => {
    const confirm = vi.fn<Confirm>().mockResolvedValue(true)
    const { request, submit, history } = runner(confirm)
    request.mockResolvedValueOnce(streamWithUsage(400_000, filter))
    await expect(submit()).rejects.toThrow('拆分')
    expect(confirm).not.toHaveBeenCalled()
    expect(request).toHaveBeenCalledOnce()
    expect(history()).toEqual([])
    expect(useData.getState().filterExpression).toBe('')
  })
  it('拒绝后不执行下载及依赖操作，不再自动请求', async () => {
    const { request, submit, history, checkPrefix } = runner(() => Promise.resolve(false))
    request.mockResolvedValueOnce(
      stream(filter, description, call(Funcs.EXPORT_DATA, { file_type: 'csv', file_name: 'test' })),
    )
    await submit()
    expect(
      history()
        .filter((m) => m.role === 'tool')
        .map((m) => m.display?.kind),
    ).toEqual(['declined', 'skipped', 'skipped'])
    expect(request).toHaveBeenCalledOnce()
    expect(useData.getState().filterExpression).toBe('')
    request.mockResolvedValueOnce(stream())
    await submit()
    expect(checkPrefix()[1].filter((m) => m.type === 'function_call_output')).toHaveLength(3)
  })
  it('非法工具参数有回执，允许模型修正，拒绝未知字段和非数值变量', async () => {
    const confirm = vi.fn<Confirm>()
    const { request, submit, history, checkPrefix } = runner(confirm)
    request
      .mockResolvedValueOnce(stream(call(Funcs.DESCRIPTION, { variables: ['text'] }), filter))
      .mockResolvedValueOnce(
        stream(call(Funcs.APPLY_FILTER, { filter_expression: '', unknown: 1 })),
      )
      .mockResolvedValueOnce(stream(description))
      .mockResolvedValueOnce(stream())
    await submit()
    expect(
      history()
        .filter((m) => m.role === 'tool')
        .map((m) => m.display?.kind),
    ).toEqual(['error', 'skipped', 'error', 'report'])
    expect(confirm).not.toHaveBeenCalled()
    expect(useData.getState().filterExpression).toBe('')
    checkPrefix()
  })
  it('不会把自定义导出运行错误中的记录发回模型', async () => {
    const { request, submit, body, checkPrefix } = runner()
    request
      .mockResolvedValueOnce(
        stream(
          call(Funcs.CUSTOM_EXPORT, {
            file_type: 'md',
            file_name: 'test',
            function_code: 'return "a"',
          }),
        ),
      )
      .mockResolvedValueOnce(stream())
    await submit()
    expect(body(1)).toContain('本地自定义导出失败')
    expect(body(1)).not.toContain('机密记录不应离开浏览器')
    checkPrefix()
  })
  it('停止时保留已完成的操作，补齐未执行工具的回执', async () => {
    const { submit, controller, request, history, checkPrefix } = runner(() => {
      controller.abort()
      return Promise.resolve(true)
    })
    request.mockResolvedValueOnce(stream(description, filter, call(Funcs.GET_USER_STAT_RESULT)))
    await expect(submit()).rejects.toMatchObject({ name: 'AbortError' })
    expect(
      history()
        .filter((m) => m.role === 'tool')
        .map((m) => m.display?.kind),
    ).toEqual(['report', 'error', 'skipped'])
    expect(useData.getState().filterExpression).toBe('')
    expect(request).toHaveBeenCalledOnce()
    request.mockResolvedValueOnce(stream())
    await submit(new AbortController().signal)
    expect(checkPrefix()[1].filter((m) => m.type === 'function_call_output')).toHaveLength(3)
  })
  it('下一轮断流不会抹去已确认的修改', async () => {
    const { submit, request, history, checkPrefix } = runner()
    request.mockResolvedValueOnce(stream(filter)).mockRejectedValueOnce(new Error('连接中断'))
    await expect(submit()).rejects.toThrow('连接中断')
    expect(history().at(-1)?.display?.kind).toBe('action')
    expect(useData.getState().dataRows).toHaveLength(3)
    request.mockResolvedValueOnce(stream())
    await submit()
    expect(checkPrefix()[2].filter((m) => m.type === 'function_call_output')).toHaveLength(1)
  })
  it('用户确认前数据已变化，旧操作失效', async () => {
    const { submit, request } = runner(async () => {
      await useData.getState().setFilterExpression(':::x::: === 1')
      return true
    })
    request.mockResolvedValueOnce(stream(filter, description))
    await expect(submit()).rejects.toThrow('数据已变更')
    expect(useData.getState().dataRows).toHaveLength(1)
    expect(request).toHaveBeenCalledOnce()
  })
  it('工具清单始终完整，无数据时执行层拒绝所有需要数据的工具', async () => {
    await useData.getState().setData(null)
    const standalone = new Set<string>([
      Funcs.SUMMARY,
      Funcs.EFFECTS,
      Funcs.POWER,
      Funcs.DISTRIBUTION_PROBABILITY,
      Funcs.SAMPLING_SIMULATION,
      Funcs.HYPOTHESIS,
      Funcs.CONVERT_STATISTIC,
      Funcs.SHOW_DISTRIBUTION,
      Funcs.NAV_TO_DATA_VIEW,
      Funcs.NAV_TO_TOOLS_VIEW,
      Funcs.OPEN_PUBLIC_DATASET,
    ])
    const confirm = vi.fn<Confirm>()
    const signal = new AbortController().signal
    for (const name of Object.values(Funcs)) {
      if (!standalone.has(name))
        await expect(executeTool(call(name), signal, confirm)).rejects.toThrow('请先导入数据')
    }
    expect(confirm).not.toHaveBeenCalled()
    expect(useData.getState().data).toBeNull()
  })
  it('无需原始数据即可计算配对检验和效应量，读回并确认导出当前工具报告', async () => {
    await useData.getState().setData(null)
    const confirm = vi.fn<Confirm>().mockResolvedValue(false)
    const signal = new AbortController().signal
    const run = (name: string, args = {}) => executeTool(call(name, args), signal, confirm)
    const pair = { method: 'pairedT', n: 20, meanDiff: 2 }
    const spread = { sdA: 4, sdB: 3, r: 0.5 }
    const first = await run(Funcs.SUMMARY, { input: { ...pair, spread }, alpha: 0.01 })
    expect(useNav.getState()).toMatchObject({
      activeMainPage: '工具',
      activeToolsViewSubPage: '汇总数据分析',
    })
    expect(first.display.kind).toBe('utility')
    expect(first.content).toContain('99%')
    const result = useAnalysisState.getState()
    expect(result).toMatchObject({
      report: first.content,
      initialValues: { ...pair, ...spread, alpha: 0.01, alternative: 'two.sided', mu: 0 },
    })
    expect(result.tables?.length).toBeGreaterThan(0)
    await expect(
      run(Funcs.SUMMARY, { input: { ...pair, spread: { sdA: 4, sdB: 3 } } }),
    ).rejects.toThrow('差值标准差')
    expect(useAnalysisState.getState()).toBe(result)
    const effect = { kind: 'paired', n: 20, difference: 2, sd: Math.sqrt(13) }
    const second = await run(Funcs.EFFECTS, { input: effect })
    expect(second.content).toContain('95%')
    expect(useAnalysisState.getState()).toMatchObject({
      report: second.content,
      initialValues: { ...effect, alpha: 0.05 },
      tables: [{ id: 'effects' }],
    })
    expect((await run(Funcs.GET_USER_STAT_RESULT)).content).toBe(second.content)
    expect(confirm).not.toHaveBeenCalled()
    const download = await run(Funcs.EXPORT_RESULT, { target: 'report' })
    expect(download.display.kind).toBe('declined')
    expect(confirm.mock.calls[0][0].summary).toContain('效应量计算器')
    expect(confirm.mock.calls[0][0].summary).toContain('Markdown')
    await run(Funcs.EXPORT_RESULT, { target: 'report', format: 'docx' })
    expect(confirm.mock.calls[1][0].summary).toContain('Word')
    await expect(run(Funcs.EXPORT_RESULT, { target: 'report', format: 'svg' })).rejects.toThrow(
      'Markdown',
    )
    await expect(run(Funcs.EXPORT_RESULT, { target: 'plot', format: 'docx' })).rejects.toThrow(
      'PNG',
    )
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(useData.getState().data).toBeNull()
  })
  it('有无数据的首轮请求共用前缀，同一工作区连续提问不重复附加摘要', async () => {
    await useData.getState().setData([{ 私有列标识: '不应发送的原始值' }])
    const first = runner()
    first.request.mockResolvedValueOnce(stream()).mockResolvedValueOnce(stream())
    await first.submit()
    await first.submit()
    const [, followup] = first.checkPrefix()
    expect(followup.filter((m) => m.content?.includes('私有列标识'))).toHaveLength(1)
    await useData.getState().setData(null)
    const cleared = runner()
    cleared.request.mockResolvedValueOnce(stream())
    await cleared.submit()
    const before = first.payload(0)
    const after = cleared.payload(0)
    expect(before.input.at(-1)?.content).toContain('私有列标识')
    expect(first.body(0)).not.toContain('不应发送的原始值')
    expect(cleared.body(0)).not.toContain('私有列标识')
    expect(after.input).toHaveLength(1)
    expect(after.instructions).toBe(before.instructions)
    expect(JSON.stringify(after.tools)).toBe(JSON.stringify(before.tools))
  })
  it('没有数据时可导航到数据和工具页、演示和换算，但不能进入绘图页', async () => {
    await useData.getState().setData(null)
    const { request, submit, history, checkPrefix } = runner()
    request
      .mockResolvedValueOnce(
        stream(
          call(Funcs.NAV_TO_DATA_VIEW),
          call(Funcs.NAV_TO_TOOLS_VIEW, { page: '正态分布动态演示' }),
          call(Funcs.SHOW_DISTRIBUTION, { distribution: 'normal', running: false }),
          call(Funcs.CONVERT_STATISTIC, { distribution: 't2', from: 'p', value: 0.05, df1: 30 }),
          call(Funcs.NAV_TO_PLOTS_VIEW, { page: '基础饼图' }),
        ),
      )
      .mockResolvedValueOnce(stream())
    await submit()
    expect(useNav.getState().activeMainPage).toBe('工具')
    expect(
      history()
        .filter((m) => m.role === 'tool')
        .map((m) => m.display?.kind),
    ).toEqual(['workspace', 'workspace', 'utility', 'utility', 'error'])
    checkPrefix()
  })
  it('同页重算更新表单；一旦切换方法，旧结果不能读回', async () => {
    const signal = new AbortController().signal
    const confirm = vi.fn<Confirm>()
    const first = await executeTool(description, signal, confirm)
    const analysis = first.display.analysis
    if (!analysis) throw new Error('缺少报告')
    const version = useAnalysisState.getState().version
    await executeTool(call(Funcs.DESCRIPTION, { variables: ['y'] }), signal, confirm)
    expect(useAnalysisState.getState().version).toBeGreaterThan(version)
    expect(useAnalysisState.getState().initialValues).toMatchObject({ variables: ['y'] })
    showAnalysis(analysis)
    expect(useAnalysisState.getState().report).toBe(first.content)
    useNav.getState().setStatisticsViewSubPage('一元线性回归')
    await expect(executeTool(call(Funcs.GET_USER_STAT_RESULT), signal, confirm)).rejects.toThrow(
      '没有统计结果',
    )
  })
  it('助手只能在确认后打开目录中的公开数据集', async () => {
    const confirm = vi.fn<Confirm>().mockResolvedValue(true)
    const { submit, request } = runner(confirm)
    await useData.getState().setData(null)
    const signal = new AbortController().signal
    for (const dataset of ['demo', 'mixed', 'profiles', 'questionnaire', 'other']) {
      await expect(
        executeTool(call(Funcs.OPEN_PUBLIC_DATASET, { dataset }), signal, confirm),
      ).rejects.toThrow()
    }
    expect(confirm).not.toHaveBeenCalled()
    expect(request).not.toHaveBeenCalled()
    request
      .mockResolvedValueOnce(stream(call(Funcs.OPEN_PUBLIC_DATASET, { dataset: 'sleepstudy' })))
      .mockResolvedValueOnce(
        new Response('rownames,Reaction,Days,Subject\n1,249.56,0,308\n2,258.7047,1,308'),
      )
      .mockResolvedValueOnce(stream())
    await submit()
    expect(request.mock.calls[1][0]).toBe('/datasets/sleepstudy.csv')
    expect(confirm).toHaveBeenCalledOnce()
    expect(useData.getState().dataRows).toEqual([
      { Reaction: 249.56, Days: 0, Subject: 308 },
      { Reaction: 258.7047, Days: 1, Subject: 308 },
    ])
    await useData.getState().setData(rows)
  })
  it('确认加载默认公开数据集后在同一对话中继续分析，工具与系统前缀不变，不能覆盖已有数据', async () => {
    const current = useData.getState().dataset
    const confirm = vi.fn<Confirm>().mockResolvedValue(true)
    const { submit, request, checkPrefix } = runner(confirm)
    const openDataset = call(Funcs.OPEN_PUBLIC_DATASET)
    await expect(executeTool(openDataset, new AbortController().signal, confirm)).rejects.toThrow(
      '已有数据',
    )
    expect(confirm).not.toHaveBeenCalled()
    await useData.getState().setData(null)
    request
      .mockResolvedValueOnce(stream(openDataset))
      .mockResolvedValueOnce(new Response('x,数据集独有列\n1,私有值甲\n3,私有值乙'))
      .mockResolvedValueOnce(stream(description))
      .mockResolvedValueOnce(stream())
    await submit()
    expect(confirm).toHaveBeenCalledOnce()
    expect(request.mock.calls[1][0]).toBe('/datasets/bfi.csv')
    const [initial, imported, analyzed] = checkPrefix()
    expect(JSON.stringify(initial)).not.toContain('数据集独有列')
    expect(imported.at(-1)?.output).toContain('数据集独有列')
    expect(JSON.stringify(analyzed)).not.toContain('私有值')
    expect(analyzed.at(-1)?.output).toContain('| x | 2 |')
    expect(useData.getState().dataset).toBe(current + 1)
    expect(useAnalysisState.getState().report).toContain('| x | 2 |')
    await useData.getState().setData(rows)
    expect(useData.getState().dataset).toBe(current + 2)
    expect(useAnalysisState.getState().report).toBe('')
  })
  it('模型返回工具调用前用户已切换工作区时，不覆盖新页面', async () => {
    const { request, submit } = runner()
    request.mockImplementationOnce(() => {
      useNav.getState().setMainPage('变量')
      return Promise.resolve(stream(description))
    })
    await expect(submit()).rejects.toThrow('工作区已变更')
    expect(useNav.getState().activeMainPage).toBe('变量')
    expect(useAnalysisState.getState().report).toBe('')
  })
  it('迟到的报告只写入对话，不覆盖更新的手动报告或导出错误的文件', async () => {
    const tool = analysisTools.find((item) => item.name === Funcs.DESCRIPTION)
    if (!tool) throw new Error('缺少描述统计')
    const old = Promise.withResolvers<Awaited<ReturnType<typeof tool.execute>>>()
    const deferred = vi.spyOn(tool, 'execute').mockReturnValueOnce(old.promise)
    const confirm = vi.fn<Confirm>()
    const { request, submit, history } = runner(confirm)
    request.mockResolvedValueOnce(
      stream(description, call(Funcs.EXPORT_RESULT, { target: 'report' })),
    )
    const result = submit()
    await vi.waitFor(() => expect(deferred).toHaveBeenCalledOnce())
    showAnalysis({ method: '描述统计', values: { variables: ['y'] }, report: '手动报告' })
    old.resolve({
      method: '描述统计',
      values: { type: 'peer', variables: ['x'], statistic: ['count'] },
      report: '较早的报告',
    })
    await result
    expect(useAnalysisState.getState().report).toBe('手动报告')
    expect(history().at(-2)).toMatchObject({ content: '较早的报告', display: { detached: true } })
    expect(history().at(-1)?.display?.kind).toBe('skipped')
    expect(confirm).not.toHaveBeenCalled()
    expect(request).toHaveBeenCalledOnce()
    const manual = await executeTool(
      call(Funcs.GET_USER_STAT_RESULT),
      new AbortController().signal,
      confirm,
    )
    expect(manual.display.analysis?.values).toEqual({ variables: ['y'] })
  })
  it('待确认的报告下载不能改用后来的另一个报告', async () => {
    const { submit, request, history } = runner(() => {
      showAnalysis({ method: '描述统计', values: {}, report: '新报告' })
      return Promise.resolve(true)
    })
    request.mockResolvedValueOnce(
      stream(description, call(Funcs.EXPORT_RESULT, { target: 'report' })),
    )
    await submit()
    expect(history().at(-1)?.content).toContain('报告已变更')
    expect(request).toHaveBeenCalledOnce()
    expect(useAnalysisState.getState().report).toBe('新报告')
  })
  it('读取当前图表仅暴露已知选项，不包含手写标签、过滤规则或未知字段', async () => {
    useNav.setState({ activeMainPage: '绘图', activePlotsViewSubPage: '基础散点图' })
    usePlotRequest.setState({
      current: {
        page: '基础散点图',
        plotId: 'mock',
        values: {
          xVar: 'x',
          yVar: 'y',
          regression: 'linear',
          xLabel: '个人标签',
          filter: ['个人规则'],
          rawRows: rows,
        },
      },
    })
    const cmd = call(Funcs.GET_CURRENT_PLOT)
    const signal = new AbortController().signal
    const result = await executeTool(cmd, signal, vi.fn())
    expect(JSON.parse(result.content)).toEqual({
      page: '基础散点图',
      xVar: 'x',
      yVar: 'y',
      regression: 'linear',
    })
    await useData.getState().setFilterExpression(':::x::: > 1')
    await expect(executeTool(cmd, signal, vi.fn())).rejects.toThrow('没有已生成的图表')
  })
  it('宽表按页提供摘要，按列名查询可以访问末列并进行计算', async () => {
    const wide = Object.fromEntries(Array.from({ length: 1000 }, (_, i) => ['题号' + i, i]))
    await useData.getState().setData([{ ...wide, endScore: 20, comment: '不传输的记录' }])
    const { request, submit, body, history, checkPrefix } = runner()
    request
      .mockResolvedValueOnce(stream(call(Funcs.GET_VARIABLE_INFO, { query: 'score' })))
      .mockResolvedValueOnce(stream(call(Funcs.DESCRIPTION, { variables: ['endScore'] })))
      .mockResolvedValueOnce(stream())
    await submit()
    expect(body(0)).not.toContain('endScore')
    expect(body(0)).toContain('\\"nextOffset\\":40')
    expect(body(1)).toContain('endScore')
    expect(body(1)).not.toContain('不传输的记录')
    expect(history().at(-2)?.content).toContain('| endScore |')
    checkPrefix()
  })
  it('变量查询区分原表与当前筛选，清除与更换筛选时不保留旧水平数', async () => {
    await useData
      .getState()
      .setData([{ g: '甲', x: 1 }, { g: '乙', x: 2 }, { g: '丙', x: 3 }, { x: 4 }])
    const signal = new AbortController().signal
    const info = async () => {
      const result = await executeTool(
        call(Funcs.GET_VARIABLE_INFO, { query: 'g' }),
        signal,
        vi.fn(),
      )
      const page: { variables: unknown[] } = JSON.parse(result.content)
      return page.variables[0]
    }
    await useData.getState().setFilterExpression(':::x::: >= 2')
    expect(await info()).toMatchObject({
      unique: 3,
      valid: 3,
      afterFilter: { unique: 2, valid: 2, missing: 1 },
    })
    await useData.getState().setFilterExpression(':::x::: === 1')
    expect(await info()).toMatchObject({
      unique: 3,
      afterFilter: { unique: 1, valid: 1, missing: 0 },
    })
    await useData.getState().setFilterExpression('')
    expect(await info()).not.toHaveProperty('afterFilter')
  })
  it('接着修改手动画出的图时，未改动的标签保持在本机，可原样重绘但不上传', async () => {
    const page = '基础散点图'
    const plot = { page, xVar: 'x', yVar: 'y' }
    useNav.setState({ activeMainPage: '绘图', activePlotsViewSubPage: page })
    usePlotRequest.setState({
      current: {
        page,
        plotId: 'mock',
        values: {
          xVar: 'x',
          yVar: 'y',
          xLabel: '仅在本机可见的标签_72168',
          regression: 'none',
          dotSize: 13,
          formula: false,
        },
      },
    })
    const { submit, request, history, body, checkPrefix } = runner()
    request
      .mockResolvedValueOnce(
        stream(
          call(Funcs.GET_CURRENT_PLOT),
          call(Funcs.CREATE_PLOT, {
            reuse_current: true,
            plot: { ...plot, regression: 'linear', formula: true },
          }),
        ),
      )
      .mockResolvedValueOnce(stream())
    const result = submit()
    await vi.waitFor(() => expect(usePlotRequest.getState().pending).toBeDefined())
    const pending = usePlotRequest.getState().pending
    expect(pending?.values).toMatchObject({
      xLabel: '仅在本机可见的标签_72168',
      dotSize: 13,
      regression: 'linear',
      formula: true,
    })
    pending?.complete()
    await result
    expect(history().at(-2)?.display?.plot?.values).toEqual(pending?.values)
    expect(body(1)).not.toContain('仅在本机可见的标签_72168')
    checkPrefix()
  })
})
