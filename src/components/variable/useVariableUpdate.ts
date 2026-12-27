import { useData } from '../../hooks/useData'
import { showProcessing } from '../../hooks/useProcessing'
import { useStates } from '../../hooks/useStates'
import { submit } from '../../lib/actions'
import { prepareVariableChange, type VariableChange } from '../../lib/calculates/variableActions'
import { yieldToPaint } from '../../lib/utils'

export function useVariableUpdate() {
  const dataCols = useData((state) => state.dataCols)
  const disabled = useStates((state) => state.disabled)
  const setDisabled = useStates((state) => state.setDisabled)
  const message = useStates((state) => state.messageApi)

  async function apply(change: VariableChange) {
    const loading = showProcessing()
    try {
      const data = useData.getState()
      if (data.isLargeData) await yieldToPaint()
      if (useData.getState().dataCols !== dataCols) throw new Error('数据已变更，请核对变量后重试')
      const timestamp = Date.now()
      const { columns } = prepareVariableChange(dataCols, change)
      await data.updateData(columns)
      message?.success(`数据处理完成，用时 ${Date.now() - timestamp} 毫秒`, 1)
    } catch (error) {
      message?.error(error instanceof Error ? error.message : '数据处理失败')
    } finally {
      loading()
    }
  }

  return {
    dataCols,
    disabled,
    update: (change: VariableChange) => submit(setDisabled, apply, change),
  }
}
