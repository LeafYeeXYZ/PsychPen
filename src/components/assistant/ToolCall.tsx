// 注: 类型检查已在 AI.tsx 中完成
import type OpenAI from 'openai'
import { useState } from 'react'

import { CustomExportTool } from '../../tools/components/data/CustomExportTool.tsx'
import { ExportDataTool } from '../../tools/components/data/ExportDataTool.tsx'
import { DefaultTool } from '../../tools/components/DefaultTool.tsx'
import { NavToPageTool } from '../../tools/components/nav/NavToPageTool.tsx'
import { ApplyFilterTool } from '../../tools/components/variable/ApplyFilterTool.tsx'
import { ClearInterpolateTool } from '../../tools/components/variable/ClearInterpolateTool.tsx'
import { ClearMissingValueTool } from '../../tools/components/variable/ClearMissingValueTool.tsx'
import { ClearSubVarTool } from '../../tools/components/variable/ClearSubVarTool.tsx'
import { CreateNewVarTool } from '../../tools/components/variable/CreateNewVarTool.tsx'
import { CreateSubVarTool } from '../../tools/components/variable/CreateSubVarTool.tsx'
import { DefineInterpolateTool } from '../../tools/components/variable/DefineInterpolateTool.tsx'
import { DefineMissingValueTool } from '../../tools/components/variable/DefineMissingValueTool.tsx'
import { Funcs } from '../../tools/enum.ts'
import { custom_export_type } from '../../tools/funcs/data/custom_export.ts'
import { export_data_type } from '../../tools/funcs/data/export_data.ts'
import { nav_to_plots_view_type } from '../../tools/funcs/nav/nav_to_plots_view.ts'
import { nav_to_statistics_view_type } from '../../tools/funcs/nav/nav_to_statistics_view.ts'
import { nav_to_tools_view_type } from '../../tools/funcs/nav/nav_to_tools_view.ts'
import { nav_to_variable_view_type } from '../../tools/funcs/nav/nav_to_variable_view.ts'
import { apply_filter_type } from '../../tools/funcs/variable/apply_filter.ts'
import { create_new_var_type } from '../../tools/funcs/variable/create_new_var.ts'
import {
  clear_sub_var_type,
  create_sub_var_type,
} from '../../tools/funcs/variable/create_sub_var.ts'
import {
  clear_interpolate_type,
  define_interpolate_type,
} from '../../tools/funcs/variable/interpolate.ts'
import {
  clear_missing_value_type,
  define_missing_value_type,
} from '../../tools/funcs/variable/missing_value.ts'
import { funcsLabel } from '../../tools/tools.ts'

// 对话只存在于当前页面。以工具调用对象标记确认状态，允许在禁用站点存储时操作。
const completed = new WeakSet<OpenAI.ChatCompletionMessageToolCall>()

export function ToolCall({ toolCall }: { toolCall: OpenAI.ChatCompletionMessageToolCall }) {
  const [done, setDone] = useState(() => completed.has(toolCall))
  if (toolCall.type !== 'function') return null
  function finish() {
    completed.add(toolCall)
    setDone(true)
  }
  const name = toolCall.function.name
  const args = toolCall.function.arguments || '{}'

  let element: React.ReactElement | null = null
  switch (name) {
    case Funcs.CUSTOM_EXPORT: {
      const { file_name, file_type, function_code } = custom_export_type.parse(JSON.parse(args))
      element = (
        <CustomExportTool
          done={done}
          onDone={finish}
          file_name={file_name}
          file_type={file_type}
          function_code={function_code}
        />
      )
      break
    }
    case Funcs.APPLY_FILTER: {
      const { filter_expression } = apply_filter_type.parse(JSON.parse(args))
      element = (
        <ApplyFilterTool done={done} onDone={finish} filter_expression={filter_expression} />
      )
      break
    }
    case Funcs.CLEAR_SUB_VAR: {
      const { variable_names } = clear_sub_var_type.parse(JSON.parse(args))
      element = <ClearSubVarTool done={done} onDone={finish} variable_names={variable_names} />
      break
    }
    case Funcs.CREATE_SUB_VAR: {
      const { variable_names, standardize, centralize, discretize } = create_sub_var_type.parse(
        JSON.parse(args),
      )
      element = (
        <CreateSubVarTool
          done={done}
          onDone={finish}
          variable_names={variable_names}
          standardize={standardize}
          centralize={centralize}
          discretize={discretize}
        />
      )
      break
    }
    case Funcs.CREATE_NEW_VAR: {
      const { variable_name, calc_expression } = create_new_var_type.parse(JSON.parse(args))
      element = (
        <CreateNewVarTool
          done={done}
          onDone={finish}
          variable_name={variable_name}
          calc_expression={calc_expression}
        />
      )
      break
    }
    case Funcs.EXPORT_DATA: {
      const { file_name, file_type } = export_data_type.parse(JSON.parse(args))
      element = (
        <ExportDataTool done={done} onDone={finish} file_name={file_name} file_type={file_type} />
      )
      break
    }
    case Funcs.NAV_TO_DATA_VIEW: {
      element = <NavToPageTool mainPageName="数据视图" />
      break
    }
    case Funcs.NAV_TO_VARIABLE_VIEW: {
      const { page } = nav_to_variable_view_type.parse(JSON.parse(args))
      element = <NavToPageTool mainPageName="变量视图" subPageName={page} />
      break
    }
    case Funcs.NAV_TO_PLOTS_VIEW: {
      const { page } = nav_to_plots_view_type.parse(JSON.parse(args))
      element = <NavToPageTool mainPageName="绘图视图" subPageName={page} />
      break
    }
    case Funcs.NAV_TO_STATISTICS_VIEW: {
      const { page } = nav_to_statistics_view_type.parse(JSON.parse(args))
      element = <NavToPageTool mainPageName="统计视图" subPageName={page} />
      break
    }
    case Funcs.NAV_TO_TOOLS_VIEW: {
      const { page } = nav_to_tools_view_type.parse(JSON.parse(args))
      element = <NavToPageTool mainPageName="工具视图" subPageName={page} />
      break
    }
    case Funcs.DEFINE_MISSING_VALUE: {
      const { variable_names, missing_values } = define_missing_value_type.parse(JSON.parse(args))
      element = (
        <DefineMissingValueTool
          done={done}
          onDone={finish}
          variable_names={variable_names}
          missing_values={missing_values}
        />
      )
      break
    }
    case Funcs.CLEAR_MISSING_VALUE: {
      const { variable_names } = clear_missing_value_type.parse(JSON.parse(args))
      element = (
        <ClearMissingValueTool done={done} onDone={finish} variable_names={variable_names} />
      )
      break
    }
    case Funcs.DEFINE_INTERPOLATE: {
      const { variable_names, method, reference_variable } = define_interpolate_type.parse(
        JSON.parse(args),
      )
      element = (
        <DefineInterpolateTool
          done={done}
          onDone={finish}
          variable_names={variable_names}
          method={method}
          reference_variable={reference_variable}
        />
      )
      break
    }
    case Funcs.CLEAR_INTERPOLATE: {
      const { variable_names } = clear_interpolate_type.parse(JSON.parse(args))
      element = <ClearInterpolateTool done={done} onDone={finish} variable_names={variable_names} />
      break
    }
    default: {
      element = (
        <DefaultTool label={[...funcsLabel].find(([key]) => key === name)?.[1] ?? '未知函数'} />
      )
      break
    }
  }
  return <div className="flex flex-col gap-3">{element}</div>
}
