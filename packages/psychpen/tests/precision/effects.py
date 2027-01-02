"""Check confidence limits with finite gamma sums, truncated normal moments, and R."""
import json
from pathlib import Path
import subprocess

from mpmath import mp


def reference(digits):
    mp.dps = digits
    q = mp.mpf(1) / 40
    z = mp.sqrt(2) * mp.erfinv(1 - 2 * q)

    def standardized(d, scale, df, tail=q, step=2):
        # Condition on the Gaussian numerator. For even df the chi-square CDF
        # is a finite series of exponentially tilted, truncated normal moments.
        a = df / (d / scale) ** 2
        variance = 1 / (1 + a)

        def survival(delta):
            mu = delta * variance
            mass = mp.ncdf(mu / mp.sqrt(variance))
            moments = [mass, mu * mass + variance * mp.npdf(0, mu, mp.sqrt(variance))]
            for i in range(2, df):
                moments.append(mu * moments[-1] + (i - 1) * variance * moments[-2])
            series = sum(moments[2*k] * (a/2)**k / mp.factorial(k) for k in range(df//2))
            return mp.ncdf(delta) - mp.sqrt(variance) * mp.exp(-delta*delta*a*variance/2) * series

        j = mp.gamma(df/2)/(mp.sqrt(df/2)*mp.gamma((df-1)/2))
        limits = [scale*mp.findroot(lambda x: survival(x)-p, d/scale + shift)
                  for p, shift in [(tail, -step), (1-tail, step)]]
        return [d, *limits, d*j]

    independent = standardized(mp.mpf('1.5') / mp.sqrt(mp.mpf(134)/22),
                               mp.sqrt(mp.mpf(1)/15 + mp.mpf(1)/9), 22)
    delta = mp.mpf('1.5')
    margin = z * mp.sqrt(mp.mpf(9)/15 + mp.mpf(1)/9 + delta**2/16)
    independent.extend([delta, delta-margin, delta+margin])
    paired = standardized(mp.mpf('.25'), 1/mp.sqrt(21), 20)
    paired = [-paired[0], -paired[2], -paired[1], -paired[3]]

    # The denominator has 20 df. Average its finite survival polynomial
    # over the numerator using the noncentral chi-square Laplace transform.
    ratio = mp.mpf('4.5')*3/20

    def cdf(lam):
        def generating(x):
            s = (1-x)/(2*ratio)
            return (1+2*s)**mp.mpf('-1.5') * mp.exp(-lam*s/(1+2*s))
        return sum(mp.taylor(generating, 0, 9))

    lower, upper = [mp.findroot(lambda x: cdf(x)-p, seed)
                    for p, seed in [(1-q, 0), (q, 32)]]
    eta = ratio/(1+ratio)
    anova = [eta, lower/(24+lower), upper/(24+upper), mp.mpf(7)/23,
             mp.sqrt(ratio), mp.sqrt(lower/24), mp.sqrt(upper/24)]
    regression = [ratio, lower/30, upper/30]
    r = mp.mpf('0.625')
    pearson = [r, *[mp.tanh(mp.atanh(r) + sign*z/mp.sqrt(27)) for sign in (-1, 1)]]
    extreme = mp.mpf('5e-13')
    limits = standardized(mp.mpf('.25'), 1/mp.sqrt(21), 20, extreme, 7)[1:3]
    limits.append(mp.findroot(lambda x: cdf(x)-extreme, 142)/30)
    return dict(independent=independent, paired=paired, anova=anova, regression=regression,
                pearson=pearson, extreme=limits)


def r_values():
    code = """
    p <- c(.975, .025)
    standardized <- function(d, scale, df) {
      limits <- sapply(p, function(s) uniroot(function(x) pt(d/scale, df, ncp=x)-s,
                                             c(-5,5), tol=1e-14)$root)
      j <- gamma(df/2)/(sqrt(df/2)*gamma((df-1)/2))
      c(d, scale*limits, d*j)
    }
    ind <- standardized(1.5/sqrt((14*9+8)/22), sqrt(1/15+1/9), 22)
    glass <- 1.5 + c(0,qnorm(rev(p))) * sqrt(9/15+1/9+1.5^2/16)
    paired <- standardized(-.25, 1/sqrt(21), 20)
    lambda <- sapply(p, function(s) uniroot(function(x) pf(4.5, 3, 20, ncp=x)-s,
                                             c(0,80), tol=1e-14)$root)
    anova <- c(13.5/33.5,lambda/(lambda+24),10.5/34.5,sqrt(13.5/20),sqrt(lambda/24))
    regression <- c(13.5/20, lambda/30)
    pearson <- c(.625, tanh(atanh(.625) + qnorm(rev(p))/sqrt(27)))
    cat(jsonlite::toJSON(list(independent=c(ind,glass), paired=paired, anova=anova,
                              regression=regression, pearson=pearson),digits=NA))
    """
    return json.loads(subprocess.check_output(["Rscript", "--vanilla", "-e", code], text=True))


if __name__ == "__main__":
    low, high = reference(100), reference(150)
    target = json.loads(Path(__file__).with_suffix(".json").read_text())
    r = r_values()
    assert low.keys() == high.keys() == target.keys() == r.keys() | {'extreme'}
    for name, values in high.items():
        assert list(map(float, values)) == target[name]
        assert len(values) == len(low[name])
        assert max(abs(a-b) for a,b in zip(values, low[name])) < mp.mpf('1e-40')
        if name == 'extreme':
            print("Small tail limits verified at 100 and 150 digits.")
            continue
        assert len(values) == len(r[name])
        gaps = [abs(a-b)/max(1,abs(a)) for a,b in zip(values, r[name])]
        print(name, len(values), "verified at 100 and 150 digits. R max scaled error", float(max(gaps)))
