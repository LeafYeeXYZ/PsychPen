x <- dat[[1]] - mean(dat[[1]])
m <- dat[[2]]
mc <- m - mean(m)
y <- dat[[3]]
w <- dat[[4]]
n <- length(y)
controls <- as.matrix(dat[, -seq_len(4), drop=FALSE])
xa <- if(first) cbind(1,x,w,x*w,controls) else cbind(1,x,controls)
xb <- if(first) cbind(1,x,mc,controls) else cbind(1,x,mc,w,mc*w,controls)
model <- function(d, z) {
  f <- lm.fit(d,z)
  if(f$rank != ncol(d) || f$df.residual < 1 ||
     sum(f$residuals^2) <= (64*.Machine$double.eps)^2 * sum((z-mean(z))^2)) stop("singular")
  rss <- sum(f$residuals^2)
  se <- sqrt(diag(chol2inv(qr.R(f$qr))) * rss/f$df.residual)
  t <- f$coefficients / se
  cbind(f$coefficients,se,t,2*pt(-abs(t),f$df.residual),1-rss/sum((z-mean(z))^2),f$df.residual)
}
a <- model(xa,m)
b <- model(xb,y)
effects <- function(u,v) {
  slope <- if(first) u[2]+u[4]*probes else v[3]+v[5]*probes
  indirect <- slope*if(first) v[3] else u[2]
  index <- if(first) u[4]*v[3] else u[2]*v[5]
  c(index,v[2],slope,indirect)
}
point <- effects(a[,1],b[,1])
set.seed(seed)
boot <- vapply(seq_len(B),function(i){
  idx <- sample.int(n,n,replace=TRUE)
  u <- lm.fit(xa[idx,,drop=FALSE],m[idx])$coefficients
  v <- lm.fit(xb[idx,,drop=FALSE],y[idx])$coefficients
  if(anyNA(u)||anyNA(v)) return(rep(NA_real_,length(point)))
  effects(u,v)
},numeric(length(point)))
keep <- colSums(!is.finite(boot))==0
output <- list(n=sum(keep))
if(sum(keep)>=.9*B) {
  good <- boot[,keep,drop=FALSE]
  output$a <- a
  output$b <- b
  output$effects <- cbind(point,apply(good,1,sd),
                           t(apply(good,1,quantile,probs=c(.025,.975),names=FALSE)))
}
