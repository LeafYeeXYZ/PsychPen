import { tx } from '../../locale.ts'
import { sp, sum } from '../base.ts'
import { isNegligibleSS } from '../center.ts'
import { squareUnit } from '../moments.ts'

/** 在工作列上消去截距和控制变量。所有目标变量共用一组正交基，不构造投影矩阵。 */
export function unitResidual(x: Float64Array, basis: Float64Array[], control: boolean) {
  // 控制变量和目标变量的尺度可以不同。先缩放再作差，避免极端值相减溢出。
  const unit = squareUnit([x])
  if (unit < 2 ** -450 || unit > 2 ** 450) for (let i = 0; i < x.length; i++) x[i] /= unit
  const origin = x[0]
  for (let i = 0; i < x.length; i++) x[i] -= origin
  const center = sum(x) / x.length
  for (let i = 0; i < x.length; i++) x[i] -= center
  const total = sp(x, x, [0, 0])
  // 修正 Gram–Schmidt，二次正交化抑制近共线时的舍入误差。
  for (let pass = 0; pass < 2; pass++) {
    for (const q of basis) {
      const projection = sp(x, q, [0, 0])
      for (let i = 0; i < x.length; i++) x[i] -= projection * q[i]
    }
  }
  const residual = sp(x, x, [0, 0])
  // lm.fit 判断控制变量的秩用相对长度 1e-7，目标变量只排除舍入量级的残差。
  if (
    !Number.isFinite(residual) ||
    (control ? residual <= 1e-7 ** 2 * total : isNegligibleSS(residual, total))
  )
    throw new Error(
      tx(
        '控制变量共线，或控制后的残差无变异',
        'Check for collinear controls or constant residuals',
      ),
    )
  const length = Math.sqrt(residual)
  for (let i = 0; i < x.length; i++) x[i] /= length
}
