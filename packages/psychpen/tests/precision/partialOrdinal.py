"""Reflect four-category response patterns and release one middle threshold.

对四分类反应模式作镜像变换，仅释放一个中间阈值。
"""

import json
import subprocess
import sys
from itertools import combinations, product
from pathlib import Path

from mpmath import mp

package = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(package / "benchmarks/precision"))
sys.argv.append(str(package / "benchmarks/datasets"))
from common import cross
from ordinal import pair, thresholds


def reference(digits):
    mp.dps = digits
    # Reversing all three items preserves every polychoric correlation. Only
    # the cumulative proportion at the middle cut of C changes (7/12 to 5/12).
    rows = []
    for row in product(range(4), repeat=3):
        a, b, c = [1 if i >= 2 else -1 for i in row]
        count = 3 + [0, 1, -1, 0][row[2]] + a*b + b*c + c*a
        rows += [row] * count
    n = len(rows)
    cols = list(zip(*rows))
    boundaries = list(map(thresholds, cols))
    x, w = mp.gauss_quadrature(64 if digits == 100 else 96, "legendre")
    rule = [((z + 1) / 2, weight / 2) for z, weight in zip(x, w)]
    pairs = list(combinations(range(3), 2))
    r, ab = pair(cols[0], cols[1], boundaries[0], boundaries[1], rule, start=".2")
    s, ac = pair(cols[0], cols[2], boundaries[0], boundaries[2], rule, start=".2")
    assert 0 < s**2 < r < 1
    load = [mp.sqrt(r), mp.sqrt(r), s / mp.sqrt(r)]
    bc = dict(zip(zip(cols[0], cols[2]), ac))
    influence = []
    for col, cuts in zip(cols, boundaries):
        for k, t in enumerate(cuts):
            probs = [(int(i <= k) - mp.ncdf(t)) / mp.npdf(t) for i in range(4)]
            influence.append([probs[i] for i in col])
    influence += [ab, ac, [bc[b, c] for _, b, c in rows]]
    reflect = mp.eye(12)
    for i in range(9):
        reflect[i, i] = 0
        reflect[i, i + 2 - 2 * (i % 3)] = -1
    gamma = mp.zeros(24)
    gamma[:12, :12] = cross(influence) / n
    gamma[12:, 12:] = reflect * gamma[:12, :12] * reflect.T
    mp.cholesky(gamma)
    weight = mp.diag([1 / gamma[i, i] for i in range(24)])
    t = sum(boundaries, [])
    observed = mp.matrix(t + [r, s, s] + t + [r, s, s])
    observed[19] = -t[7]

    def shifted(df, matrix):
        return df - sum(matrix[i, i] for i in range(24)) * mp.sqrt(df / mp.fdot(matrix, matrix.T))

    out = []
    previous, old_df = mp.zeros(24), 0
    for step in range(1, 5):
        # Parameterize directly by first-group standardized loadings and
        # thresholds. The response SD ratio links the two groups' scales.
        def moments(*params):
            base, limits = params[:3], list(params[3:12])
            var = 1 if step == 1 else params[13]
            ratios = ([1/mp.sqrt(1 + z*z*(var-1)) for z in base]
                      if step == 4 else params[-3:])
            next_load = params[13:16] if step == 1 else [a*b for a, b in zip(base, ratios)]
            shifts = params[-6:-3] if step < 3 else [z*params[14] for z in base]
            result = limits + [base[i]*base[j] for i, j in pairs]
            limits[7] = params[12]
            result += [(v - shifts[k//3]) * ratios[k//3] for k, v in enumerate(limits)]
            result += [var * next_load[i]*next_load[j] for i, j in pairs]
            return mp.matrix(result)

        theta = load + t + [-t[7]] + (load if step == 1 else [1])
        theta += [0, 0, 0] if step < 3 else [0]
        if step < 4:
            theta += [1, 1, 1]
        # Exact reproduction gives the global minimum and removes all residual
        # terms from the observed Hessian. Check local identification separately.
        assert mp.norm(moments(*theta) - observed) < mp.mpf("1e-60")
        d = mp.jacobian(moments, theta)
        h = d.T * weight * d
        mp.cholesky(h)
        derivative = h**-1 * d.T * weight
        df = 24 - len(theta)
        assert df == [2, 4, 6, 9][step-1]
        projected = (weight - weight * d * derivative) * gamma
        # In this exact-fit example all tangent spaces are nested at the same
        # population moments, so the difference uses the two projections directly.
        out.extend([shifted(df, projected), shifted(df-old_df, projected-previous)])
        previous, old_df = projected, df
        if step == 3:
            vcov = derivative * gamma * derivative.T * n**2 / (n-1)**3
            mp.cholesky(vcov)
            se = mp.sqrt(vcov[14, 14])
    return out + [se, mp.sqrt(2) * mp.erfinv(mp.mpf(".95")) * se]


def lavaan():
    code = """
    suppressPackageStartupMessages(library(lavaan))
    levels <- 0:3
    d <- expand.grid(a=levels, b=levels, c=levels)
    signs <- 2*(as.matrix(d)>=2)-1
    counts <- 3 + c(0,1,-1,0)[d$c+1] + (rowSums(signs)^2-3)/2
    d <- d[rep(seq_len(nrow(d)),counts),]
    x <- rbind(data.frame(d,g='A'),data.frame(3-d,g='B'))
    fits <- lapply(0:4, function(step) {
      semTools::measEq.syntax(configural.model='F =~ a+b+c',data=x, ordered=c('a','b','c'),
        group='g', group.label=c('A','B'), group.partial='c | t2', parameterization='theta',
        group.equal=c('thresholds','loadings','intercepts','residuals')[seq_len(step)],
        ID.fac='std.lv', ID.cat='Wu.Estabrook.2016', estimator='WLSMV', return.fit=TRUE)
    })
    # All raw discrepancies vanish by construction. Keep other warnings visible.
    diff <- withCallingHandlers(do.call(lavTestLRT, fits), warning=function(w) {
      if (grepl("is (nearly) identical to",conditionMessage(w),fixed=TRUE))
        invokeRestart("muffleWarning")
    })
    stopifnot(all(diff$Df==c(0,2,4,6,9)), max(abs(diff$Chisq)) < 1e-8)
    means <- subset(parameterEstimates(fits[[4]]), lhs=='F' & op=='~1' & group==2)
    out <- rbind(sapply(fits[-1], function(f) fitMeasures(f,'chisq.scaled')), diff[['Chisq diff']][-1])
    cat(sprintf("%.17g", c(out, means$se, means$ci.upper)))
    """
    return list(map(float, subprocess.check_output(["Rscript", "--vanilla", "-e", code],
                                                    text=True).split()))


if __name__ == "__main__":
    low, high = reference(100), reference(150)
    r = lavaan()
    saved = json.loads(Path(__file__).with_suffix(".json").read_text())
    assert len(low) == len(high) == len(r) == 10
    assert list(map(float, high)) == saved
    for a, b in zip(low, high):
        assert abs(a-b) <= abs(b)*mp.mpf("1e-30")
    gaps = [float(abs(a-b)) for a, b in zip(high, r)]
    print("Partial ordinal CFA, lavaan absolute differences (lavTestLRT rounds to 10 decimals)", *gaps)
    print(sum(gap <= max(1, abs(a))*mp.mpf("1e-12") for a, gap in zip(high, gaps)),
          "of 10 lavaan results within tolerance")
