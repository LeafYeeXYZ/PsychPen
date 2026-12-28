import { tx } from './locale'
/** 可复现的抽样序列。每次重算从记录中的种子重新开始。 */
export function generator(seed: number) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 2147483647)
    throw new Error(
      tx('随机种子须为 0 至 2147483647 的整数', 'Enter an integer seed from 0 to 2147483647'),
    )
  let state = seed >>> 0
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
}
