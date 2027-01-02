import type OpenAI from 'openai'

import { analysisEntry } from '../hooks/useAnalysis'
import {
  showAnalysis,
  showCalculation,
  useAnalysisState,
  type Analysis,
} from '../hooks/useAnalysisState'
import { useData } from '../hooks/useData'
import { requestExperiment } from '../hooks/useExperimentRequest'
import { TOOLS_VIEW_SUB_PAGES_LABELS, useNav } from '../hooks/useNav'
import { useStates } from '../hooks/useStates'
import { tx } from '../lib/locale'
import { menuName } from '../lib/menu'
import { normalizePlotPage } from '../lib/plots/options'
import { yieldToPaint } from '../lib/utils'
import { prepareAction } from './dataActions'
import { Funcs } from './enum'
import { executeUtility } from './executeUtility'
import { get_user_stat_result } from './funcs/data/get_user_stat_result'
import { getCurrentPlot } from './funcs/data/workspace'
import { combineInstructions, nav_to_data_view } from './funcs/nav/nav_to_data_view'
import { nav_to_plots_view, nav_to_plots_view_desc } from './funcs/nav/nav_to_plots_view'
import {
  nav_to_statistics_view,
  nav_to_statistics_view_desc,
} from './funcs/nav/nav_to_statistics_view'
import { nav_to_tools_view, nav_to_tools_view_desc } from './funcs/nav/nav_to_tools_view'
import { nav_to_variable_view, nav_to_variable_view_desc } from './funcs/nav/nav_to_variable_view'
import { analysisTools } from './funcs/statistics'
import { experimentTool } from './funcs/variable/experiment'
import { variableInfo, variablePage } from './funcs/variable/info'
import { currentPlot } from './plots/current'
import { executePlot } from './plots/execute'
import { toolLabel } from './tools'
import { effectsTool, powerTool, summaryTool } from './utilities'
import { prepareRandomAction } from './variableActions'
import { captureWorkspace } from './workspace'

export interface Preview {
  label: string
  summary: string
  expression?: string
  code?: string
}
export type Confirm = (preview: Preview, signal: AbortSignal) => Promise<boolean>
export interface ToolDisplay {
  label: string
  kind: 'report' | 'utility' | 'workspace' | 'manual' | 'action' | 'declined' | 'error' | 'skipped'
  preview?: Preview
  analysis?: Analysis
  reportNumber?: number
  plot?: Awaited<ReturnType<typeof executePlot>>
  revision?: number
  page?: string
  summary?: string
  format?: 'json'
  detached?: boolean
}
export interface ToolResult {
  content: string
  display: ToolDisplay
}

export function checkRevision(revision: number) {
  if (useData.getState().revision !== revision)
    throw new Error(
      tx('数据已变更，请基于最新数据重新提问', 'The data changed. Ask again with the latest data.'),
    )
}

/**
 * Confirm each data change or export within the current request.
 * 每次修改或导出数据前，都须在当前请求中获得确认。
 */
