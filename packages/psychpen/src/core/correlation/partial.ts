import { tx } from '../../locale.ts'
import { sp, sum } from '../base.ts'
import { isNegligibleSS } from '../center.ts'
import { squareUnit } from '../moments.ts'

/**
 * Replace `x` with its unit-length residual after removing the intercept and the orthonormal basis.
 *
 * 原地扣除截距及各正交单位基向量上的投影，将残差归一化为单位向量。
 *
 * @param control - Apply the rank tolerance for control variables.
 *
 * 是否采用控制变量的秩判定阈值。
 */
export function unitResidual(x: Float64Array, basis: Float64Array[], control: boolean) {
  // Rescale before subtracting the origin to avoid overflow at extreme magnitudes.
  const unit = squareUnit([x])
  if (unit < 2 ** -450 || unit > 2 ** 450) for (let i = 0; i < x.length; i++) x[i] /= unit
  const origin = x[0]
  for (let i = 0; i < x.length; i++) x[i] -= origin
  const center = sum(x) / x.length
  for (let i = 0; i < x.length; i++) x[i] -= center
  const total = sp(x, x, [0, 0])
  // A second Gram–Schmidt pass limits roundoff for nearly collinear columns.
  for (let pass = 0; pass < 2; pass++) {
    for (const q of basis) {
      const projection = sp(x, q, [0, 0])
      for (let i = 0; i < x.length; i++) x[i] -= projection * q[i]
    }
  }
  const residual = sp(x, x, [0, 0])
  // Match lm.fit’s rank tolerance for controls. For targets, reject only numerical noise.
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
