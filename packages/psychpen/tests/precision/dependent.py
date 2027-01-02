"""Reproduce dependentCorrelations.test.ts from centered products and Fisher gradients."""
from subprocess import check_output

from mpmath import mp

x = [5, 8, 3, 9, 1, 7, 4, 6, 2, 10, 11, 12]
y = [6, 4, 5, 10, 3, 8, 1, 7, 2, 9, 12, 11]
z = [9, 3, 10, 6, 2, 9, 7, 1, 12, 8, 4, 5]
w = [2, 7, 4, 3, 12, 8, 10, 11, 6, 9, 1, 5]


def reference(digits):
    mp.dps = digits

    def correlations(columns):
        rows = mp.matrix([[a - mp.fsum(c) / len(c) for a in c] for c in columns])
        gram = rows * rows.T
        scale = mp.diag([1 / mp.sqrt(gram[i, i]) for i in range(len(columns))])
        return scale * gram * scale

    def williams(r, df):
        a, b, c = r[0, 1], r[0, 2], r[1, 2]
        variance = 2 * (df + 2) * mp.det(r[:3, :3]) / df + ((a+b)/2)**2 * (1-c)**3
        return (a-b) * mp.sqrt((df + 2) * (1+c) / variance)

    def distinct(r, df):
        # Propagate the Wishart covariance of the six unique sample moments.
        cells = [(0, 0), (0, 1), (1, 1), (2, 2), (2, 3), (3, 3)]
        cov = mp.matrix([[r[i,k]*r[j,l] + r[i,l]*r[j,k] for i,j in cells] for k,l in cells])

        def contrast(a, b, c, d, e, f):
            return mp.atanh(b/mp.sqrt(a*c)) - mp.atanh(e/mp.sqrt(d*f))

        point = [r[i,j] for i,j in cells]
        orders = [[int(i == j) for i in range(6)] for j in range(6)]
        gradient = mp.matrix([mp.diff(contrast, point, order) for order in orders])
        return contrast(*point) * mp.sqrt(df / (gradient.T * cov * gradient)[0, 0])

    r = correlations([x, y, z, w])
    for copies in [1, 20]:
        df = len(x)*copies - 3
        t, score = williams(r, df), distinct(r, df)
        yield t
        yield mp.betainc(mp.mpf(df)/2, .5, 0, df/(df+t*t), regularized=True)
        yield score
        yield mp.erfc(abs(score)/mp.sqrt(2))

    near_x = [10**6*a+b for a,b in zip(x, y)]
    near_y = [10**6*a+b for a,b in zip(y, z)]
    yield williams(correlations([x, y, near_y]), len(x)-3)
    yield distinct(correlations([x, near_x, z, w]), len(x)-3)


low, high = list(reference(100)), list(reference(150))
assert all(abs(a/b-1) < mp.mpf("1e-30") for a, b in zip(low, high))
print([float(v) for v in high])

values = ",".join(map(str, x+y+z+w))
output = check_output(["Rscript", "--vanilla", "-e", f"""
r <- cor(matrix(c({values}), ncol=4))
for(n in c(12, 240)) {{
    u <- psych::paired.r(r[1,2], r[1,3], r[2,3], n)
    v <- psych::r.test(n, r[1,2], r[3,4], r[2,3], r[1,3], r[1,4], r[2,4], pooled=FALSE)
    cat(sprintf("%.17g", c(u$t, u$p, v$z, 2*pnorm(-abs(v$z)))), "\\n")
}}
"""], text=True)
observed = list(map(float, output.split()))
assert len(observed) == 8
print("R relative differences", [float(abs(a/b-1)) for a, b in zip(observed, high)])
