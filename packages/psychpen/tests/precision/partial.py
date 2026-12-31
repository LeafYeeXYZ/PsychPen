"""Exact sign enumeration for partial scalar CFA and latent mean contrasts."""
import itertools
import json
from pathlib import Path
import subprocess

import mpmath as mp


def reference(digits):
    mp.mp.dps = digits
    # Slopes, intercepts, latent means and variances, then unique variances.
    theta = mp.matrix([1.25, .875, .75, 1.125, 0, 0, 0, 0, .5, .375, -.25, 2.25, 1, .5625]
                      + [v**2 for g in range(3) for v in [.5, 1 if g == 1 else .75, 1, .75]])
    fisher, meat = mp.zeros(len(theta)), mp.zeros(len(theta))
    for g in range(3):
        def moments(*t):
            lam = mp.matrix([1, t[0], t[1], t[3 if g == 1 else 2]])
            offset = mp.matrix([t[4], t[5], t[8 if g == 2 else 6], t[7]])
            mean = offset + lam * (t[g+8] if g else 0)
            cov = lam * lam.T * t[g+11] + mp.diag(t[14+4*g:18+4*g])
            return list(mean) + list(cov)

        x = []
        for z, a, b, c, d in itertools.product((-1, 1), repeat=5):
            f = [0, .375, -.25][g] + z * [1.5, 1, .75][g]
            x.append(mp.matrix([f + .5*a, 1.25*f + (1 if g == 1 else .75)*b,
                                .875*f + (.5 if g == 2 else 0) + c,
                                (1.125 if g == 1 else .75)*f + .75*d]))
        n = len(x)
        mu = sum(x, mp.zeros(4, 1)) / n
        sample = sum(((r-mu)*(r-mu).T for r in x), mp.zeros(4)) / n
        # Matching all moments attains the unconstrained maximum globally.
        assert moments(*theta) == list(mu) + list(sample)
        mp.cholesky(sample)
        w = sample**-1
        jac = mp.jacobian(moments, theta)
        weight = mp.zeros(20)
        weight[:4, :4] = w
        for i, j in itertools.product(range(4), repeat=2):
            weight[4+4*i:8+4*i, 4+4*j:8+4*j] = w * w[i, j] / 2
        fisher += n * jac.T * weight * jac
        scores = mp.matrix([list(r-mu) + list((r-mu)*(r-mu).T - sample) for r in x]) * weight * jac
        assert mp.norm(mp.ones(1, n) * scores) < mp.mpf("1e-75")
        meat += scores.T * scores

    mp.cholesky(fisher)
    inv = fisher**-1

    def differences(*t):
        return [v / div for v in [t[9], t[10], t[10]-t[9]] for div in [1, mp.sqrt(t[11])]]

    delta = mp.jacobian(differences, theta)
    critical = mp.erfinv(mp.mpf(".95")) * mp.sqrt(2)

    def contrasts(v):
        cov = delta * v * delta.T
        out = []
        for i, value in enumerate(differences(*theta)):
            se = mp.sqrt(cov[i, i])
            z = value / se
            out.extend([value, se, z, mp.erfc(abs(z) / mp.sqrt(2)),
                        value-critical*se, value+critical*se])
        return out

    return dict(ML=contrasts(inv), MLR=contrasts(inv * meat * inv))


def lavaan():
    code = """
    suppressPackageStartupMessages(library(lavaan))
    grid <- expand.grid(z=c(-1,1), a=c(-1,1), b=c(-1,1), c=c(-1,1), d=c(-1,1))
    data <- do.call(rbind, lapply(1:3, function(g) {
      f <- c(0,.375,-.25)[g] + c(1.5,1,.75)[g]*grid$z
      data.frame(group=g, a=f+.5*grid$a, b=1.25*f+c(.75,1,.75)[g]*grid$b,
                 c=.875*f+c(0,0,.5)[g]+grid$c, d=c(.75,1.125,.75)[g]*f+.75*grid$d)
    }))
    model <- '
      F =~ a + c(lb,lb,lb)*b + c(lc,lc,lc)*c + c(ld,ld2,ld)*d
      F ~ c(0,NA,NA)*c(m1,m2,m3)*1
      F ~~ c(v1,v2,v3)*F
      a ~ c(ia,ia,ia)*1
      b ~ c(ib,ib,ib)*1
      c ~ c(ic,ic,ic3)*1
      d ~ c(id,id,id)*1
      first := m2
      firstStd := m2/sqrt(v1)
      second := m3
      secondStd := m3/sqrt(v1)
      third := m3-m2
      thirdStd := (m3-m2)/sqrt(v1)
    '
    run <- function(estimator) {
      fit <- cfa(model, data=data, group='group', estimator=estimator)
      stopifnot(lavInspect(fit, 'converged'), fitMeasures(fit, 'df') == 16)
      pars <- parameterEstimates(fit)
      as.vector(t(as.matrix(pars[pars$op==':=', c('est','se','z','pvalue','ci.lower','ci.upper')])))
    }
    cat(jsonlite::toJSON(list(ML=run('ML'),MLR=run('MLR')),digits=NA))
    """
    return json.loads(subprocess.check_output(["Rscript", "--vanilla", "-e", code], text=True))


