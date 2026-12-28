// 在项目根目录运行 node tests/rankReference.ts，用 R 4.6 的精确分布核对并列秩。
import { execFileSync } from 'node:child_process'

import { rankComparison, rankSummary } from '../packages/psychpen/src/core/nonparam/rankTests.ts'

const reference = execFileSync('Rscript', ['--vanilla', '-'], {
  encoding: 'utf8',
  maxBuffer: 8 * 1024 ** 2,
  input: `
    stopifnot(getRversion() >= "4.6.0")
    set.seed(315)
    emit <- function(...) cat(sprintf("%.17g",c(...)), "\n")
    pair <- function(a,b,paired) {
      if(paired) {
        d <- signif(a-b,12)
        z <- sum(d==0)
        d <- d[d!=0]
        s <- abs(d)
        exact <- length(d)<50
        denom <- length(d)*(length(d)+1)/2
      } else {
        s <- c(a,b)
        z <- 0
        exact <- max(length(a),length(b))<50
        denom <- length(a)*length(b)
      }
      tied <- sum(duplicated(s)|duplicated(s,fromLast=TRUE))
      if(!denom || (!paired && length(unique(s))==1))return(c(NA,rep(NA,3),NA,z,tied,exact))
      tests <- lapply(c("two.sided","less","greater"), function(alt) {
        if(paired)wilcox.test(d,alternative=alt,exact=exact,digits.rank=Inf)
        else wilcox.test(a,b,alternative=alt,exact=exact,digits.rank=Inf)
      })
      stat <- tests[[1]]$statistic
      c(stat,sapply(tests,function(t)t$p.value),2*stat/denom-1,z,tied,exact)
    }
    sampleData <- function(n,i) {
     x <- rnorm(n)
     switch(as.character(i%%4),"0"=x,"1"=round(x),"2"=round(x,1),"3"=sample(0:1,n,TRUE))
    }
    for(n in c(2,3,5,9,15,24,39,48,49,50,51,130))for(i in 1:8)for(paired in c(FALSE,TRUE)){
      a <- sampleData(n,i)
      b <- sampleData(if(paired||i<=4)n else sample(c(1,5,12,49,50),1),i)
      emit(1+paired,n,length(b),pair(a,b,paired),a,b)
    }
    for(k in c(3,4,5,8,12))for(n in c(4,11,32,57))for(i in 1:4)for(paired in c(FALSE,TRUE)){
     x <- matrix(sampleData(n*k,i),n,k)
     if(paired) {
       t <- friedman.test(x)
       means <- colMeans(t(apply(x,1,rank)))
     } else {
       t <- kruskal.test(as.list(data.frame(x)))
       means <- colMeans(matrix(rank(x),n,k))
     }
     emit(3+paired,n,k,t$statistic,t$p.value,means,x)
    }
  `,
})

const max = { statistic: 0, p: 0, effect: 0, omnibus: 0, meanRank: 0 }
const counts = { pairs: 0, exact: 0, normal: 0, undefined: 0, omnibus: 0 }
function check(key: keyof typeof max, value: number, expected: number) {
  if (Number.isNaN(value) && Number.isNaN(expected)) return
  const diff = Math.abs(value - expected)
  if (!(diff < 1e-9)) throw new Error([key, value, expected, JSON.stringify(counts)].join(' '))
  max[key] = Math.max(max[key], diff)
}

for (const line of reference.trim().split(/\r?\n/)) {
  const [kind, n, k, ...data] = line.trim().split(/\s+/).map(Number)
  const paired = kind % 2 === 0
  if (kind <= 2) {
    const [stat, p, less, greater, effect, zero, tied, exact, ...values] = data
    const a = values.slice(0, n),
      b = values.slice(n)
    if (b.length !== k) throw new Error('样本长度变化')
    const result = rankComparison(paired)(a, b)
    check('statistic', result.statistic, stat)
    check('effect', result.effect, effect)
    check('p', result.p, p)
    check('p', rankComparison(paired, 'less')(a, b).p, less)
    check('p', rankComparison(paired, 'greater')(a, b).p, greater)
    if (result.tied !== tied || result.zero !== zero || Number(result.exact) !== exact)
      throw new Error('并列、零差或精确分布选择不符')
    counts.pairs++
    if (!Number.isFinite(p)) counts.undefined++
    else if (exact) counts.exact++
    else counts.normal++
  } else {
    const [stat, p, ...values] = data
    const samples = Array.from({ length: k }, (_, i) => values.slice(k + n * i, k + n * (i + 1)))
    const result = rankSummary(samples, paired)
    check('omnibus', result.statistic, stat)
    check('p', result.p, p)
    result.meanRanks.forEach((v, i) => check('meanRank', v, values[i]))
    counts.omnibus++
  }
}
console.log({ counts, max })
if (counts.pairs !== 192 || counts.omnibus !== 160) throw new Error('秩检验对照数量不符')
