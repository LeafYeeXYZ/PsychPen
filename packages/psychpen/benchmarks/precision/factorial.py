"""Check factorial tests by nonorthogonal cell contrasts at 100 and 150 digits.
以 100 位和 150 位精度用非正交单元格对比核对析因检验。
"""

import json
import random
import subprocess
from itertools import product
from pathlib import Path

from mpmath import mp

root = Path(__file__).resolve().parents[2]


def contrasts(sizes, term):
    rows = [[1]]
    for i, k in enumerate(sizes):
        axis = [[1] * k]
        if i in term:
            axis = [[int(j == a) - int(j == k - 1) for j in range(k)] for a in range(k - 1)]
        rows = [[x * y for x in row for y in col] for row in rows for col in axis]
    return mp.matrix(rows)


def reference(rows, b, w, precision):
    mp.dps = precision
    groups = list(product(*(range(k) for k in b)))
    samples = [mp.matrix([[mp.mpf(v) for v in values] for labels, values in rows if labels == g]) for g in groups]
    df = len(rows) - len(groups)
    means = mp.matrix([[mp.fsum(col) / x.rows for col in x.T.tolist()] for x in samples])
    cov = mp.diag([mp.mpf(1) / x.rows for x in samples])
    residual = sum(x.T * x for x in samples) - means.T * cov**-1 * means
    result = {}
    for mask in range(1, 2 ** (len(b) + len(w))):
        term = [i for i in range(len(b) + len(w)) if mask & 2**i]
        left = contrasts(b, term)
        right = contrasts(w, [i - len(b) for i in term])
        gram = (right * right.T)**-1
        z = left * means * right.T
        h = gram * z.T * (left * cov * left.T)**-1 * z
        e = gram * right * residual * right.T
        d = right.rows
        ss = mp.fsum(h[i, i] for i in range(d))
        error = mp.fsum(e[i, i] for i in range(d))
        a, c = left.rows * d, df * d
        f = (ss / a) / (error / c)

        def tail(eps):
            return mp.betainc(mp.mpf(c) * eps / 2, mp.mpf(a) * eps / 2, 0, c / (c + a * f), regularized=True)

        stats = [ss, error, a, c, ss / a, error / c, f, tail(1), ss / (ss + error)]
        if d > 1:
            gg = error**2 / (d * mp.fsum((e * e)[i, i] for i in range(d)))
            hf = min(1, ((df + 1) * d * gg - 2) / (d * (df - d * gg)))
            W = mp.det(e) / (error / d)**d
            rho = 1 - mp.mpf(2 * d**2 + d + 2) / (6 * d * df)
            chi = -df * rho * mp.log(W)
            v = mp.mpf(d * (d + 1)) / 2 - 1
            weight = (d+2)*(d-1)*(d-2)*(2*d**3+6*d**2+3*means.cols+2)/(288*(df*d*rho)**2)
            prob = mp.gammainc(v/2, chi/2, regularized=True)
            prob += weight * (mp.gammainc(v/2+2, chi/2, regularized=True) - prob)
            stats += [W, chi, prob, gg, hf, tail(gg), tail(hf), tail(mp.mpf(1)/d)]
        result[','.join(map(str, term))] = stats
    return result


def check(rows, b, w):
    program = """
import {factorialAnova, factorialRepeatedMeasuresAnova} from './src/anova.ts'
import {readFileSync} from 'node:fs'
const {rows,b,w}=JSON.parse(readFileSync(0,'utf8'))
const between=Object.fromEntries(b.map((_,i)=>[String(i),rows.map(row=>row[0][i])]))
const within=w.map((k,i)=>({name:String(i+b.length),levels:Array.from({length:k},(_,j)=>j)}))
const samples=rows[0][1].map((_,j)=>rows.map(row=>Number(row[1][j])))
const fit=w.length?await factorialRepeatedMeasuresAnova({samples,between,within}):await factorialAnova(samples[0],between)
console.log(JSON.stringify(Object.fromEntries(fit.main.map(e=>{
  const s=e.sphericity
  return [e.names.join(','),[e.ss,e.errorSS,e.df1,e.df2,e.ms,e.mse,e.f,e.p,e.eta,
    ...s?[s.w,s.chi2,s.p,s.gg,s.hf,...e.corrections.map(x=>x.p)]:[]]]
}))))
"""
    values = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', program],
                        cwd=root, input=json.dumps(dict(rows=rows,b=b,w=w)), text=True))
    low, high = [reference(rows, b, w, p) for p in (100, 150)]
    assert low.keys() == high.keys() == values.keys()
    errors = []
    for key in high:
        assert len(values[key]) == len(high[key])
        for i, (x, a, r) in enumerate(zip(values[key], low[key], high[key])):
            assert abs(a-r) <= abs(r)*mp.mpf('1e-30')
            err = abs(x-r)/max(1,abs(r))
            assert err <= (0 if i in (2,3) else mp.mpf('1e-12')), (key, i, x, float(r))
            errors.append(err)
    print(b, w, len(errors), float(max(errors)))


def tests():
    from common import record, sample

    def effect(stats):
        return [stats[i] for i in (0, 2, 4, 6, 7, 8)]

    def residual(stats):
        return [stats[i] for i in (1, 3, 5)]

    def save(method, values):
        from common import bench
        record(method, values, [k for k in bench[method] if k.endswith(".p")])

    students = [((int(a)-1, int(b)-1, int(c)-7), [x]) for a,b,c,x in zip(*sample("HSFactors"))]
    between = reference(students, [2, 2, 2], [], mp.dps)
    terms = ["0", "1", "2", "0,1", "0,2", "1,2", "0,1,2"]
    values = [v for key in terms for v in effect(between[key])]
    save("Factorial", values + residual(between["0"]))

    subjects = [((), row) for row in zip(*sample("WordConditions"))]
    within = reference(subjects, [], [2, 2], mp.dps)
    save("FactorialRM", [v for stats in within.values() for v in effect(stats) + residual(stats)])


if __name__ == "__main__":
    rng = random.Random(2026)
    for b,w in [([2,3,4],[]), ([2,2,2,2],[]), ([],[2,3,4]), ([2],[2,3]), ([2,3],[3]), ([2,2],[3,4])]:
        rows = [(g, [rng.randrange(10000) for _ in range(int(mp.fprod(w)))])
                for i,g in enumerate(product(*(range(k) for k in b))) for _ in range(24+i)]
        check(rows, b, w)
