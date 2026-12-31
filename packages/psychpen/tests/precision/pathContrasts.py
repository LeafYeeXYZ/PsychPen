"""Check grouped regression constraints and standardized effects against Gaussian scores and lavaan.

以高精度高斯得分和 lavaan 复核分组回归约束与标准化效应。
"""

import json
import subprocess
from itertools import product
from pathlib import Path

from mpmath import mp


def reference(precision):
    mp.dps = precision
    n = 256
    v = mp.mpf("2.5")
    a, d = mp.mpf(".5"), mp.mpf(".25")
    slopes = [mp.mpf(".125"), mp.mpf(".375")]

    def outputs(*x):
        def group(t):
            a, d, b, e, c, vx, vm, vz, vy = t
            total = c + a * b + d * e
            variance = total**2 * vx + b**2 * vm + e**2 * vz + vy
            f = mp.sqrt(vx / variance)
            return [c, c*f, a*b, a*b*f, a*b-d*e, (a*b-d*e)*f, total*f]
        left, right = group(x[:9]), group(x[9:])
        return [*left, left[2]-right[2], left[3]-right[3]]

    def solve(restrict):
        h, j, x = mp.zeros(18), mp.zeros(18), []
        gradient = mp.zeros(18, 1)
        raw = 0
        for g, true in enumerate(slopes):
            # With independent unit-relative-variance predictors and symmetric offsets the
            # restricted profile likelihood is maximal at the midpoint (the only real root).
            c = d if restrict else true
            offset = (true-c)/(1+a*a+d*d)
            b, e, vy = a*(1+offset), d*(1+offset), v*(1+offset*(true-c))
            x.extend([a, d, b, e, c, v, v, v, vy])
            raw += n*mp.log(vy/v)
            start = 9*g
            for q, var in enumerate((v, v, v, vy)):
                h[start+5+q, start+5+q] = n/(2*var**2)
            for xx, u, w, err in product((-2,-1,1,2), repeat=4):
                m, z = a*xx+u, d*xx+w
                residual = a*m+d*z+true*xx+err-b*m-e*z-c*xx
                score = mp.matrix([xx*u/v, xx*w/v, m*residual/vy, z*residual/vy, xx*residual/vy,
                                   *[(r*r-v)/(2*v*v) for r in (xx,u,w)], (residual**2-vy)/(2*vy**2)])
                end = start+9
                gradient[start:end, :] += score
                j[start:end, start:end] += score * score.T
                for index in (start, start+1):
                    h[index,index] += xx*xx/v
                for i, p in enumerate((m,z,xx), start+2):
                    h[i,start+8] += p*residual/vy**2
                    h[start+8,i] = h[i,start+8]
                    for k, q in enumerate((m,z,xx), start+2):
                        h[i,k] += p*q/vy
        t = mp.eye(18)
        if restrict:
            t[13,4] = 1
            t = mp.matrix([[t[i,k] for k in range(18) if k != 13] for i in range(18)])
        assert max(map(abs, t.T * gradient)) < mp.mpf("1e-80")
        mp.cholesky(t.T * h * t)
        bread = t * (t.T * h * t)**-1 * t.T
        # Expected information has zero coefficient-variance cross terms.
        for start in (0,9):
            for i in range(start+2,start+5):
                h[i,start+8] = h[start+8,i] = 0
        fisher = t * (t.T * h * t)**-1 * t.T
        return x, raw, mp.fdot(bread,j), {"ML":fisher,"MLR":bread*j*bread}

    _, _, tr, free = solve(False)
    x, raw, tr0, constrained = solve(True)
    jac = mp.jacobian(outputs, x)
    result = {}
    for estimator in free:
        cov = jac * constrained[estimator] * jac.T
        width = mp.sqrt(2) * mp.erfinv(mp.mpf(".95"))
        values = []
        for i, value in enumerate(outputs(*x)):
            se = mp.sqrt(cov[i,i])
            values.extend([value, se, value-width*se, value+width*se])
        wald = (slopes[1]-slopes[0])**2 / (free[estimator][4,4]+free[estimator][13,13])
        lr = raw if estimator == 'ML' else raw/(tr-tr0)
        assert lr > 0 and wald > 0
        result[estimator] = [*values, wald, mp.erfc(mp.sqrt(wald/2)), lr, mp.erfc(mp.sqrt(lr/2))]
    return result


