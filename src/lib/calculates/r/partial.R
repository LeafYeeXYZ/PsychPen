y <- as.matrix(dat[, seq_len(k)])
x <- cbind(1,as.matrix(dat[,-seq_len(k),drop=FALSE]))
fit <- lm.fit(x,y)
if (fit$rank < ncol(x)) stop("singular")
res <- fit$residuals
if (any(colSums(res^2) <= (64*.Machine$double.eps)^2 * colSums(scale(y,scale=FALSE)^2))) stop("constant")
r <- cor(res)
df <- nrow(x)-ncol(x)-1L
pairs <- t(combn(k,2,function(idx) {
  v <- min(1,max(-1,r[idx[1],idx[2]]))
  t <- v*sqrt(df/(1-v^2))
  bounds <- if(df>1) tanh(atanh(v)+c(-1,1)*qnorm(.975)/sqrt(df-1)) else c(NA,NA)
  c(idx, v, bounds, 2*pt(-abs(t),df))
}))
output <- list(correlations=r,pairs=cbind(pairs,p.adjust(pairs[,6],method=correction)))
