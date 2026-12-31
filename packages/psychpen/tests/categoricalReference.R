# Use complex-step derivatives of the score on the original scale to check
# the observed information independently of the standardized block Hessian.
emit <- function(...) cat(sprintf("%.17g", c(...)), "\n")
check <- function(d,x,ordered) {
  x <- as.matrix(x)
  n <- nrow(x)
  p <- ncol(x)
  colnames(x) <- paste0("x",seq_len(p))
  y <- factor(d)
  k <- nlevels(y)
  stopifnot(identical(unname(as.integer(y)-1L), as.integer(d)))
  dat <- data.frame(y,x)
  if (ordered) {
    fit <- MASS::polr(y~.,data=dat,method="logistic",Hess=TRUE,control=list(reltol=1e-14,maxit=1000))
    beta <- c(coef(fit),fit$zeta)
    X <- x
    score <- function(b,loglik=FALSE){
      z <- c(-Inf,b[-seq_len(p)],Inf)
      eta <- drop(X%*%b[seq_len(p)])
      hi <- 1/(1+exp(eta-z[d+2]))
      lo <- 1/(1+exp(eta-z[d+1]))
      prob <- hi-lo
      if(loglik) return(sum(log(prob)))
      u <- hi*(1-hi)/prob
      v <- lo*(1-lo)/prob
      cuts <- sapply(1:(k-1), function(j) sum(u[d==j-1])-sum(v[d==j]))
      c(crossprod(X,v-u),cuts)
    }
  } else {
    fit <- nnet::multinom(y~.,data=dat,Hess=TRUE,trace=FALSE,reltol=1e-14,maxit=1000,MaxNWts=5000)
    beta <- c(t(coef(fit)))
    X <- cbind(1,x)
    observed <- model.matrix(~0+y)
    score <- function(b,loglik=FALSE){
      weights <- cbind(1,exp(X%*%matrix(b,p+1)))
      prob <- weights/rowSums(weights)
      if(loglik) return(sum(log(prob[observed==1])))
      c(crossprod(X,(observed-prob)[,-1]))
    }
  }
  stopifnot(fit$convergence==0,all(is.finite(beta)))
  H <- function(b) -sapply(seq_along(b),function(i){
    t <- b
    t[i] <- t[i]+1e-18i
    Im(score(t))/1e-18
  })
  b <- beta
  for(i in 1:3) b <- b+solve(H(b),score(b))
  info <- H(b)
  se <- sqrt(diag(solve(info)))
  ll <- score(b,TRUE)
  stopifnot(max(abs(score(b)))<1e-7, max(abs(info-t(info)))<1e-7,
            abs(ll-as.numeric(logLik(fit)))<1e-6)
  z <- b/se
  null <- sum(table(y)*log(prop.table(table(y))))
  df <- attr(logLik(fit),"df")-k+1
  if(!ordered){
    base <- nnet::multinom(y~1,data=dat,trace=FALSE,reltol=1e-14)
    lr <- anova(base,fit)
    names(lr) <- trimws(names(lr))
    stopifnot(length(lr$Df)==2,lr$Df[2]==df, abs(as.numeric(logLik(base))-null)<1e-7,
      abs(lr[["Pr(Chi)"]][2]-pchisq(2*(ll-null),df,lower.tail=FALSE))<1e-7)
  }
  emit(n,p,k,as.integer(ordered),d,x,t(cbind(b,se,z,2*pnorm(-abs(z)))),
    2*(ll-null),df,-2*ll+2*length(b),-2*ll+log(n)*length(b),
    beta,sqrt(diag(vcov(fit))))
}
set.seed(319)
for(ordered in c(TRUE,FALSE)) for(n in c(180,413,1080)) for(k in c(3,4,6,9)) for(i in 1:4){
  x <- matrix(rnorm(n*i),n,i)
  if(i==1) x <- matrix(sample(rep(0:1,length.out=n)),ncol=1)
  if(i==2) x[,2] <- x[,2]*3+5
  if(i==3) x[,3] <- sample(rep(0:1,length.out=n))
  if(i==4) x[,4] <- x[,2]+.25*x[,4]
  z <- drop(scale(x)%*%seq(-.24,.34,length.out=i))
  if(ordered) d <- findInterval(z+rlogis(n),qlogis((1:(k-1))/k))
  else {
    w <- exp(outer(z,seq(-.65,.65,length.out=k)))
    d <- apply(w,1,function(v)sample.int(k,1,prob=v)-1L)
  }
  check(d,x,ordered)
}
bfi <- na.omit(read.csv("benchmarks/datasets/bfi.csv")[c("education","age","N1")])
check(bfi$education-1,bfi[c("age","N1")],TRUE)
neuro <- read.csv("benchmarks/datasets/NeuroCog.csv")
check(as.integer(factor(neuro$Dx))-1,neuro[c("Age","Memory")],FALSE)