def ordinal_comparison():
    package = Path(__file__).resolve().parents[2]
    r = """
    suppressPackageStartupMessages(library(lavaan))
    d <- read.csv('benchmarks/datasets/HS1939.csv')
    items <- c('x4','x5','x6','x1')
    d[items] <- lapply(d[items], function(v) (v>2)+(v>3)+(v>4))
    fits <- lapply(0:4, function(i) {
      semTools::measEq.syntax(configural.model='F =~ x4+x5+x6+x1', data=d,
        ordered=items, group='school', group.label=c('Pasteur','Grant-White'),
        group.equal=c('thresholds','loadings','intercepts','residuals')[seq_len(i)],
        group.partial='x6 | t1', parameterization='theta', ID.fac='std.lv',
        ID.cat='Wu.Estabrook.2016', estimator='WLSMV', return.fit=TRUE)
    })
    comparison <- do.call(lavTestLRT, fits)
    means <- subset(parameterEstimates(fits[[4]]), lhs=='F' & op=='~1' & group==2)
    cat(jsonlite::toJSON(list(df=comparison$Df[-1],
        values=c(sapply(fits[-1], function(f) fitMeasures(f,'chisq.scaled')),
                 comparison[['Chisq diff']][-1], means$est, means$se)), digits=NA))
    """
    node = """
    import { cfa } from './src/sem.ts'
    import { rows } from './tests/datasets.ts'
    const items = ['x4','x5','x6','x1']
    const data = rows('HS1939',['school',...items]).map(([school,...values]) => ({
      school, ...Object.fromEntries(items.map((k,i) => [k,[2,3,4].filter(c => +values[i]>c).length]))
    }))
    const {invariance: fits, means:[mean]} = cfa(data,{factors:{F:items}, group:'school',
      referenceGroup:'Pasteur', estimator:'WLSMV',
      release:[{group:'Grant-White', item:'x6', parameter:'threshold', threshold:1}]})
    console.log(JSON.stringify({df:fits.map(s=>s.fit.df), values:[
      ...fits.map(s=>s.fit.chiSquare),...fits.map(s=>s.difference.chiSquare),mean.estimate,mean.se]}))
    """
    a = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", node],
                                           cwd=package, text=True))
    b = json.loads(subprocess.check_output(["Rscript", "--vanilla", "-e", r],
                                           cwd=package, text=True))
    assert a["df"] == b["df"] == [7, 10, 13, 17]
    assert len(a["values"]) == len(b["values"]) == 10
    print("WLSMV partial threshold, absolute PsychPen and lavaan differences",
          *[abs(x-y) for x, y in zip(a["values"], b["values"])])


if __name__ == "__main__":
    low, high = reference(100), reference(150)
    saved = json.loads(Path(__file__).with_suffix(".json").read_text())
    r = lavaan()
    for estimator, values in high.items():
        assert len(values) == len(low[estimator]) == len(r[estimator]) == 36
        assert list(map(float, values)) == saved[estimator]
        for a, b in zip(values, low[estimator]):
            assert abs(a-b) <= abs(a) * mp.mpf("1e-30")
        gaps = [float(abs(a-b)) for a, b in zip(values, r[estimator])]
        print(estimator, "partial scalar CFA, lavaan absolute differences", *gaps)
        print(sum(gap <= max(1, abs(a)) * mp.mpf("1e-12") for a, gap in zip(values, gaps)),
              "of 36 lavaan results within tolerance")
    ordinal_comparison()
