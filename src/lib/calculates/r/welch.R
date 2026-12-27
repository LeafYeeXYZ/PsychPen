g <- factor(dat[[1]])
y <- dat[[2]]
fit <- oneway.test(y ~ g, var.equal=FALSE)
m <- tapply(y,g,mean)
s <- tapply(y,g,sd)
n <- as.numeric(table(g))
k <- length(n)
v <- s^2/n
pairs <- t(combn(k,2,function(idx) {
  delta <- m[idx[1]] - m[idx[2]]
  df <- sum(v[idx])^2 / sum(v[idx]^2/(n[idx]-1))
  se <- sqrt(sum(v[idx])/2)
  q <- abs(delta)/se
  if (k==2) {
    width <- qt(.975,df)*sqrt(2)*se
    return(c(idx, delta, df, q, 2*pt(-q/sqrt(2),df),delta-width,delta+width))
  }
  if (df < 2) return(c(idx,delta,df,q,rep(NA_real_,3)))
  width <- qtukey(.95,k,df)*se
  c(idx, delta, df, q, ptukey(q,k,df,lower.tail=FALSE),delta-width,delta+width)
}))
output <- list(test=c(fit$statistic,fit$parameter,fit$p.value), groups=cbind(n,m,s),pairs=pairs)