def lavaan():
    script = """
    suppressPackageStartupMessages(library(lavaan))
    r <- c(-2,-1,1,2)
    df <- expand.grid(x=r,u=r,w=r,err=r,g=c("A","B"))
    df$m <- df$x/2 + df$u
    df$z <- df$x/4 + df$w
    df$y <- df$m/2 + df$z/4 + ifelse(df$g=="A",.125,.375)*df$x + df$err
    run <- function(est) {
      model <- '
        m ~ c(a1,a2)*x
        z ~ c(d1,d2)*x
        y ~ c(b1,b2)*m + c(e1,e2)*z + c(c1,c2)*x
        x ~~ c(v1,v2)*x
        m ~~ c(u1,u2)*m
        z ~~ c(w1,w2)*z
        y ~~ c(r1,r2)*y
        m ~~ 0*z
        t1 := c1+a1*b1+d1*e1
        t2 := c2+a2*b2+d2*e2
        f1 := sqrt(v1/(t1^2*v1+b1^2*u1+e1^2*w1+r1))
        f2 := sqrt(v2/(t2^2*v2+b2^2*u2+e2^2*w2+r2))
        direct := c1
        stdDirect := c1*f1
        via := a1*b1
        stdVia := a1*b1*f1
        diff := a1*b1-d1*e1
        stdDiff := diff*f1
        total := t1*f1
        between := a1*b1-a2*b2
        stdBetween := a1*b1*f1-a2*b2*f2'
      fit <- function(m) sem(m, df, group="g", fixed.x=FALSE, estimator=est)
      free <- fit(model)
      equal <- fit(paste(model, "c1 == c2", sep="\\n"))
      stopifnot(lavInspect(equal,"converged"),lavInspect(free,"converged"))
      par <- tail(parameterEstimates(equal),9)
      test <- lavTestWald(free,"c1 == c2")
      lr <- lavTestLRT(free,equal)
      # When the free model fits exactly with positive df, lavTestLRT may discard
      # its scaling factor. Use both model traces in the SB 2001 difference.
      delta <- lr[2,"Chisq diff"]
      if(est=="MLR") {
        freeTest <- lavInspect(free,"test")[[2]]
        equalTest <- lavInspect(equal,"test")[[2]]
        trace <- equalTest$trace.UGamma - freeTest$trace.UGamma
        delta <- (equalTest$scaled.test.stat-freeTest$scaled.test.stat)/trace
        message("MLR lavTestLRT=", lr[2,"Chisq diff"], ", two-trace SB 2001=", delta)
      }
      c(as.vector(t(par[,c("est","se","ci.lower","ci.upper")])),test$stat,test$p.value,
        delta,pchisq(delta, 1, lower.tail=FALSE))
    }
    cat(jsonlite::toJSON(list(ML=run("ML"),MLR=run("MLR")),digits=NA))
    """
    return json.loads(subprocess.check_output(["Rscript","--vanilla","-e",script], text=True))


if __name__ == "__main__":
    low, high = reference(100), reference(150)
    saved = json.loads(Path(__file__).with_suffix(".json").read_text())
    r = lavaan()
    for key, values in high.items():
        assert len(r[key]) == len(low[key]) == len(values)
        assert list(map(float, values)) == saved[key]
        assert all(abs(a-b) <= abs(a)*mp.mpf("1e-30") for a,b in zip(values, low[key]))
        gaps = [abs(float(a)-b) for a,b in zip(values, r[key])]
        assert max(gaps) < 1e-4
        count = sum(gap <= max(1,abs(a))*mp.mpf("1e-12") for a,gap in zip(values,gaps))
        print(key, f"{len(values)} path results checked. R within tolerance for {count}.",
              "lavaan absolute differences", *gaps)
