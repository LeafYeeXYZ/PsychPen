names(dat)[1] <- "outcome"
X <- model.matrix(outcome ~ .,dat)
if (qr(X)$rank < ncol(X)) stop("rank")
if(kind=="binary") {
  fit <- glm(outcome ~ ., family=binomial(), data=dat)
  p <- fitted(fit)
  if(!fit$converged || isTRUE(fit$boundary) || any(p < 1e-10 | p > 1-1e-10) || anyNA(coef(fit))) {
    output <- list(unstable=1)
  } else {
    test <- summary(fit)$coefficients
    grid <- dat[1L,-1L,drop=FALSE]
    if(nNumeric>0) grid[1,seq_len(nNumeric)] <- colMeans(dat[,1+seq_len(nNumeric),drop=FALSE])
    if(nNumeric<ncol(grid)) grid[1,(nNumeric+1):ncol(grid)] <- 0
    at <- predict(fit,newdata=grid,se.fit=TRUE)
    prob <- plogis(c(at$fit,at$fit+c(-1,1)*qnorm(.975)*at$se.fit))
    output <- list(test=cbind(1,test), prob=prob,
      likelihood=c(fit$null.deviance-fit$deviance, fit$df.null-fit$df.residual,AIC(fit),BIC(fit)),
      counts=table(factor(dat$outcome,levels=0:1),factor(as.numeric(p>=.5),levels=0:1)))
  }
} else {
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
}
