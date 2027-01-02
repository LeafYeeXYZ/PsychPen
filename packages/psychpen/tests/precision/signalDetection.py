"""Reproduce SDT test values with inverse erf at two precisions and check base R."""

from subprocess import check_output

from mpmath import mp

# Fractions after applying each policy by hand. Keep the smaller tail for R.
cases = [
    (14, 19, 7, 24),  # Interior rates
    (23, 24, 1, 40),  # Extreme correction, 12 hits and 20 correct rejections
    (25, 26, 1, 42),  # Same counts with log-linear correction
    (1, 24, 7, 24),  # Only hits require correction
    (29, 40, 5, 22),  # Log-linear correction even without endpoints
    (2**53 - 1, 2**53, 1, 4),  # Near the safe integer limit
]


def reference(h, n, f, m, precision):
    with mp.workdps(precision):
        def z(x, total):
            return mp.sqrt(2) * mp.erfinv(2 * mp.mpf(x) / total - 1)

        a, b = z(h, n), z(f, m)
        return a - b, -(a + b) / 2, mp.exp((b**2 - a**2) / 2)


for case in cases:
    low, high = (reference(*case, digits) for digits in (80, 120))
    h, n, f, m = case
    code = f"""
        a <- qnorm({n-h}/{n}, lower.tail=FALSE)
        b <- qnorm({f}/{m})
        cat(sprintf("%.17g", c(a-b, -(a+b)/2, dnorm(a)/dnorm(b))))
    """
    r = check_output(["Rscript", "--vanilla", "-e", code], text=True)
    values = list(map(float, r.split()))
    assert len(values) == 3
    for x, y, z in zip(low, high, values):
        assert abs(x - y) < mp.mpf("1e-55")
        assert abs(y - z) <= mp.mpf("1e-12") * max(1, abs(y))
    print([float(v) for v in high])
