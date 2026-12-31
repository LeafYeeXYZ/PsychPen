emit <- function(...) cat(sprintf("%.17g", c(...)), "\n")
check <- function(d,x,numeric) {
  x <- as.data.frame(x)
  names(x) <- paste0("x",seq_along(x))
  fit <- glm(d~.,data=x, family=binomial())
  p <- fitted(fit)
  if(!fit$converged || any(abs(p-.5)>.5-1e-10) || anyNA(coef(fit))) stop("unstable")
  grid <- x[1,,drop=FALSE]
  grid[1,] <- 0
  for(j in seq_len(numeric)) grid[1,j] <- mean(x[[j]])
  values <- function(model) {
    at <- predict(model,newdata=grid,se.fit=TRUE)
    prob <- plogis(c(at$fit,at$fit+c(-1,1)*qnorm(.975)*at$se.fit))
    c(t(summary(model)$coefficients),model$null.deviance-model$deviance,
      model$df.null-model$df.residual,AIC(model),BIC(model),prob)
  }
  # Refit at convergence to update the working weights used by glm for standard errors.
  refined <- fit
  for (i in 1:2) {
    refined <- glm(d~.,data=x,family=binomial(),start=coef(refined),
                   control=glm.control(epsilon=1e-14))
    stopifnot(refined$converged)
  }
  counts <- function(pred) table(factor(d,levels=0:1),factor(pred,levels=c(FALSE,TRUE)))
  # For categorical predictors, exact group proportions resolve rounding ties at 0.5.
  decision <- if(numeric==0) ave(d,interaction(x),FUN=mean)>=.5 else p>=.5
  if(any(decision!=(p>=.5) & abs(p-.5)>1e-12)) stop("classification mismatch")
  emit(nrow(x),ncol(x),numeric,d,as.matrix(x),values(fit),values(refined),
       t(counts(decision)),t(counts(p>=.5)))
}
set.seed(318)
for(n in c(80,221,1200)) for(p in c(0,1,3,6)) for(k in c(1,2,4)) for(i in 1:4) {
  if (p==0 && k==1) next
  x <- matrix(rnorm(n*p),n,p)
  if(p>0) {
    if(i==2) x[,1] <- x[,1]*.0001
    if(i==3) x[,1] <- x[,1]*100+500
    if(i==4 && p>=3) x[,3] <- x[,1] + .02*x[,3]
  }
  g <- sample(rep(1:k,length.out=n))
  if(k>1) x <- cbind(x,model.matrix(~factor(g))[, -1,drop=FALSE])
  z <- as.vector(scale(x)%*%seq(-.35,.4,length.out=ncol(x)))
  event <- rbinom(n,1,plogis(z-.2))
  check(if(i%%2==0) 1-event else event,x,p)
}
neuro <- read.csv("benchmarks/datasets/NeuroCog.csv")
predictors <- neuro[c("Age","Memory")]
check(as.integer(neuro$Sex=="Male"),predictors,2)
check(as.integer(neuro$Sex=="Female"),cbind(predictors,model.matrix(~Dx,neuro)[,-1]),2)
