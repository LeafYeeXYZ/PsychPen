names(dat)[1] <- "outcome"
X <- model.matrix(outcome ~ .,dat)
if (qr(X)$rank < ncol(X)) stop("rank")
dat$outcome <- factor(dat$outcome)
kk <- nlevels(dat$outcome)
nullLL <- sum(table(dat$outcome)*log(prop.table(table(dat$outcome))))
if(kind=="ordinal"){
  fit <- MASS::polr(outcome~.,data=dat,Hess=TRUE,method="logistic")
  b <- coef(fit)
  se <- sqrt(diag(vcov(fit)))
  test <- cbind(1,c(b,fit$zeta),se)
  df <- length(b)
} else {
  fit <- nnet::multinom(outcome~.,data=dat,trace=FALSE, Hess=TRUE, maxit=500,MaxNWts=5000)
  sm <- summary(fit)
  test <- cbind(rep(seq_len(kk-1L),each=ncol(X)),c(t(sm$coefficients)),c(t(sm$standard.errors)))
  df <- (kk-1)*ncol(X)
}
if(fit$convergence!=0 || any(!is.finite(test)) || any(test[,3]<=0) ||
   any(test[,3]>1e5) || min(fitted(fit))<1e-12 || qr(fit$Hessian)$rank<nrow(fit$Hessian)){
  output <- list(unstable=1)
} else {
  z <- test[,2]/test[,3]
  output <- list(test=cbind(test,z,2*pnorm(-abs(z))),
                 likelihood=c(2*(as.numeric(logLik(fit))-nullLL),df,AIC(fit),BIC(fit)))
}
