import { useAnalysisState } from '../hooks/useAnalysis'
import { useData } from '../hooks/useData'
import { useNav } from '../hooks/useNav'
import { usePlotRequest } from '../hooks/usePlotRequest'
import { downloadFile, downloadReport } from '../lib/download'
import { loadRows, examples, downloadSheet } from '../lib/sheet/load'
import { Funcs } from './enum'
import { custom_export } from './funcs/data/custom_export'
import { export_data } from './funcs/data/export_data'
import { openExample, exportResult } from './funcs/data/workspace'
import { prepareVariableAction } from './variableActions'

interface Action {
  summary: string
  expression?: string
  code?: string
  run: () => Promise<void>
}

export function prepareAction(fn: string, raw: unknown, signal: AbortSignal): Action {
  const { dataRows, dataCols } = useData.getState()
  if (fn === Funcs.OPEN_EXAMPLE) {
    const { example = 'demo' } = openExample.schema.parse(raw)
    if (useData.getState().data) throw new Error('已有数据，请勿覆盖')
    return {
      summary: `加载并在本机保存「${examples[example].label}」数据，然后将示例的变量摘要发给所选 AI 服务继续分析。`,
      async run() {
        const { rows, large } = await loadRows(undefined, signal, example)
        signal.throwIfAborted()
        if (useData.getState().data) throw new Error('已有数据，请勿覆盖')
        await useData.getState().setData(rows, large)
        useNav.getState().setMainPage('数据')
      },
    }
  }
  if (fn === Funcs.EXPORT_RESULT) {
    const { target } = exportResult.schema.parse(raw)
    const nav = useNav.getState()
    if (target === 'plot') {
      const current = usePlotRequest.getState().current
      if (!current || nav.activeMainPage !== '绘图') throw new Error('请先生成图表')
      return {
        summary: `将当前「${current.page}」保存为 psychpen.png。`,
        async run() {
          const { downloadImage } = await import('../lib/downloadImage')
          signal.throwIfAborted()
          if (usePlotRequest.getState().current !== current) throw new Error('图表已变更，请重试')
          await downloadImage(current.plotId, signal)
        },
      }
    }
    const current = useAnalysisState.getState()
    if (!current.report || nav.activeMainPage !== '统计') throw new Error('请先生成统计结果')
    return {
      summary: `将当前「${nav.activeStatisticsViewSubPage}」报告保存为 Markdown 文件。`,
      run() {
        if (useAnalysisState.getState() !== current) throw new Error('报告已变更，请重试')
        downloadReport(nav.activeStatisticsViewSubPage, current.report)
        return Promise.resolve()
      },
    }
  }
  if (fn !== Funcs.EXPORT_DATA && fn !== Funcs.CUSTOM_EXPORT)
    return prepareVariableAction(fn, raw, dataCols)
  if (!dataRows.length) throw new Error('筛选后没有可导出的记录')
  if (fn === Funcs.EXPORT_DATA) {
    const { file_name, file_type } = export_data.schema.parse(raw)
    const name = file_name.trim() || 'data'
    return {
      summary: `将当前筛选后的 ${dataRows.length} 行数据导出为「${name}.${file_type}」。`,
      async run() {
        if (useData.getState().dataRows !== dataRows) throw new Error('数据已变更，请重试')
        await downloadSheet(dataRows, file_type, name, signal)
      },
    }
  }
  const { file_name, file_type, function_code: code } = custom_export.schema.parse(raw)
  const name = (file_name.trim() || 'data') + '.' + file_type
  return {
    summary: `在隔离环境中对当前 ${dataRows.length} 行数据运行以下代码，并下载「${name}」。请先检查代码。`,
    code,
    async run() {
      const { executeIsolated } = await import('../agent/sandbox/execute')
      // 导出代码的异常可能包含整条原始记录，只向服务商返回固定的失败信息。
      try {
        const result = await executeIsolated(code, dataRows, dataCols, 15, signal)
        signal.throwIfAborted()
        downloadFile(new Blob([result], { type: 'text/plain;charset=utf-8' }), name)
      } catch (cause) {
        signal.throwIfAborted()
        throw new Error('本地自定义导出失败，未下载文件，请检查代码和数据量', { cause })
      }
    },
  }
}
