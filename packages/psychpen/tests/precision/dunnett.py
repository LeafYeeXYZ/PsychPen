"""Reproduce the two-sided Dunnett references in oneWayContrasts.test.ts."""

from mpmath import mp


def angular(sizes):
    # With two treatment groups the standardized contrasts are projections
    # of an isotropic bivariate normal onto axes separated by 2*half.
    # Integrate the radius and chi-square analytically, then average over angles.
    n, a, b = sizes
    df = sum(sizes) - 3
    half = mp.acos(mp.sqrt(mp.mpf(a) * b / ((n + a) * (n + b)))) / 2

    def tail(t):
        r = mp.mpf(t) ** 2 / df
        peak = (1 + r) ** (-mp.mpf(df) / 2)

        def density(x):
            return ((1 + r) / (1 + r / mp.cos(x)**2)) ** (mp.mpf(df) / 2)

        return 2 * peak / mp.pi * (
            mp.quad(density, [0, half]) + mp.quad(density, [0, mp.pi / 2 - half])
        )

    critical = mp.findroot(lambda t: tail(t) - mp.mpf(".05"), 2)
    yield from (critical, tail(2), tail(20))
    if sizes == (2, 2, 2):
        yield mp.findroot(lambda t: 1 - tail(t) - mp.mpf("1e-12"), mp.mpf("1e-6"))


def rectangle(sizes, t, order):
    # Integrate the central rectangle directly over the control normal
    # and the chi distribution, without exponential tilting.
    df = sum(sizes) - len(sizes)
    nodes, weights = mp.gauss_quadrature(order, 'legendre')
    levels = sorted(set(sizes[1:]))
    counts = [sizes[1:].count(n) for n in levels]
    a = [mp.sqrt(mp.mpf(n) / sizes[0]) for n in levels]
    b = [mp.sqrt(1 + v*v) * t / mp.sqrt(df) for v in a]

    def cdf(x, s):
        return mp.fprod(
            (mp.ncdf(s*v + x*u) - mp.ncdf(-s*v + x*u))**count
            for u, v, count in zip(a, b, counts)
        )

    control = [(7*(1+u), 14*w*mp.npdf(7*(1+u))) for u, w in zip(nodes, weights)]
    scales = [(8*(1+v), 8*w*mp.exp(-32*(1+v)**2)*(8*(1+v))**(df-1))
              for v, w in zip(nodes, weights)]
    mass = mp.fsum(p * mp.fsum(w * cdf(x, s) for x, w in control) for s, p in scales)
    return 1 - mass / (2**(df/2-1) * mp.gamma(df/2))


def reference(digits):
    mp.dps = digits
    for n in [(10, 10, 10), (1, 1, 2), (2, 200000, 60000), (2, 2, 2)]:
        yield from angular(n)
    for n in [(4, 3, 5, 4), (2,) * 6]:
        for q in [2, mp.mpf("2.5")]:
            p = rectangle(n, q, 128)
            if digits == 100:
                assert abs(p - rectangle(n, q, 88)) < mp.mpf("1e-24")
            yield p


low, high = list(reference(100)), list(reference(150))
assert all(abs(a/b-1) < mp.mpf("1e-30") for a, b in zip(low, high))
print([float(v) for v in high])