export async function executeTool(
  call: OpenAI.Responses.ResponseFunctionToolCall,
  signal: AbortSignal,
  confirm: Confirm,
): Promise<ToolResult> {
  signal.throwIfAborted()
  const fn = call.name
  const label = toolLabel(fn)
  if (!label) throw new Error(tx('未知工具 {0}', 'Unknown tool {0}', fn))
  const raw: unknown = JSON.parse(call.arguments || '{}')
  const {
    data,
    dataCols: cols,
    dataRows: rows,
    revision,
    isLargeData,
    filterExpression,
  } = useData.getState()
  const workspace = (
    content: string,
    kind: 'workspace' | 'utility' | 'manual' = 'workspace',
  ): ToolResult => ({
    content,
    display: { label, kind, page: useNav.getState().currentPageInfo() },
  })
  switch (fn) {
    case Funcs.NAV_TO_DATA_VIEW: {
      const { action } = nav_to_data_view.schema.parse(raw)
      useNav.getState().setMainPage('数据')
      if (action) return workspace(combineInstructions(action, Boolean(data)), 'manual')
      return workspace(
        data
          ? tx('已打开数据页', 'Opened Data')
          : tx(
              '已打开数据页，可由用户选择文件或打开公开数据集。',
              'Opened Data. Choose a file or a public dataset.',
            ),
      )
    }
    case Funcs.NAV_TO_TOOLS_VIEW: {
      const { page } = nav_to_tools_view.schema.parse(raw)
      useNav.setState({ activeMainPage: '工具', activeToolsViewSubPage: page })
      return workspace(
        tx(
          '已打开{0}。{1}',
          'Opened {0}. {1}',
          menuName(page),
          nav_to_tools_view_desc.get(page)?.() ?? '',
        ),
      )
    }
    case Funcs.POWER:
    case Funcs.SUMMARY:
    case Funcs.EFFECTS: {
      const before = captureWorkspace()
      const { page, values, output } = await calculate(fn, raw, signal)
      signal.throwIfAborted()
      if (before.changed())
        return { content: output.report, display: { label, kind: 'utility', detached: true } }
      showCalculation(page, values, output)
      return workspace(output.report, 'utility')
    }
    case Funcs.DISTRIBUTION_PROBABILITY:
    case Funcs.SAMPLING_SIMULATION:
    case Funcs.HYPOTHESIS:
    case Funcs.CONVERT_STATISTIC:
    case Funcs.SHOW_DISTRIBUTION:
      return workspace(executeUtility(fn, raw), 'utility')
  }
  const readingTool =
    (fn === Funcs.GET_USER_STAT_RESULT || fn === Funcs.EXPORT_RESULT) &&
    useNav.getState().activeMainPage === '工具'
  const toolReport = readingTool && useAnalysisState.getState().report
  if (readingTool && !data && !toolReport)
    throw new Error(tx('当前页面没有统计结果', 'No report on this page.'))
  if (!data && fn !== Funcs.OPEN_PUBLIC_DATASET && !toolReport)
    throw new Error(
      tx('请先导入数据或打开公开数据集', 'Import a file or open a public dataset first.'),
    )
  switch (fn) {
    case Funcs.GET_VARIABLE_INFO: {
      const result = variablePage(
        cols,
        variableInfo.schema.parse(raw),
        filterExpression ? rows : undefined,
      )
      return {
        content: JSON.stringify(result),
        display: {
          label,
          kind: 'workspace',
          format: 'json',
          revision,
          summary: tx(
            '共匹配 {0} 个变量，已读取 {1} 个变量的摘要。',
            'Read summaries for {1} of {0} matching variables.',
            result.variableCount,
            result.variables.length,
          ),
        },
      }
    }
    case Funcs.GET_USER_STAT_RESULT: {
      get_user_stat_result.schema.parse(raw)
      if (toolReport) return workspace(toolReport, 'utility')
      const { report, chart, tables, initialValues, entry } = useAnalysisState.getState()
      const nav = useNav.getState()
      if (!report || nav.activeMainPage !== '统计')
        throw new Error(tx('当前页面没有统计结果', 'No report on this page.'))
      const analysis = {
        method: nav.activeStatisticsViewSubPage,
        values: initialValues,
        report,
        entry,
        tables,
        chart,
      }
      return { content: report, display: { label, kind: 'report', revision, analysis } }
    }
    case Funcs.PREVIEW_EXPERIMENT: {
      const { layout, ...settings } = experimentTool.schema.parse(raw)
      return workspace(await requestExperiment(settings, layout, signal), 'manual')
    }
    case Funcs.NAV_TO_VARIABLE_VIEW: {
      const { page } = nav_to_variable_view.schema.parse(raw)
      useNav.setState({ activeMainPage: '变量', activeVariableViewSubPage: page })
      return workspace(
        tx(
          '已打开{0}。{1}',
          'Opened {0}. {1}',
          menuName(page),
          nav_to_variable_view_desc.get(page)?.() ?? '',
        ),
      )
    }
    case Funcs.NAV_TO_STATISTICS_VIEW: {
      const { page } = nav_to_statistics_view.schema.parse(raw)
      useNav.setState({ activeMainPage: '统计', activeStatisticsViewSubPage: page })
      return workspace(
        tx(
          '已打开{0}。{1}',
          'Opened {0}. {1}',
          menuName(page),
          nav_to_statistics_view_desc.get(page)?.() ?? '',
        ),
      )
    }
    case Funcs.NAV_TO_PLOTS_VIEW: {
      const { page } = nav_to_plots_view.schema.parse(normalizePlotPage(raw))
      useNav.setState({ activeMainPage: '绘图', activePlotsViewSubPage: page })
      return workspace(
        tx(
          '已打开{0}。{1}',
          'Opened {0}. {1}',
          menuName(page),
          nav_to_plots_view_desc.get(page)?.() ?? '',
        ),
      )
    }
    case Funcs.CREATE_PLOT: {
      const plot = await executePlot(raw, cols, rows, signal)
      const content = tx(
        '已生成「{0}」。进入绘图页可编辑或下载。',
        'Created “{0}”. Open Plots to edit or download it.',
        menuName(plot.page),
      )
      return { content, display: { label, kind: 'workspace', plot, revision } }
    }
    case Funcs.GET_CURRENT_PLOT: {
      getCurrentPlot.schema.parse(raw)
      const { settings } = currentPlot()
      return {
        content: JSON.stringify(settings),
        display: {
          label,
          kind: 'workspace',
          format: 'json',
          revision,
          summary: tx(
            '已读取「{0}」的变量和绘图选项。',
            'Read the variables and options for “{0}”.',
            menuName(settings.page),
          ),
        },
      }
    }
  }
  const tool = analysisTools.find((item) => item.name === fn)
  if (tool) {
    if (!rows.length) throw new Error(tx('筛选后没有可用数据', 'No rows left after filtering.'))
    const before = captureWorkspace()
    const { attachment, derived, ...result } = await tool.execute(raw, {
      rows,
      cols,
      signal,
    })
    checkRevision(revision)
    const detached = before.changed()
    signal.throwIfAborted()
    const analysis = { ...result, entry: analysisEntry(result) }
    if (!detached) showAnalysis({ ...analysis, attachment, derived })
    return {
      content: analysis.report,
      display: { label, kind: 'report', analysis, revision, detached },
    }
  }

  const { run, ...details } =
    fn === Funcs.RANDOMIZE_ROWS
      ? await prepareRandomAction(raw, signal)
      : prepareAction(fn, raw, signal)
  signal.throwIfAborted()
  checkRevision(revision)
  const preview = { label, ...details }
  const agreed = await confirm(preview, signal)
  signal.throwIfAborted()
  if (!agreed)
    return {
      content: tx('用户已拒绝，未执行。', 'Declined.'),
      display: { label, kind: 'declined', preview },
    }
  checkRevision(revision)
  const { disabled, setDisabled } = useStates.getState()
  if (disabled)
    throw new Error(
      tx(
        '正在处理其他数据操作，请稍后重试',
        'Another operation is in progress. Try again shortly.',
      ),
    )
  setDisabled(true)
  try {
    if (isLargeData) await yieldToPaint(signal)
    signal.throwIfAborted()
    checkRevision(revision)
    await run()
    const after = useData.getState()
    const content =
      after.revision === revision
        ? tx('已开始下载。', 'Download started.')
        : tx(
            '已完成。当前可用 {0} 行，共 {1} 列。',
            'Done. {0} rows and {1} columns available.',
            after.dataRows.length,
            after.dataCols.length,
          )
    return { content, display: { label, kind: 'action', preview, revision: after.revision } }
  } finally {
    setDisabled(false)
  }
}

async function calculate(
  fn: typeof Funcs.POWER | typeof Funcs.SUMMARY | typeof Funcs.EFFECTS,
  raw: unknown,
  signal: AbortSignal,
) {
  if (fn === Funcs.SUMMARY) {
    const { input, alpha } = summaryTool.schema.parse(raw)
    const values = { ...input, alpha }
    const { summaryReport } = await import('../lib/calculates/summary')
    return {
      page: TOOLS_VIEW_SUB_PAGES_LABELS.SUMMARY,
      values,
      output: summaryReport([], values, signal),
    }
  }
  if (fn === Funcs.EFFECTS) {
    const { input, alpha } = effectsTool.schema.parse(raw)
    const values = { ...input, alpha }
    const { effectsReport } = await import('../lib/calculates/effects')
    return {
      page: TOOLS_VIEW_SUB_PAGES_LABELS.EFFECTS,
      values,
      output: effectsReport([], values, signal),
    }
  }
  const values = powerTool.schema.parse(raw)
  const { powerReport } = await import('../lib/calculates/power')
  const report = await powerReport([], values, signal)
  return { page: TOOLS_VIEW_SUB_PAGES_LABELS.POWER, values, output: { report } }
}
