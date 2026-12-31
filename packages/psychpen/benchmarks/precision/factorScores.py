"""Check factor scores against a known oblique model and psych at fixed loadings.

用已知斜交模型和固定载荷下的 psych 结果核对因子得分。
"""

import json
import subprocess
from pathlib import Path

from mpmath import mp

package = Path(__file__).resolve().parents[2]
a = [7, 6, 5, 4, 3, 4, 5, 6]


def walsh(i, j):
    return (-1) ** bin(i & j).count("1")


# Orthogonal Walsh columns isolate two correlated factors and eight independent residuals.
items = [[v * (5 * walsh(i, 1) if j < 4 else 3 * walsh(i, 1) + 4 * walsh(i, 2))
          + 20 * walsh(i, j + 3) for i in range(256)] for j, v in enumerate(a)]


def reference(digits):
    mp.dps = digits
    # Gaussian posterior precision gives the regression score. Dropping the prior gives Bartlett.
    information = mp.matrix(8, 2)
    z = mp.matrix(256, 8)
    for j, v in enumerate(a):
        scale = mp.sqrt(v**2 + 16)
        information[j, j // 4] = v * scale / 16
        for i, x in enumerate(items[j]):
            z[i, j] = x * mp.sqrt(255) / (80 * scale)
    data = mp.diag([mp.mpf(sum(t*t for t in block)) / 16 for block in [a[:4], a[4:]]])
    prior = mp.matrix([[25, -15], [-15, 25]]) / 16
    result = {}
    for method, precision in [("regression", data + prior), ("bartlett", data)]:
        mp.cholesky(precision)
        weights = information * precision**-1
        result[method] = dict(weights=weights.tolist(), values=(z * weights).tolist())
    # The normalized item vectors have cosine .6 between blocks and equal multiplicities.
    # Symmetry around the 45-degree bisector gives primary : secondary = 3 : 1.
    minor = [v / mp.sqrt(10 * (v**2 + 16)) for v in a]
    result["diagnostics"] = {
        "continuous": [[3*t, t, 2*t, mp.mpf(100)/82] for t in minor],
        "discrete": [[j//4 + 1, 2 - j//4, int(v >= mp.mpf('.25'))] for j, v in enumerate(minor)],
    }
    return result


def run(command):
    return json.loads(subprocess.check_output(command, input=json.dumps(items).encode(), cwd=package))


node = """
import {efa} from './src/factors.ts'
import {readFileSync} from 'node:fs'
const items = JSON.parse(readFileSync(0, 'utf8'))
const score = scores => efa(items, {factors:2, iterations:10, scores}).scores
const { diagnostics } = efa(items, {factors:2, iterations:10, rotation:'varimax', crossLoading:0.25})
console.log(JSON.stringify({regression: score('regression'), bartlett: score('bartlett'), diagnostics: {
  continuous: diagnostics.map(d => [d.primaryLoading, d.secondaryLoading, d.gap, d.complexity]),
  discrete: diagnostics.map(d => [d.primary, d.secondary, Number(d.crossLoading)]),
}}))
"""
first, second = reference(100), reference(150)
for engine, values in [('PsychPen', run(['node', '--input-type=module', '-e', node])),
                       ('R', run(['Rscript', 'tests/factorScores.R']))]:
    errors = []
    for method, result in first.items():
        for field, rows in result.items():
            for i, row in enumerate(rows):
                for j, x in enumerate(row):
                    y = second[method][field][i][j]
                    assert abs(x - y) <= abs(y) * mp.mpf('1e-30')
                    error = abs(values[method][field][i][j] - y) / max(1, abs(y))
                    assert error <= (0 if field == 'discrete' else mp.mpf('1e-12')), (engine, method, field, i, j, error)
                    errors.append(error)
    print(engine, len(errors), mp.nstr(max(errors), 5))
