"""Check bootstrap.test.ts against fixed R draws at 100 and 150 digits.

使用 R 的固定抽样序列，以 100 位和 150 位精度核对 bootstrap.test.ts。
"""

from subprocess import check_output

from mpmath import mp


def reference(indices, digits):
    mp.dps = digits
    x = [2**i for i in range(8)]
    point = mp.fsum(x) / len(x)
    draws = sorted(mp.fsum(x[i] for i in row) / len(row) for row in indices)

    def quantile(p):
        h = p * (len(draws) - 1)
        k = int(h)
        return draws[k] + (h - k) * (draws[k + 1] - draws[k])

    def probit(p):
        return mp.sqrt(2) * mp.erfinv(2 * p - 1)

    # For the mean, jackknife influences equal the centered observations.
    u = [v - point for v in x]
    a = mp.fsum(d**3 for d in u) / (6 * mp.fsum(d**2 for d in u) ** mp.mpf("1.5"))
    rank = sum((v < point) + (v <= point) for v in draws)
    z0 = probit(mp.mpf(rank) / (2 * len(draws)))
    tails = [mp.mpf("0.05"), mp.mpf("0.95")]
    z = [z0 + probit(p) for p in tails]
    percentile = [quantile(p) for p in tails]
    basic = [2 * point - q for q in reversed(percentile)]
    bca = [quantile(mp.ncdf(z0 + t / (1 - a * t))) for t in z]
    average = mp.fsum(draws) / len(draws)
    se = mp.sqrt(mp.fsum((v - average)**2 for v in draws) / (len(draws) - 1))
    return [point, se, average - point, *percentile, *basic, *bca]


indices = check_output(
    ["Rscript", "-e", "set.seed(3); write(replicate(200, sample.int(8, 8, TRUE) - 1L), file=stdout(), ncolumns=8)"],
    text=True,
)
# Each call to sample.int supplies one resample in column-major order.
rows = [list(map(int, line.split())) for line in indices.splitlines()]
low, high = reference(rows, 100), reference(rows, 150)
for x, y in zip(low, high):
    assert abs(x - y) <= abs(y) * mp.mpf("1e-30")
    print(mp.nstr(y, 20))
