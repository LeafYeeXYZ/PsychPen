y <- as.matrix(dat)
k <- ncol(y)
n <- nrow(y)
res <- sweep(y, 2L, colMeans(y))
s <- crossprod(res - rowMeans(res))
gg <- min(1, max(1/(k-1), sum(diag(s))^2 / ((k-1) * sum(s^2))))
hf <- (n*(k-1)*gg-2)/((k-1)*(n-1-(k-1)*gg))
if (!is.finite(hf) || hf < gg) hf <- NA_real_ else hf <- min(1, hf)
w <- if (n < k || qr(s)$rank < k-1) c(NA, NA) else tryCatch({
  test <- mauchly.test(lm(y ~ 1), X = ~1)
  c(test$statistic, test$p.value)
}, error=function(e) c(NA, NA))
adjust <- function(e) {
  df <- e * (k-1) * c(1, n-1)
  c(e, df, pf(fValue,df[1],df[2],lower.tail=FALSE))
}
diffs <- t(combn(k, 2, function(idx) {
  delta <- y[,idx[1]]-y[,idx[2]]
  se <- sd(delta)/sqrt(n)
  t <- if(se>0) mean(delta)/se else NA_real_
  c(idx, mean(delta), se, t, 2*pt(-abs(t),n-1))
}))
output <- list(test=w, eps=rbind(adjust(gg),adjust(hf)),
               pairs=cbind(diffs,p.adjust(diffs[,6],"holm")))
