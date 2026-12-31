"""Exact margins for two groups of ordered items, plus lavaan comparisons.

两组有序题的精确边际频数与 lavaan 对照。
"""

import json
import subprocess
from pathlib import Path

from mpmath import mp

package = Path(__file__).resolve().parents[2]


def reference(digits):
    mp.dps = digits
    c = mp.sqrt(2)*mp.erfinv(mp.mpf('0.5'))
    cuts = [-c, mp.mpf(0), c]
    densities = [mp.npdf(x) for x in cuts]
    # Expand the four category indicators in normalized Hermite polynomials.
    # The omitted probability terms are bounded by |rho|^m by Cauchy-Schwarz.
    size = 4*digits
    prev, cur = [mp.mpf(0)]*3, [mp.mpf(1)]*3
    coefficients = [[mp.mpf('0.25')] for _ in range(4)]
    for n in range(1, size):
        edges = [0] + [a*b/mp.sqrt(n) for a, b in zip(cur, densities)] + [0]
        for i in range(4):
            coefficients[i].append(edges[i]-edges[i+1])
        prev, cur = cur, [(x*b-mp.sqrt(n-1)*a)/mp.sqrt(n)
                          for x, a, b in zip(cuts, prev, cur)]

    def solve(sign_correlation):
        # The joint table is symmetric under transposition and sign reversal.
        cells = []
        for i in range(2):
            for j in range(i, 4-i):
                series = [x*y for x, y in zip(coefficients[i], coefficients[j])]
                count = (2 if i == j or i+j == 3 else 4)
                fraction = (1+(1 if j < 2 else -1)*sign_correlation)/16
                cells.append((count*fraction, series[::-1]))

        def score(rho):
            total = 0
            for weight, series in cells:
                probability, derivative = mp.polyval(series, rho, derivative=True)
                total += weight*derivative/probability
            return total

        rho = mp.findroot(score, (sign_correlation, 2*sign_correlation))
        assert 0 < rho < mp.mpf('.5')
        assert abs(score(rho)) < 10**(-digits+8) and mp.diff(score, rho) < 0
        return rho

    within, between = solve(mp.mpf('.25')), solve(mp.mpf('.125'))
    assert 0 < between < within
    response_sd = 1/mp.sqrt(1-within)
    general_sd = mp.sqrt(between)*response_sd
    # At the symmetric optimum the mean score is orthogonal to the scale
    # scores. Pool the threshold influences over all items, then contrast groups.
    probs = [mp.mpf(i)/4 for i in (1, 2, 3)]
    weights = [f*f/(p*(1-p)) for f, p in zip(densities, probs)]
    influence = [mp.fsum(w*(int(i <= j)-p)/f for j, (w, p, f) in
                         enumerate(zip(weights, probs, densities)))/sum(weights)
                 for i in range(4)]
    var = mp.fdot(influence, influence)/4
    sign = (influence[0]+influence[1])/2
    pooled = (var + (mp.mpf('.25')+4*mp.mpf('.125'))*sign**2)/6
    # WLSMV uses n-1 for each group's objective and sampling divisor,
    # and n for its share of the asymptotic covariance.
    se = response_sd*mp.sqrt(2*pooled/4095)*4096/4095
    critical = mp.sqrt(2)*mp.erfinv(mp.mpf('0.95'))
    return [general_sd, se, se/general_sd, critical*se, critical*se/general_sd]


