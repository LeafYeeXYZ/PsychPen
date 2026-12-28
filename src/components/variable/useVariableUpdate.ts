import { useData } from '../../hooks/useData'
import { showProcessing } from '../../hooks/useProcessing'
import { useStates } from '../../hooks/useStates'
import { submit } from '../../lib/actions'
import { prepareVariableChange, type VariableChange } from '../../lib/calculates/variableActions'
import { tx } from '../../lib/locale'
import { yieldToPaint } from '../../lib/utils'
import { notify } from '../controls/notify'

export function useVariableUpdate() {
  const dataCols = useData((state) => state.dataCols)
  const disabled = useStates((state) => state.disabled)
  const setDisabled = useStates((state) => state.setDisabled)

  async function apply(change: VariableChange) {
    const loading = showProcessing()
    try {
      const data = useData.getState()
      if (data.isLargeData) await yieldToPaint()
      if (useData.getState().dataCols !== dataCols)
        throw new Error(
          tx('数据已变更，请核对变量后重试', 'Data changed. Check the variables and try again.'),
        )
      const { columns } = prepareVariableChange(dataCols, change)
      await data.updateData(columns)
      notify.success(tx('数据已更新', 'Data updated'), 1)
    } catch (error) {
      notify.error(
        error instanceof Error ? error.message : tx('数据处理失败', 'Data processing failed'),
      )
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
