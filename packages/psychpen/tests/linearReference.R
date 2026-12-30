set.seed(316)
options(contrasts = c("contr.sum", "contr.poly"))
emit <- function(...) cat(sprintf("%.17g", c(...)), "\n")
effect <- function(ss, d1, error, d2, eps = 1) {
  f <- (ss/d1)/(error/d2)
  c(ss, d1, d2, error/d2, f, pf(f,d1,d2,lower.tail=FALSE), ss/(ss+error),
    eps, pf(f,d1*eps,d2*eps,lower.tail=FALSE))
}
comparisons <- function(y, mse, df, paired = FALSE) {
  combn(seq_along(y),2,function(ij) {
    x <- y[[ij[1]]]
    z <- y[[ij[2]]]
    if (paired) {
      fit <- t.test(x,z,paired=TRUE)
      return(c(fit$estimate,fit$stderr,fit$parameter,fit$statistic,fit$p.value))
    }
    diff <- mean(x)-mean(z)
    se <- sqrt(mse*(1/length(x)+1/length(z)))
    c(diff,se,df,diff/se,2*pt(-abs(diff/se),df))
  })
}
simple <- function(y,g,error,df) {
  ss <- anova(lm(y~g))[1,2]
  c(effect(ss,nlevels(g)-1,error,df),comparisons(split(y,g),error/df,df))
}
for (a in 2:5) for (b in 2:5) for (i in 1:4) {
  counts <- if(i==1) rep(5,a*b) else sample(1:16,a*b,replace=TRUE)
  n <- sum(counts)
  g <- factor(rep(rep(1:a,each=b),counts))
  h <- factor(rep(rep(1:b,a),counts))
  y <- rnorm(n)+as.numeric(g)/4+as.numeric(h)/8
  fit <- lm(y~g*h)
  d <- drop1(fit,scope=~.)
  error <- deviance(fit)
  df <- df.residual(fit)
  main <- sapply(2:4,function(j) effect(d[j,2],d[j,1],error,df))
  atA <- lapply(1:a,function(j) simple(y[g==j],h[g==j],error,df))
  atB <- lapply(1:b,function(j) simple(y[h==j],g[h==j],error,df))
  emit(1,n,a,b,0,counts,y,main,unlist(atA),unlist(atB))
}

gg <- function(res) {
  if (NCOL(res) == 1L) return(1)
  e <- crossprod(res)
  sum(diag(e))^2 / (ncol(res)*sum(e^2))
}
for (a in 2:5) for (b in c(2:6,9)) for (i in 1:3) {
  counts <- if(i==1) rep(10,a) else sample(5:20,a,replace=TRUE)
  n <- sum(counts)
  g <- factor(rep(1:a,counts))
  y <- matrix(rnorm(n*b),n,b) + rnorm(n)
  y[,1] <- y[,1]*i + as.numeric(g)/4
  basis <- contr.helmert(b)
  z <- y %*% sweep(basis,2,sqrt(colSums(basis^2)),"/")
  design <- model.matrix(~g)
  res <- lm.fit(design,z)$residuals
  error <- sum(res^2)
  df <- (n-a)*(b-1)
  eps <- gg(res)
  between <- anova(lm(I(rowMeans(y)*sqrt(b))~g))
  # In Helmert coordinates, omit the intercept to test time or the group terms
  # to test the interaction between time and group.
  nested <- function(drop,d1) {
    reduced <- lm.fit(design[, -drop, drop=FALSE], z)
    effect(sum(reduced$residuals^2)-error,d1,error,df,eps)
  }
  main <- c(effect(between[1,2],a-1,between[2,2],n-a),
            nested(1,b-1), nested(2:a,(a-1)*(b-1)))
  sphere <- if (b>2) {
    w <- mauchly.test(lm(y~g),X=~1)
    c(w$statistic,w$p.value,eps)
  }
  atA <- lapply(1:a,function(j) {
    v <- z[g==j,,drop=FALSE]
    e <- scale(v,scale=FALSE)
    c(effect(sum(v^2)-sum(e^2),b-1,sum(e^2),(counts[j]-1)*(b-1),gg(e)),
      comparisons(as.data.frame(y[g==j,]),0,0,TRUE))
  })
  atB <- lapply(1:b,function(j) simple(y[,j],g,deviance(lm(y[,j]~g)),n-a))
  emit(2,n,a,b,0,as.numeric(g)-1,y,main,sphere,unlist(atA),unlist(atB))
}

test <- function(reduced, full) {
  ref <- anova(reduced,full)
  c(ref[2,3],ref[2,1],ref[2,5],ref[2,6],ref[2,4]/ref[1,2])
}
for (a in c(2,3,5,8)) for (c in c(1,2,4)) for (i in 1:6) {
  g <- factor(rep(1:a,sample(10:24,a,replace=TRUE)))
  n <- length(g)
  x <- matrix(rnorm(n*c),n,c)
  x[,1] <- x[,1] + as.numeric(g)/8
  y <- rnorm(n) + rowSums(x) + as.numeric(g)*(1+x[,1])/8
  common <- lm(y~g+x)
  full <- lm(y~g*x)
  grid <- model.matrix(~g+x, list(g=factor(1:a),x=matrix(rep(colMeans(x),each=a),a,c)))
  estimate <- as.vector(grid %*% coef(common))
  se <- sqrt(diag(grid %*% vcov(common) %*% t(grid)))
  width <- qt(.975,df.residual(common))*se
  pairs <- function(fit,mm) combn(a,2,function(ij) {
    v <- mm[ij[1],] - mm[ij[2],]
    d <- sum(v*coef(fit))
    s <- sqrt(v %*% vcov(fit) %*% v)
    w <- qt(.975,df.residual(fit))*s
    c(d,s,d-w,d+w,2*pt(-abs(d/s),df.residual(fit)))
  })
  probes <- NULL
  if(c==1) {
    lo <- max(tapply(x[,1],g,min))
    hi <- min(tapply(x[,1],g,max))
    if(lo < hi) for (point in seq(lo,hi,length.out=3)) {
      mm <- model.matrix(~g*x, list(g=factor(1:a),x=rep(point,a)))
      probes <- c(probes, point, pairs(full,mm))
    }
  }
  emit(3,n,a,1,c,as.numeric(g)-1,x,y,test(lm(y~x),common),test(common,full),
       rbind(table(g),tapply(y,g,mean),estimate,se,estimate-width,estimate+width),
       pairs(common,grid),probes)
}

for (a in c(2,3,4,6,9)) for (b in c(2:4,7,12)) for (c in c(0,1,3)) for (i in 1:2) {
  g <- factor(rep(1:a,sample(10:22,a,replace=TRUE)))
  n <- length(g)
  x <- matrix(rnorm(n*c),n,c)
  y <- matrix(rnorm(n*b),n,b)+rowSums(x)/5+rnorm(n)
  y[,1] <- y[,1]*i + as.numeric(g)/4
  fit <- if(c) manova(y~x+g) else manova(y~g)
  mult <- sapply(c("Pillai","Wilks","Hotelling-Lawley","Roy"),function(method)
    summary(fit,test=method)$stats["g",2:6])
  uni <- sapply(summary.aov(fit),function(tab)
    c(tab["g",1],tab["Residuals",1],tab["g",4],tab["g",5],tab["g",2]/sum(tab[c("g","Residuals"),2])))
  emit(4,n,a,b,c,as.numeric(g)-1,x,y,mult,uni)
}
