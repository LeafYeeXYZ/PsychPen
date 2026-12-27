g <- factor(dat[[1]])
k <- nlevels(g)
y <- dat[[2]]
x <- scale(as.matrix(dat[,-(1:2),drop=FALSE]), scale=FALSE)
fit <- lm(y ~ g + x)
if (fit$rank != ncol(model.matrix(fit)) || fit$df.residual < 1 || !is.finite(summary(fit)$sigma) ||
    sum(resid(fit)^2) <= (64*.Machine$double.eps)^2 * sum((y-mean(y))^2)) stop("singular")
test <- function(m0,m1) {
  a <- anova(m0,m1)
  c(a$Df[2],a$Res.Df[2],a$F[2],a[2,6],a[2,4]/(a[2,4]+a$RSS[2]))
}
main <- test(lm(y ~ x),fit)
full <- lm(y ~ g*x)
ok <- full$rank==ncol(model.matrix(full)) && full$df.residual>0 &&
      sum(resid(full)^2) > (64*.Machine$double.eps)^2 * sum((y-mean(y))^2)
slope <- if (ok) test(fit,full) else rep(NA_real_,5)
design <- cbind(model.matrix(~factor(seq_len(k))),matrix(0,k,ncol(x)))
est <- as.numeric(design %*% coef(fit))
covs <- design %*% vcov(fit) %*% t(design)
se <- sqrt(diag(covs))
margin <- qt(.975, fit$df.residual)*se
pairs <- t(combn(k,2,function(idx){
 d <- est[idx[1]] - est[idx[2]]
 s <- sqrt(sum(diag(covs)[idx])-2*covs[idx[1],idx[2]])
 w <- qt(.975,fit$df.residual)*s
 c(idx,d,s,d-w,d+w,2*pt(-abs(d/s),fit$df.residual))
}))
output <- list(test=rbind(main,slope),
  means=cbind(table(g),tapply(y,g,mean),est,se,est-margin,est+margin),
  pairs=cbind(pairs,p.adjust(pairs[,7],method=correction)))
if (ok && ncol(x)==1) {
  lower <- max(tapply(x[,1],g,min))
  upper <- min(tapply(x[,1],g,max))
  if(lower < upper){
    probes <- seq(lower,upper,length.out=3)
    simple <- do.call(rbind,lapply(probes, function(p) {
      design <- model.matrix(~g*x, data.frame(g=levels(g),x=p))
      e <- as.numeric(design %*% coef(full))
      v <- design %*% vcov(full) %*% t(design)
      t(combn(k,2,function(idx){
        d <- e[idx[1]]-e[idx[2]]
        s <- sqrt(sum(diag(v)[idx])-2*v[idx[1],idx[2]])
        w <- qt(.975,full$df.residual)*s
        c(p+mean(dat[[3]]),idx,d,d-w,d+w,2*pt(-abs(d/s),full$df.residual))
      }))
    }))
    output$simple <- cbind(simple,p.adjust(simple[,7],method=correction))
  }
}
