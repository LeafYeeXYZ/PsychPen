import { tx } from '../../locale.ts'
import { sp, sum } from '../base.ts'
import { isNegligibleSS } from '../center.ts'
import { squareUnit } from '../moments.ts'

// Pairwise deletion can leave a rank-deficient subset even when other pairs are estimable.
export class ResidualError extends Error {}

/**
 * Replace `x` with its unit-length residual after removing the intercept and the orthonormal basis.
 *
 * 原地扣除截距及各正交单位基向量上的投影，将残差归一化为单位向量。
 *
 * @param x - Writable column of observations. Pass a copy to keep the original values.
 *
 * 可写的观测值列。若要保留原始值，请传入副本。
 *
 * @param basis - Centered, mutually orthogonal unit vectors in the same row order as `x`. Use an empty array for the first column.
 *
 * 已中心化、两两正交且与 `x` 行序一致的单位向量。处理第一列时传入空数组。
 *
 * @param control - Pass `true` for a control column to check for collinearity, or `false` for a target variable.
 *
 * 处理控制变量时传入 `true`，检查共线性。处理目标变量时传入 `false`。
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
    throw new ResidualError(
      tx(
        '控制变量共线，或控制后的残差无变异',
        'Check for collinear controls or constant residuals',
      ),
    )
  const length = Math.sqrt(residual)
  for (let i = 0; i < x.length; i++) x[i] /= length
}
