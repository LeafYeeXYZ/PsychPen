import { useAnalysisState } from '../hooks/useAnalysisState'
import { useData } from '../hooks/useData'
import { useNav } from '../hooks/useNav'
import { usePlotRequest } from '../hooks/usePlotRequest'
import { downloadFile } from '../lib/download'
import { tx } from '../lib/locale'
import { menuName } from '../lib/menu'
import { downloadReport } from '../lib/publication/export'
import { datasets } from '../lib/sheet/datasets'
import { loadRows, downloadSheet } from '../lib/sheet/load'
import { Funcs } from './enum'
import { custom_export } from './funcs/data/custom_export'
import { export_data } from './funcs/data/export_data'
import { openPublicDataset, exportResult } from './funcs/data/workspace'
import { prepareVariableAction } from './variableActions'

interface Action {
  summary: string
  expression?: string
  code?: string
  run: () => Promise<void>
}

export function prepareAction(fn: string, raw: unknown, signal: AbortSignal): Action {
  const { dataRows, dataCols } = useData.getState()
  if (fn === Funcs.OPEN_PUBLIC_DATASET) {
    const { dataset = 'bfi' } = openPublicDataset.schema.parse(raw)
    if (useData.getState().data)
      throw new Error(
        tx('已有数据，请勿覆盖', 'Clear the current data before opening a public dataset.'),
      )
    return {
      summary: tx(
        '加载并在本机保存「{0}」数据，然后将变量摘要发给所选 AI 服务继续分析。',
        'Save “{0}” on this device and send its variable summaries to the selected AI service.',
        tx(datasets[dataset].label, datasets[dataset].enLabel),
      ),
      async run() {
        const sheet = await loadRows(dataset, signal)
        signal.throwIfAborted()
        if (useData.getState().data)
          throw new Error(
            tx('已有数据，请勿覆盖', 'Clear the current data before opening a public dataset.'),
          )
        if (!(await useData.getState().setData(sheet)))
          throw new Error(tx('已取消导入数据', 'Data import canceled.'))
        useNav.getState().setMainPage('数据')
      },
    }
  }
  if (fn === Funcs.EXPORT_RESULT) {
    const { target, format } = exportResult.schema.parse(raw)
    const nav = useNav.getState()
    if (target === 'plot') {
      if (format === 'md' || format === 'docx')
        throw new Error(tx('图表支持 PNG 或 SVG。', 'Choose PNG or SVG for a plot.'))
      const current = usePlotRequest.getState().current
      if (!current || nav.activeMainPage !== '绘图')
        throw new Error(tx('请先生成图表', 'Create a plot first.'))
      const output = format === 'svg' ? 'svg' : format === 'png600' ? 600 : 300
      return {
        summary: tx(
          '将当前「{0}」保存为 {1}。',
          'Save “{0}” as {1}.',
          menuName(current.page),
          output === 'svg' ? 'psychpen.svg' : 'psychpen.png (' + output + ' dpi)',
        ),
        async run() {
          const { downloadImage } = await import('../lib/downloadImage')
          signal.throwIfAborted()
          if (usePlotRequest.getState().current !== current)
            throw new Error(tx('图表已变更，请重试', 'The plot changed. Try again.'))
          await downloadImage(current.plotId, signal, output)
        },
      }
    }
    if (format && format !== 'md' && format !== 'docx')
      throw new Error(tx('结果支持 Markdown 或 Word。', 'Choose Markdown or Word for a result.'))
    const current = useAnalysisState.getState()
    if (!current.report || (nav.activeMainPage !== '统计' && nav.activeMainPage !== '工具'))
      throw new Error(tx('请先生成统计结果', 'Run an analysis first.'))
    const name = menuName(
      nav.activeMainPage === '工具' ? nav.activeToolsViewSubPage : nav.activeStatisticsViewSubPage,
    )
    return {
      summary: tx(
        '将当前「{0}」结果保存为 {1} 文件。',
        'Save the current “{0}” result as {1}.',
        name,
        format === 'docx' ? 'Word' : 'Markdown',
      ),
      run() {
        if (useAnalysisState.getState() !== current)
          throw new Error(tx('报告已变更，请重试', 'The report changed. Try again.'))
        return downloadReport(name, current, format ?? 'md', signal)
      },
    }
  }
  if (fn !== Funcs.EXPORT_DATA && fn !== Funcs.CUSTOM_EXPORT)
    return prepareVariableAction(fn, raw, dataCols)
  if (!dataRows.length)
    throw new Error(tx('筛选后没有可导出的记录', 'No rows to export after filtering.'))
  if (fn === Funcs.EXPORT_DATA) {
    const { file_name, file_type } = export_data.schema.parse(raw)
    const name = file_name.trim() || 'data'
    return {
      summary: tx(
        '将当前筛选后的 {0} 行数据导出为「{1}.{2}」。',
        'Export {0} filtered rows to “{1}.{2}”.',
        dataRows.length,
        name,
        file_type,
      ),
      async run() {
        if (useData.getState().dataRows !== dataRows)
          throw new Error(tx('数据已变更，请重试', 'The data changed. Try again.'))
        await downloadSheet(dataRows, file_type, name, signal, dataCols)
      },
    }
  }
  const { file_name, file_type, function_code: code } = custom_export.schema.parse(raw)
  const name = (file_name.trim() || 'data') + '.' + file_type
  return {
    summary: tx(
      '在隔离环境中对当前 {0} 行数据运行以下代码，并下载「{1}」。请先检查代码。',
      'Check the code below. Run it on {0} rows in an isolated environment and download “{1}”.',
      dataRows.length,
      name,
    ),
    code,
    async run() {
      const { executeIsolated } = await import('../agent/sandbox/execute')
      // Export errors may contain entire data rows. Send only a fixed message to the provider.
      try {
        const result = await executeIsolated(code, dataRows, dataCols, 15, signal)
        signal.throwIfAborted()
        downloadFile(new Blob([result], { type: 'text/plain;charset=utf-8' }), name)
      } catch (cause) {
        signal.throwIfAborted()
        throw new Error(
          tx(
            '本地自定义导出失败，未下载文件，请检查代码和数据量',
            'Export failed. Check the code and dataset size.',
          ),
          { cause },
        )
      }
    },
  }
}
