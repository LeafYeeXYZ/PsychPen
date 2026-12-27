two <- as.numeric(twoSided)
ng <- switch(kind, independent=2, anova=groups, 1)
minN <- switch(kind, regression=predictors+2, correlation=4, 2)
getPower <- function(n,e) {
  if(e==0) return(alpha)
  if(kind=="correlation"){
    t <- qt(alpha/(1+two),n-2,lower.tail=FALSE)
    z <- atanh(t/sqrt(t^2+n-2))
    mu <- atanh(e)+e/(2*(n-1))
    return(pnorm((mu-z)*sqrt(n-3))+two*pnorm((-mu-z)*sqrt(n-3)))
  }
  if(kind %in% c("anova","regression")){
    df1 <- if(kind=="anova") ng-1 else tested
    df2 <- if(kind=="anova") ng*(n-1) else n-predictors-1
    lambda <- if(kind=="anova") n*ng*e^2 else n*e
    return(pf(qf(alpha,df1,df2,lower.tail=FALSE),df1,df2,ncp=lambda,lower.tail=FALSE))
  }
  df <- ng*(n-1)
  crit <- qt(alpha/(1+two),df,lower.tail=FALSE)
  delta <- e*sqrt(n/ng)
  pt(crit,df,ncp=delta,lower.tail=FALSE)+two*pt(-crit,df,ncp=delta)
}
if (mode=="size") {
  lo <- minN-1
  hi <- minN
  while(getPower(hi,effect)<target) {
    if(hi>=1e6) stop("large")
    lo <- hi
    hi <- min(1e6,hi*2)
  }
  while(hi-lo>1){
    mid <- floor((lo+hi)/2)
    if(getPower(mid,effect)>=target) hi <- mid else lo <- mid
  }
  number <- hi
} else if(number<minN) stop("small")
if (mode=="sensitivity") {
  upper <- if(kind=="correlation") 1-1e-12 else .1
  if(kind!="correlation"){
    while(getPower(number,upper)<target && upper<1000) upper <- upper*2
  }
  effect <- uniroot(function(v) getPower(number,v)-target,c(0,upper),tol=1e-10)$root
}
output <- list(result=c(number,ng,effect,getPower(number,effect)))
