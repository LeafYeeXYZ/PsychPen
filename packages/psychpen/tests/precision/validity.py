"""Verify bifactor indices and fixed-index percentile intervals at two precisions.

在两种精度下复核双因子指标与固定抽样序列的百分位区间。
"""

import json
import subprocess
import sys
from pathlib import Path

from mpmath import mp

here = Path(__file__).resolve()
r = ["Rscript", "--vanilla", str(here.parents[1] / "latent" / "validity.R")]
draws = list(map(int, subprocess.check_output([*r, "--draws"], text=True).split()))
assert len(draws) == 100 * 256


def population():
    loading = mp.zeros(9, 4)
    for i, value in enumerate([5, 3, 6, 4, 6, 3, 3, 5, 6]):
        loading[i, i // 3] = mp.mpf(value) / 8
    loading[:, 3] = mp.matrix([5, 7, 4, 7, 5, 6, 6, 7, 3]) / 8
    error = mp.diag([3, 5, 4, 4, 3, 5, 6, 3, 5]) / 8
    signal = loading * loading.T
    sigma = signal + error
    mp.cholesky(sigma)
    post = (mp.eye(4) + loading.T * error**-1 * loading)**-1
    fd = [mp.sqrt(1 - post[j, j]) for j in range(4)]
    scale = [1 / mp.sqrt(sigma[i, i]) for i in range(9)]
    std = mp.diag(scale) * loading
    h, omega, raw_omega, cr, raw_cr = [], [], [], [], []
    for j in range(4):
        col = std[:, j]
        h.append(1 - 1 / (1 + mp.fsum(x*x / (1 - x*x) for x in col)))
        for weights, share, total in [([1]*9, raw_omega, raw_cr), (scale, omega, cr)]:
            w = mp.matrix([weights[i] if col[i] else 0 for i in range(9)])
            variance = mp.fdot(w, sigma * w)
            share.append(mp.fdot(w, loading[:, j])**2 / variance)
            total.append(1 - mp.fdot(w, error * w) / variance)
    iecv = [loading[i, 3]**2 / signal[i, i] for i in range(9)]
    ecv = mp.fdot(std[:, 3], std[:, 3]) / mp.fdot(std, std)
    puc = mp.mpf(27) / 36
    return dict(fd=fd, h=h, omega=omega, iecv=iecv, ecv=[ecv], puc=[puc],
                rawOmega=raw_omega, cr=cr, rawCr=raw_cr)


def sample(i):
    u, a, b, c, v, d, e, f = [2 * ((i >> bit) & 1) - 1 for bit in range(8)]
    w = u + 2 * v
    return [3*u + 2*a, 4*u + 3*b, 5*u + 4*c, 4*w + 6*d, 3*w + 5*e, 4*w + 7*f]


def intervals():
    values = [sample(i) for i in range(256)]
    draws_cr, draws_ave, draws_htmt = [], [], []
    for start in range(0, len(draws), 256):
        columns = list(zip(*(values[i] for i in draws[start:start+256])))
        sums = [sum(col) for col in columns]

        def scatter(i, j):
            return 256 * sum(x*y for x, y in zip(columns[i], columns[j])) - sums[i]*sums[j]

        def cor(i, j):
            return scatter(i, j) / mp.sqrt(scatter(i, i) * scatter(j, j))

        a, b, c = cor(0, 1), cor(0, 2), cor(1, 2)
        # A three-indicator single factor has an exact solution in each draw.
        squared = [a*b/c, a*c/b, b*c/a]
        assert 0 < min(squared) and max(squared) < 1
        draws_ave.append(mp.fsum(squared) / 3)
        draws_cr.append(1 - (3 - mp.fsum(squared)) / (3 + 2*(a+b+c)))
        both = sum(abs(cor(i, j)) for i in range(3) for j in range(3, 6))
        mono = abs(cor(3, 4)) + abs(cor(3, 5)) + abs(cor(4, 5))
        draws_htmt.append(both / (3 * mp.sqrt((a + b + c) * mono)))

    def limits(draw):
        ordered = sorted(draw)
        # R type 7, based on ranks 3.475 and 97.525.
        return [(21*ordered[2] + 19*ordered[3])/40, (19*ordered[96] + 21*ordered[97])/40]

    return dict(crCI=limits(draws_cr), aveCI=limits(draws_ave), htmtCI=limits(draws_htmt))


def reference(digits):
    mp.dps = digits
    return {**population(), **intervals()}


low, high = reference(100), reference(150)
for name in high:
    assert len(low[name]) == len(high[name])
    for a, b in zip(low[name], high[name]):
        assert abs(a - b) <= abs(b) * mp.mpf("1e-30")
fit = list(map(float, subprocess.check_output(r, text=True).split()))
for name in high:
    values = high[name]
    assert len(fit) >= len(values)
    gaps = [float(abs(a - b)) for a, b in zip(fit[:len(values)], values)]
    print("R" if name.endswith("CI") else "lavaan", name, "absolute differences", gaps)
    assert all(mp.isfinite(x) for x in gaps)
    fit = fit[len(values):]
assert not fit
expected = {name: list(map(float, values)) for name, values in high.items()}
path = here.with_suffix(".json")
if "--write" in sys.argv:
    path.write_text(json.dumps(expected, indent=2) + "\n")
assert json.loads(path.read_text()) == expected
