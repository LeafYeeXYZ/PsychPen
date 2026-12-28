# 直接拟合 nlme，覆盖不平衡、间断随访、负序列相关、单次观测与分块检验。
suppressPackageStartupMessages(library(nlme))
ctrl <- lmeControl(msMaxIter=300, maxIter=150, tolerance=1e-9, msMaxEval=800)
cases <- list()
fitCase <- function(d, f, block, method, random, ar, label) {
  base <- lme(y~1, data=d, random=~1|id, method=method, control=ctrl)
  fit <- lme(f, data=d, random=if(random) ~t|id else ~1|id, method=method,
             correlation=if(ar) corAR1(form=~t|id) else NULL, control=ctrl)
  X <- model.matrix(f,d)
  k <- ncol(X)
  tt <- summary(fit)$tTable
  half <- qt(.975, tt[,3])*tt[,2]
  G <- as.matrix(fit$modelStruct$reStruct[[1]])*fit$sigma^2
  G0 <- as.matrix(base$modelStruct$reStruct[[1]])[1,1]*base$sigma^2
  rho <- if(ar) as.numeric(coef(fit$modelStruct$corStruct,unconstrained=FALSE)) else NA_real_
  res <- residuals(fit,type="normalized")
  V <- vcov(fit)
  if(method=="ML") V <- V*nrow(d)/(nrow(d)-k)
  grid <- X[seq_len(6),,drop=FALSE]
  tests <- do.call(rbind,lapply(unique(block),function(b) {
    idx <- which(block==b)+1L
    L <- diag(k)[idx,,drop=FALSE]
    as.numeric(as.matrix(anova(fit,L=L)))
  }))
  out <- list(baseline=c(G0,base$sigma^2,G0/(G0+base$sigma^2)),
    components=c(G[1,1],fit$sigma^2,if(random) c(G[2,2],G[1,2],cov2cor(G)[1,2]) else rep(NA_real_,3),rho),
    fixed=cbind(tt,tt[,1]-half,tt[,1]+half),
    diagnostics=c(logLik(fit),AIC(fit),BIC(fit),sum(abs(res)>3),max(abs(res)),var(d$y)),
    means=cbind(as.vector(grid%*%tt[,1]),sqrt(rowSums((grid%*%V)*grid))),
    tests=if(is.null(tests)) list() else tests)
  list(label=label, method=method, slope=random, ar=ar,
       cols=t(cbind(d$y,as.integer(d$id)-1L,d$t,X[,-1,drop=FALSE])),
       blocks=as.list(block),predictions=as.vector(t(grid)),ref=out)
}
m <- read.csv("public/mixed.csv", fileEncoding="UTF-8")
names(m) <- c("id","t","g","x","y","z")
m$id <- factor(m$id)
m$g <- factor(m$g,levels=c("对照组","训练组"))
m$a <- m$x-ave(m$x,m$id)
m$b <- ave(m$x,m$id)-mean(m$x)
m$c <- m$z-mean(m$z)
for(method in c("ML","REML")) {
  cases[[length(cases)+1]] <- fitCase(m,y~1,numeric(),method,FALSE,FALSE,"null")
  cases[[length(cases)+1]] <- fitCase(m,y~a+b+c+a:c,1:4,method,FALSE,FALSE,"hlm")
  cases[[length(cases)+1]] <- fitCase(m,y~factor(t)*g+x,rep(1:4,c(4,1,1,4)),method,FALSE,TRUE,"factor")
  cases[[length(cases)+1]] <- fitCase(m,y~t*g+x,1:4,method,TRUE,FALSE,"slope")
}
set.seed(7101)
for(scenario in 1:3) {
  d <- do.call(rbind,lapply(1:64,function(i) {
    t <- 0:7
    a <- rnorm(1,sd=1.2)
    b <- rnorm(1,sd=.35)+.08*a
    u <- rnorm(length(t))
    r <- c(.33,-.4,.12)[scenario]
    for(j in 2:length(t)) u[j]<-r*u[j-1]+sqrt(1-r*r)*u[j]
    x <- rnorm(length(t))
    y <- 5+.15*x+1.3*(i%%3)+(.4+.12*(i%%3))*t+a+b*t+u
    keep <- if(i%%15==0) 1 else sort(sample(1:8,sample(4:8,1)))
    data.frame(id=i,t=t,g=i%%3,x=x,y=y)[keep,]
  }))
  d$id <- factor(d$id)
  d$g <- factor(d$g)
  for(method in c("ML","REML"))for(random in c(TRUE,FALSE))for(ar in c(TRUE,FALSE))
    cases[[length(cases)+1]] <- fitCase(d,y~t*g+x,rep(1:4,c(1,2,1,2)),method,random,ar,paste("unbalanced",scenario))
}
cat(jsonlite::toJSON(cases,auto_unbox=TRUE,digits=NA,na="null"))
