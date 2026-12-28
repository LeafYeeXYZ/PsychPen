# 在 lavaan 的 scaled 统计量上反演非中心 χ² 分布。某些版本会把有效的 scaled 上界写成 0。
modelMeasures <- function(f,method) {
  stats <- lavaan::fitMeasures(f)
  keys <- c("chisq","df","pvalue","cfi","tli","rmsea","rmsea.ci.lower","rmsea.ci.upper")
  if(method!="ML") keys <- paste0(keys,".scaled")
  out <- unname(stats[c(keys,"srmr","aic","bic")])
  x <- out[1]
  df <- out[2]
  if(!is.finite(df) || df<1 || !is.finite(x) || x<0) {
    out[7:8] <- NA_real_
    return(out)
  }
  if(method!="ML" || isTRUE(out[8]<out[6]) || isTRUE(out[7]>out[6])) {
    counts <- lavaan::lavInspect(f,"nobs")
    bound <- function(prob) {
      objective <- function(ncp) pchisq(x,df,ncp=ncp)-prob
      if(objective(0)<=0) return(0)
      top <- max(10,x-df+12*sqrt(2*(df+2*x)))
      lambda <- uniroot(objective,interval=c(0,top),tol=1e-8)$root
      sqrt(lambda*length(counts)/(df*sum(counts)))
    }
    out[7:8] <- tryCatch(vapply(c(.95,.05),bound,numeric(1)),error=function(e)c(NA_real_,NA_real_))
  }
  if(isTRUE(out[7]>out[6]) || isTRUE(out[8]<out[6]))out[7:8] <- NA_real_
  out
}
