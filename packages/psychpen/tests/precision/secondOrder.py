"""Check second-order means and multigroup fit against exact moments and lavaan.

用精确矩和 lavaan 核验二阶潜均值与多组拟合。
"""
import json
import subprocess
from pathlib import Path

from mpmath import mp

package = Path(__file__).resolve().parents[2]


def reference(digits):
    mp.dps = digits
    values = {}
    designs = []
    for group in range(2):
        def free(name, value, separate=False):
            key = name + str(group) if separate else name
            values[key] = mp.mpf(value)
            return key

        def variance(name, scale):
            return free(name, mp.mpf(scale)**2 / 64, True)

        designs.append((
            [None if i % 3 == 0 else free(f"l{i}", b/8, i == 1)
             for i, b in enumerate([8, 7+group, 9, 8, 10, 6, 8, 9, 7])],
            [None, free("B", 6/8), free("C", (9+group)/8, True)],
            [free(f"m{i}", group/4 if i == 1 else 0, i == 1) for i in range(9)],
            free("offset", 1/8) if group else None,
            free("mean", 1/16) if group else None,
            [variance("G", 6+group), variance("Avar", 4), variance("Bvar", 5+group),
             variance("Cvar", 6)] + [variance(f"e{i}", 5+(group if i == 2 else 0)) for i in range(9)]
        ))

    # Use the explicit marginal mean and covariance of the item vector.
    def moments(block, params):
        a, b, m, offset, mean, variances = block
        load = mp.zeros(9, 3)
        for i in range(9):
            load[i, i//3] = params.get(a[i], 1)
        path = mp.matrix([params.get(k, 1) for k in b])
        first = path * params.get(mean, 0) + mp.matrix([0, 0, params.get(offset, 0)])
        center = load * first + mp.matrix([params[k] for k in m])
        transform = mp.zeros(9, 13)
        transform[:, 0] = load * path
        transform[:, 1:4] = load
        transform[:, 4:13] = mp.eye(9)
        return center, transform * mp.diag([params[k] for k in variances]) * transform.T, transform

    size = len(values)
    assert size == 48
    info, correction = mp.zeros(size), mp.zeros(size)
    for block in designs:
        _, sigma, transform = moments(block, values)
        mp.cholesky(sigma)
        inv = sigma**-1
        dm, ds, diagonal = [], [], []
        for key, value in values.items():
            # Moments are at most quadratic in a single coefficient.
            m1, s1, _ = moments(block, {**values, key: value+1})
            m0, s0, _ = moments(block, {**values, key: value-1})
            dm.append((m1-m0)/2)
            ds.append(inv * (s1-s0)/2)
            projected = transform.T * ds[-1] * inv * transform
            diagonal.append([projected[i, i]*values[k] for i, k in enumerate(block[-1])])
        for i in range(size):
            weighted = inv*dm[i]
            for j in range(size):
                info[i, j] += 8192*(mp.fdot(dm[j], weighted) + mp.fdot(ds[i], ds[j].T)/2)
                # The 13 independent signs have fourth cumulant -2 each.
                correction[i, j] += 4096*mp.fdot(diagonal[i], diagonal[j])

    mp.cholesky(info)
    ml = info**-1
    robust = ml - ml*correction*ml
    mean = values['mean']
    sd = mp.sqrt(values['G0'])
    delta = mp.zeros(size, 1)
    index = list(values).index('mean')
    delta[index] = 1 / sd
    delta[list(values).index('G0')] = -mean / (2 * sd**3)

    def interval(value, se):
        z = value / se
        margin = mp.sqrt(2)*mp.erfinv(mp.mpf('0.95'))*se
        return [value, se, z, mp.erfc(abs(z)/mp.sqrt(2)), value-margin, value+margin]

    def contrasts(cov):
        return [sd, *interval(mean, mp.sqrt(cov[index, index])),
                *interval(mean/sd, mp.sqrt((delta.T*cov*delta)[0]))]

    return contrasts(ml) + contrasts(robust)


node = """
import { secondOrderInvariance } from './src/sem.ts'
import { observations, settings } from './tests/secondOrderFixture.ts'
import { rows } from './tests/datasets.ts'
const exact = observations()
const fields = ['school', ...Object.values(settings.factors).flat()]
const schools = rows('HS1939',fields).map(row=>Object.fromEntries(
  fields.map((v,i)=>[v, i ? Number(row[i]) : row[i]])))
const values = [], observed = []
const interval = x => [x.estimate,x.se,x.z,x.p,...x.ci]
for(const estimator of ['ML','MLR']) {
  const fit = secondOrderInvariance(exact,{...settings,estimator})
  if (!fit.invariance.every(t=>t.fit.chiSquare <= 1e-12 && t.fit.srmr <= 1e-12))
    throw new Error('The model did not reproduce the exact moments')
  const [pair]=fit.pairwiseMeans
  values.push(pair.referenceSD,...interval(pair),...interval(pair.standardized))
  const {invariance, pairwiseMeans:[mean]} = secondOrderInvariance(schools,{
    factors:settings.factors,group:'school',estimator})
  observed.push(...invariance.map(t=>t.fit.chiSquare),
    ...invariance.slice(1).map(t=>t.difference.chiSquare), mean.estimate,mean.se)
}
console.log(JSON.stringify({values,observed}))
"""

r = r"""
suppressPackageStartupMessages(library(lavaan))
z <- as.matrix(expand.grid(rep(list(c(-1, 1)), 13)))
group <- function(g) {
  latent <- g/16 + z[,1]*(6+g)/8
  first <- outer(latent, c(8,6,9+g)/8)+sweep(z[,2:4],2,c(4,5+g,6)/8,"*")
  first[,3] <- first[,3]+g/8
  x <- sweep(first[,rep(1:3,each=3)],2,c(8,7+g,9,8,10,6,8,9,7)/8,"*")+z[,5:13]*5/8
  x[,2] <- x[,2]+g/4
  x[,3] <- x[,3]+z[,7]*g/8
  colnames(x) <- paste0("x",1:9)
  data.frame(x,site=g)
}
exact <- rbind(group(0),group(1))
spec <- "A =~ x1+x2+c(la,la)*x3
B =~ x4+c(lb,lb)*x5+c(lc,lc)*x6
C =~ x7+c(ld,ld)*x8+c(le,le)*x9
G =~ A+c(lf,lf)*B+C
A ~ 0*1
B ~ 0*1
C ~ c(0,NA)*1
G ~ c(0,NA)*1+c(m0,m1)*1
G ~~ c(v0,v1)*G
d := m1/sqrt(v0)"
for(est in c("ML","MLR")) {
  fit <- cfa(spec, data=exact, group="site", estimator=est,
               group.equal="intercepts", group.partial=c("x2~1","C~1","G~1"))
  stopifnot(lavInspect(fit,"converged"),fitMeasures(fit,"df")==60)
  tab <- parameterEstimates(fit)
  cat(sprintf("%.17g",c(sqrt(tab$est[tab$label=="v0"]),
                        as.numeric(unlist(tab[tab$label=="m1",c("est","se","z","pvalue","ci.lower","ci.upper")])),
                        as.numeric(unlist(tab[tab$op==":=",c("est","se","z","pvalue","ci.lower","ci.upper")])))), "\n")
}
d <- read.csv("benchmarks/datasets/HS1939.csv")
syntax <- function(step) {
  blocks <- list(paste0("x",1:3),paste0("x",4:6),paste0("x",7:9),c("A","B","C"))
  loading <- function(i) {
    v <- blocks[[i]]
    if (step >= 1 + (i==4)) v[2:3] <- paste0("c(l",v[2:3],",l",v[2:3],")*",v[2:3])
    paste(c("A","B","C","G")[i],"=~",paste(v,collapse="+"))
  }
  lines <- c(sapply(1:4,loading),
             if(step>=3) paste0("x",1:9," ~ c(m",1:9,",m",1:9,")*1"),
             if(step==3) paste0(blocks[[4]]," ~ c(0,NA)*1"),
             if(step>=4) "G ~ c(0,NA)*1",
             if(step>=5) paste0("x",1:9," ~~ c(v",1:9,",v",1:9,")*x",1:9),
             if(step>=6) paste0(blocks[[4]]," ~~ c(v",10:12,",v",10:12,")*",blocks[[4]]))
  paste(lines,collapse="\n")
}
for (est in c("ML","MLR")) {
  fits <- lapply(0:6,function(step) cfa(syntax(step),data=d,estimator=est,group="school",
                                  group.label=c("Grant-White","Pasteur"),meanstructure=TRUE))
  stopifnot(all(sapply(fits,lavInspect,what="converged")))
  changes <- do.call(lavTestLRT,fits)
  stopifnot(all(changes$Df==c(48,54,56,62,64,73,76)))
  stat <- if (est=="ML") "chisq" else "chisq.scaled"
  mean <- subset(parameterEstimates(fits[[5]]),lhs=="G" & op=="~1" & group==2)
  cat(sprintf("%.17g",c(sapply(fits,fitMeasures,fit.measures=stat),
                     changes[["Chisq diff"]][-1],mean$est,mean$se)), "\n")
}
"""

first = reference(100)
target = reference(150)
for a, b in zip(first, target):
    assert abs(a-b) <= abs(b)*mp.mpf("1e-30")
result = json.loads(subprocess.check_output(
    ["node", "--input-type=module", "-e", node], cwd=package, text=True))
assert len(result["values"]) == len(target)
errors = [float(abs(a-b)/max(1, abs(b))) for a, b in zip(result["values"], target)]
print("Second-order ML and MLR contrasts, largest error:", max(errors))
assert max(errors) <= 1e-12, errors
observed = list(map(float, subprocess.check_output(
    ["Rscript", "--vanilla", "-e", r], cwd=package, text=True).split()))
exact, observed = observed[:26], observed[26:]
r_errors = [float(abs(a-b)/max(1, abs(b))) for a, b in zip(exact, target)]
print("Second-order lavaan contrasts above 1e-12 (SD, raw and standardized intervals):",
      {index: value for index, value in enumerate(r_errors) if value > 1e-12})
print("Largest absolute contrast difference from lavaan:",
      max(abs(x-y) for x, y in zip(result["values"], exact)))
assert len(observed) == len(result["observed"]) == 30
for i, engine in enumerate(["ML", "MLR"]):
    differences = [abs(result["observed"][j]-observed[j]) for j in range(15*i, 15*i+15)]
    print("HS1939", engine, "absolute differences from lavaan (7 fits, 6 tests, mean, SE):", differences)
