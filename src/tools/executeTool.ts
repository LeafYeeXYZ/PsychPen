import type OpenAI from 'openai'

import { remember } from '../hooks/records'
import { showAnalysis, useAnalysisState, type Analysis } from '../hooks/useAnalysis'
import { useData } from '../hooks/useData'
import { TOOLS_VIEW_SUB_PAGES_LABELS, useNav } from '../hooks/useNav'
import { useStates } from '../hooks/useStates'
import { yieldToPaint } from '../lib/utils'
import { prepareAction } from './dataActions'
import { Funcs } from './enum'
import { executeUtility } from './executeUtility'
import { get_user_stat_result } from './funcs/data/get_user_stat_result'
import { getCurrentPlot } from './funcs/data/workspace'
import { nav_to_data_view } from './funcs/nav/nav_to_data_view'
import { nav_to_plots_view, nav_to_plots_view_desc } from './funcs/nav/nav_to_plots_view'
import {
  nav_to_statistics_view,
  nav_to_statistics_view_desc,
} from './funcs/nav/nav_to_statistics_view'
import { nav_to_tools_view, nav_to_tools_view_desc } from './funcs/nav/nav_to_tools_view'
import { nav_to_variable_view, nav_to_variable_view_desc } from './funcs/nav/nav_to_variable_view'
import { analysisTools } from './funcs/statistics'
import { variableInfo, variablePage } from './funcs/variable/info'
import { currentPlot } from './plots/current'
import { executePlot } from './plots/execute'
import { funcsLabel } from './tools'
import { powerTool } from './utilities'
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
  kind: 'report' | 'utility' | 'workspace' | 'action' | 'declined' | 'error' | 'skipped'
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
    throw new Error('数据已变更，请基于最新数据重新提问')
}

