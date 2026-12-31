"""Check shuffled ordinal roots using R draw indices and exact balanced binary margins.

用 R 置换次序和二分类平衡边际下的解析解核对有序题平行分析特征值。
"""

import json
import subprocess
from pathlib import Path

from mpmath import mp

package = Path(__file__).resolve().parents[2]
data = json.loads(subprocess.check_output(['Rscript', 'tests/ordinalParallel.R'], cwd=package))
node = """
import {efa} from './src/factors.ts'
import {readFileSync} from 'node:fs'
const items = JSON.parse(readFileSync(0, 'utf8'))
const fit = efa(items, {ordinal:true, parallel:'permutation', iterations:10, seed:4367, scores:'regression'})
console.log(JSON.stringify([fit.spectrum[0][1], ...fit.spectrum.map(row => row[2]),
  fit.scores.weights[0][0], fit.scores.values[0][0]]))
"""
actual = json.loads(subprocess.check_output(
    ['node', '--input-type=module', '-e', node], cwd=package, input=json.dumps(data['items']).encode(),
))


def reference(digits):
    mp.dps = digits
    n = len(data['items'][0])

    def tetra(cross):
        return mp.sin(mp.pi * cross / (2*n))

    def first_root(counts):
        # A three-item interior solution reproduces all three off-diagonal correlations.
        r = list(map(tetra, counts))
        h = [mp.fprod(r) / v**2 for v in r]
        assert all(0 < v < mp.mpf('.995') for v in h)
        return sum(h)

    roots = sorted(map(first_root, data['counts']))
    cutoff = (9 * roots[-2] + 11 * roots[-1]) / 20
    r = tetra(38)
    weight = mp.sqrt(r) / (1 + 2*r)
    return [3*r, cutoff, 0, 0, weight, 3 * weight * mp.sqrt(2/mp.pi)]


a, b = reference(100), reference(150)
errors = []
for i, (x, y, z) in enumerate(zip(a, b, actual)):
    assert abs(x-y) <= abs(y)*mp.mpf('1e-30')
    error = abs(y-z) / max(1, abs(y))
    assert error <= mp.mpf('1e-12'), (i, z, y)
    errors.append(error)
assert len(errors) == len(a)
assert abs(data['threshold'] - b[1]) <= mp.mpf('1e-12')
print('PsychPen', len(errors), mp.nstr(max(errors), 5), 'R threshold error', mp.nstr(abs(data['threshold'] - b[1]), 5))
