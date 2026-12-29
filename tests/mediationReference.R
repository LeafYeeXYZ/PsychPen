emit <- function(...) cat(sprintf("%.17g", c(...)), "\n")
B <- 150
seeds <- c(0, 17, 2026, 2147483647)
for (n in c(3, 16, 240, 32768, 32769, 65536, 65537)) for (seed in seeds) {
  set.seed(seed)
  emit(0, n, seed, sample.int(n, replace=TRUE)-1L)
}
summarize <- function(point, draws) {
  ci <- apply(draws, 1L, quantile, probs=c(.025,.975), names=FALSE)
  cbind(point,apply(draws,1L,sd),t(ci))
}
for (first in c(TRUE,FALSE)) for (c in c(0,1,3)) for (k in 1:8) {
  set.seed(3170 + k + 10*c)
  n <- 29+5*k
  x0 <- rnorm(n,8,3)
  x <- x0-mean(x0)
  w <- if (k%%2) as.numeric(seq_len(n) <= if(k==1) 5 else n/2) else as.numeric(scale(rnorm(n)))
  probes <- if (k%%2) 0:1 else c(-1.2,0,.9)
  controls <- matrix(rnorm(n*c,1), n, c)
  m <- 2 + x*.3 + x*w*.6 + rowSums(controls)*.1 + rnorm(n)
  mc <- m-mean(m)
  y <- 4 + .3*x + mc*.4 - mc*w*.7 + rowSums(controls)*.2 + rnorm(n)
  a <- if (first) cbind(1,x,w,x*w,controls) else cbind(1,x,controls)
  b <- if (first) cbind(1,x,mc,controls) else cbind(1,x,mc,w,mc*w,controls)
  table <- function(z,d) {
    fit <- summary(lm(z~d-1))
    # The formula omits the implicit intercept, so compute centered R² separately.
    cbind(fit$coefficients,1-sum(fit$residuals^2)/sum((z-mean(z))^2),fit$df[2])
  }
  estimate <- function(rows) {
    u <- lm.fit(a[rows,,drop=FALSE],m[rows])$coefficients
    v <- lm.fit(b[rows,,drop=FALSE],y[rows])$coefficients
    slope <- if(first) u[2]+u[4]*probes else v[3]+v[5]*probes
    index <- if(first) u[4]*v[3] else u[2]*v[5]
    c(index,v[2],slope,slope*if(first) v[3] else u[2])
  }
  seed <- seeds[1+(k-1)%%4]
  set.seed(seed)
  draws <- replicate(B,estimate(sample.int(n,replace=TRUE)))
  good <- complete.cases(t(draws))
  stopifnot(sum(good)>=.9*B)
  emit(1,n,seed,B,first,c,length(probes),probes,x0,m,y,w,controls,
       sum(good),t(table(m,a)),t(table(y,b)),t(summarize(estimate(seq_len(n)),draws[,good])))
}
for (serial in c(FALSE,TRUE)) for (m in 1:4) for (c in c(0,2)) for (g in 1:3) {
  set.seed(7310+m*10+c+g)
  sizes <- 20+seq_len(g)*7
  y <- m+2L
  eq <- lapply(2:y,function(j) c(if(serial||j==y) seq_len(j-1L) else 1L,y+seq_len(c)))
  from <- unlist(eq)
  to <- rep(2:y,lengths(eq))
  routes <- if (serial) {
    subsets <- lapply(1:(2^m-1),function(i) which(as.logical(intToBits(i)))+1L)
    subsets[order(lengths(subsets))]
  } else as.list(seq_len(m)+1L)
  products <- function(b) {
    mat <- matrix(0,y+c,y)
    mat[cbind(from,to)] <- b
    indirect <- vapply(routes,function(path) prod(mat[cbind(c(1L,path),c(path,y))]),0)
    c(b,indirect,sum(indirect),mat[1,y],sum(indirect)+mat[1,y])
  }
  fit <- function(z) unlist(lapply(seq_along(eq),function(j)
    lm.fit(cbind(1,z[,eq[[j]],drop=FALSE]),z[,j+1L])$coefficients[-1L]))
  groups <- lapply(sizes,function(n) {
    z <- matrix(rnorm(n*(y+c)),n,y+c)
    if (c==2) z[,1] <- as.numeric(seq_len(n)<=3)
    for(j in 2:y) z[,j] <- z[,j]+.35*z[,j-1]+.4*z[,1]
    z
  })
  seed <- seeds[m]
  set.seed(seed)
  draws <- points <- results <- list()
  attempts <- integer(g)
  for (i in seq_len(g)) {
    z <- groups[[i]]
    coef <- fit(z)
    point <- products(coef)
    s <- apply(z,2,sd)
    standardized <- products(coef*s[from]/s[to])
    d <- matrix(NA_real_,length(point),B)
    j <- 0L
    while(j<B) {
      attempts[i] <- attempts[i]+1
      b <- fit(z[sample.int(nrow(z),replace=TRUE),,drop=FALSE])
      if(anyNA(b)) next
      j <- j+1L
      d[,j] <- products(b)
    }
    points[[i]] <- point
    draws[[i]] <- d
    results[[i]] <- t(cbind(summarize(point,d),standardized))
  }
  differences <- list()
  for(i in seq_len(g)) for(j in seq_len(i-1L)) {
    tab <- summarize(points[[j]]-points[[i]],draws[[j]]-draws[[i]])
    differences <- c(differences,list(t(tab[-seq_along(from),])))
  }
  emit(2,seed,B,serial,m,c,g,sizes,unlist(groups),attempts,unlist(results),unlist(differences))
}