r = r"""
suppressPackageStartupMessages(library(lavaan))
syntax <- function(stage, k, cuts, release=FALSE) {
  x <- paste0("x",seq_len(3*k))
  blocks <- c(split(x,rep(1:3,each=k)),list(c("A","B","C")))
  eq <- function(left,name,right) paste0(left," c(",name,",",name,")*",right)
  loading <- function(i) {
    v <- blocks[[i]]
    if(stage>=if(i==4) 3 else 2) v[-1] <- eq("",paste0("l",v[-1]),v[-1])
    paste(c("A","B","C","G")[i],"=~",paste(v,collapse="+"))
  }
  threshold <- function(i) {
    v <- paste0("t",1:cuts)
    shared <- seq_len(cuts)
    if(release && i==2) shared <- shared[-1]
    if(stage>=1) v[shared] <- eq("",paste0("cut",i,"_",shared),v[shared])
    paste(x[i],"|",paste(v,collapse="+"))
  }
  mu <- stage>=1 && stage<4 && cuts>1
  latent <- ((cuts==1 && stage>=2) || stage>=4)
  lines <- c(sapply(1:4,loading),sapply(seq_along(x),threshold),
             paste(x,if(mu)"~ c(0,NA)*1" else "~ 0*1"),
             paste(x, if(stage>=1 && stage<6)"~~ c(1,NA)*" else "~~ 1*",x),
             paste(blocks[[4]],if(latent && stage<5)"~ c(0,NA)*1" else "~ 0*1"),
             if(stage>=5)"G ~ c(0,NA)*1" else "G ~ 0*1",
             if(stage>=7) eq(paste(blocks[[4]],"~~"),paste0("v",10:12),blocks[[4]]))
  paste(lines,collapse="\n")
}
evaluate <- function(d,k,cuts,stages,release=FALSE) {
  fits <- lapply(stages,function(stage) cfa(syntax(stage,k,cuts,release),data=d,estimator="WLSMV",group="site",
             parameterization="theta",ordered=paste0("x",seq_len(3*k)),group.label=sort(unique(d$site))))
  stopifnot(all(sapply(fits,lavInspect,what="converged")))
  # The constructed models reproduce all correlations exactly.
  changes <- if (cuts==1) do.call(lavTestLRT,fits) else suppressWarnings(do.call(lavTestLRT,fits))
  mean <- subset(parameterEstimates(fits[[which(stages==5)]]),lhs=="G" & op=="~1" & group==2)
  var <- subset(parameterEstimates(fits[[which(stages==5)]]),lhs=="G" & op=="~~" & group==1)
  cat(changes$Df,"\n")
  cat(sprintf("%.17g",c(sapply(fits,fitMeasures,fit.measures="chisq.scaled"),
                     changes[["Chisq diff"]][-1],mean$est,mean$se,sqrt(var$est))), "\n")
}
d <- read.csv("benchmarks/datasets/HS1939.csv")
d$site <- as.character(d$sex)
for(i in 1:9) {
  name <- paste0("x",i)
  d[[name]] <- as.integer(d[[name]]>mean(d[[name]])+((i-1)%%3-1)*.5)
}
evaluate(d,3,1,c(0,2,3,5,6,7))
signs <- as.matrix(expand.grid(rep(list(c(-1,1)), 6)))
count <- rep(8,nrow(signs))
for(i in 2:6) for(j in 1:(i-1))
  count <- count+signs[,i]*signs[,j]*(1+((i-1)%/%2==(j-1)%/%2))
outer <- sapply(1:6, function(i) {
  mask <- bitwAnd(0:7,i)
  1+(mask+mask%/%2+mask%/%4)%%2
})
items <- signs[rep(seq_len(nrow(signs)),8*count),]*outer[rep(1:8,sum(count)),]
colnames(items) <- paste0("x",1:6)
d <- rbind(data.frame(site="a",items),data.frame(site="b",items))
evaluate(d,2,3,0:7)
evaluate(d,2,3,0:7,TRUE)
"""

node = """
import { secondOrderInvariance } from './src/sem.ts'
import { rows } from './tests/datasets.ts'
import { settings, ordinalSettings, ordinalObservations } from './tests/secondOrderFixture.ts'
const items = Object.values(settings.factors).flat()
const x = rows('HS1939',['sex',...items])
const binary = x.map(([site,...v])=>({site, ...Object.fromEntries(items.map((item,i)=>{
  const mean = x.reduce((s,row)=>s+Number(row[i+1]),0)/x.length
  return [item,Number(v[i]>mean+(i%3-1)/2)]
}))}))
const exact = ordinalObservations()
function run(data, options) {
  const {invariance, pairwiseMeans:[m]} = secondOrderInvariance(data,options)
  return {df:invariance.map(t=>t.fit.df),
          values:[...invariance.map(t=>t.fit.chiSquare),
                  ...invariance.slice(1).map(t=>t.difference.chiSquare),
                  m.estimate,m.se,m.referenceSD],
          exact:[m.referenceSD,m.se,m.standardized.se,m.ci[1],m.standardized.ci[1]]}
}
console.log(JSON.stringify([
  run(binary,{...ordinalSettings,factors:settings.factors}),
  run(exact,ordinalSettings),
  run(exact,{...ordinalSettings,release:[{group:'b',item:'x2',parameter:'threshold',threshold:1}]})
]))
"""

a, b = reference(100), reference(150)
for x, y in zip(a, b):
    assert abs(x-y) <= abs(y)*mp.mpf('1e-30')
fits = json.loads(subprocess.check_output(
    ["node", "--input-type=module", "-e", node], cwd=package, text=True))
errors = [float(abs(x-y)/max(1, abs(y))) for x, y in zip(fits[1]["exact"], b)]
print("Second-order WLSMV errors (SD, raw and standardized SE and upper limit)", errors)
assert len(errors) == 5 and max(errors) <= 1e-12

lines = subprocess.check_output(
    ["Rscript", "--vanilla", "-e", r], cwd=package, text=True).splitlines()
assert len(lines) == 6
for i, fit in enumerate(fits):
    assert fit["df"] == list(map(int, lines[2*i].split()))
    reference_values = list(map(float, lines[2*i+1].split()))
    assert len(reference_values) == len(fit["values"])
    gaps = [abs(x-y) for x, y in zip(fit["values"], reference_values)]
    print(("Binary HS1939", "Quartiles", "Partial quartiles")[i],
          "second-order absolute differences from lavaan (fits, corrected tests, mean, SE and SD)", gaps)
