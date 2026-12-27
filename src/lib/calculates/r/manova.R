g <- factor(dat[[1]])
y <- as.matrix(dat[,2:(k+1)])
if (ncol(dat)>k+1){
 x <- as.matrix(dat[,-seq_len(k+1),drop=FALSE])
 fit <- manova(y ~ x + g)
} else fit <- manova(y ~ g)
if (fit$rank!=ncol(model.matrix(fit)) || fit$df.residual < k) stop("singular")
mult <- t(vapply(c("Pillai","Wilks","Hotelling-Lawley","Roy"), function(method)
  as.numeric(summary(fit,test=method)$stats["g",2:6]),numeric(5)))
uni <- t(vapply(summary.aov(fit),function(a) c(a["g",1],a["Residuals",1],a["g",4],a["g",5],
 a["g",2]/(a["g",2]+a["Residuals",2])),numeric(5)))
output <- list(mult=mult,uni=cbind(uni,p.adjust(uni[,4],"holm")))