/** 只在当前请求内等待确认，历史消息没有可重复执行的操作。 */
export async function executeTool(
  call: OpenAI.Chat.ChatCompletionMessageFunctionToolCall,
  signal: AbortSignal,
  confirm: Confirm,
): Promise<ToolResult> {
  signal.throwIfAborted()
  const fn = call.function.name
  const label = funcsLabel.get(fn)
  if (!label) throw new Error('未知工具 ' + fn)
  const raw: unknown = JSON.parse(call.function.arguments || '{}')
  const {
    data,
    dataCols: cols,
    dataRows: rows,
    revision,
    isLargeData,
    filterExpression,
  } = useData.getState()
  const workspace = (content: string, kind: 'workspace' | 'utility' = 'workspace'): ToolResult => ({
    content,
    display: { label, kind, page: useNav.getState().currentPageInfo() },
  })
  switch (fn) {
    case Funcs.NAV_TO_DATA_VIEW:
      nav_to_data_view.schema.parse(raw)
      useNav.getState().setMainPage('数据')
      return workspace(data ? '已打开数据页' : '已打开数据页，可由用户选择文件或打开示例数据。')
    case Funcs.NAV_TO_TOOLS_VIEW: {
      const { page } = nav_to_tools_view.schema.parse(raw)
      useNav.setState({ activeMainPage: '工具', activeToolsViewSubPage: page })
      return workspace('已打开' + page + '。' + nav_to_tools_view_desc.get(page))
    }
    case Funcs.POWER: {
      const values = powerTool.schema.parse(raw)
      const report = await (await import('../lib/calculates/power')).powerReport([], values, signal)
      signal.throwIfAborted()
      useNav.setState({
        activeMainPage: '工具',
        activeToolsViewSubPage: TOOLS_VIEW_SUB_PAGES_LABELS.POWER,
      })
      useAnalysisState.setState((s) => ({
        report,
        initialValues: values,
        notice: undefined,
        chart: undefined,
        attachment: undefined,
        tables: undefined,
        recordId: undefined,
        version: s.version + 1,
      }))
      return workspace(report, 'utility')
    }
    case Funcs.CONVERT_STATISTIC:
    case Funcs.SHOW_DISTRIBUTION:
      return workspace(executeUtility(fn, raw), 'utility')
  }
  if (!data && fn !== Funcs.OPEN_EXAMPLE) throw new Error('请先导入数据或打开示例数据')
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
          summary: `共匹配 ${result.variableCount} 个变量，已读取 ${result.variables.length} 个变量的摘要。`,
        },
      }
    }
    case Funcs.GET_USER_STAT_RESULT: {
      get_user_stat_result.schema.parse(raw)
      const { report, chart, initialValues, recordId } = useAnalysisState.getState()
      const nav = useNav.getState()
      if (!report || nav.activeMainPage !== '统计') throw new Error('当前页面没有统计结果')
      const analysis = {
        method: nav.activeStatisticsViewSubPage,
        values: initialValues,
        report,
        recordId,
        chart,
      }
      return { content: report, display: { label, kind: 'report', revision, analysis } }
    }
    case Funcs.NAV_TO_VARIABLE_VIEW: {
      const { page } = nav_to_variable_view.schema.parse(raw)
      useNav.setState({ activeMainPage: '变量', activeVariableViewSubPage: page })
      return workspace('已打开' + page + '。' + nav_to_variable_view_desc.get(page))
    }
    case Funcs.NAV_TO_STATISTICS_VIEW: {
      const { page } = nav_to_statistics_view.schema.parse(raw)
      useNav.setState({ activeMainPage: '统计', activeStatisticsViewSubPage: page })
      return workspace('已打开' + page + '。' + nav_to_statistics_view_desc.get(page))
    }
    case Funcs.NAV_TO_PLOTS_VIEW: {
      const { page } = nav_to_plots_view.schema.parse(raw)
      useNav.setState({ activeMainPage: '绘图', activePlotsViewSubPage: page })
      return workspace('已打开' + page + '。' + nav_to_plots_view_desc.get(page))
    }
    case Funcs.CREATE_PLOT: {
      const plot = await executePlot(raw, cols, rows, signal)
      const content = `已在绘图工作区生成「${plot.page}」。收起助手即可查看、调整参数或保存图片。`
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
          summary: `已读取「${settings.page}」的变量和绘图选项。`,
        },
      }
    }
  }
  const tool = analysisTools.find((item) => item.name === fn)
  if (tool) {
    if (!rows.length) throw new Error('筛选后没有可用数据')
    const before = captureWorkspace()
    const { attachment, tables, ...analysis } = await tool.execute(raw, {
      rows,
      cols,
      signal,
    })
    checkRevision(revision)
    const detached = before.changed()
    const recordId = remember({ ...analysis, tables }, 'assistant', signal)
    if (!detached) showAnalysis({ ...analysis, attachment, tables, recordId })
    return {
      content: analysis.report,
      display: { label, kind: 'report', analysis: { ...analysis, recordId }, revision, detached },
    }
  }

  const { run, ...details } = prepareAction(fn, raw, signal)
  const preview = { label, ...details }
  const agreed = await confirm(preview, signal)
  signal.throwIfAborted()
  if (!agreed)
    return { content: '用户已拒绝，未执行。', display: { label, kind: 'declined', preview } }
  checkRevision(revision)
  const { disabled, setDisabled } = useStates.getState()
  if (disabled) throw new Error('正在处理其他数据操作，请稍后重试')
  setDisabled(true)
  try {
    if (isLargeData) await yieldToPaint(signal)
    signal.throwIfAborted()
    checkRevision(revision)
    await run()
    const after = useData.getState()
    const content =
      after.revision === revision
        ? '已确认并发起文件下载。'
        : `已确认并执行。当前可用 ${after.dataRows.length} 行，共 ${after.dataCols.length} 列。`
    return { content, display: { label, kind: 'action', preview, revision: after.revision } }
  } finally {
    setDisabled(false)
  }
}
