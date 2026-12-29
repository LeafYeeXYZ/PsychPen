# 使用 glm 的默认拟合和 predict 及独立的概率阈值分类。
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
  # 再从收敛点拟合，更新 glm 用于标准误的前一轮工作权重。默认值另存。
  refined <- fit
  for (i in 1:2) {
    refined <- glm(d~.,data=x,family=binomial(),start=coef(refined),
                   control=glm.control(epsilon=1e-14))
    stopifnot(refined$converged)
  }
  counts <- function(pred) table(factor(d,levels=0:1),factor(pred,levels=c(FALSE,TRUE)))
  # 纯分类预测时，逐组样本比例是精确的拟合概率，单独记录浮点平局与原表的差异。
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
pr <- read.csv("public/practice.csv")
check(pr$再次达标,pr[c("前测","动机")],2)
check(1-pr$再次达标,cbind(pr[c("前测","动机")],model.matrix(~年级,pr)[,-1]),2)
