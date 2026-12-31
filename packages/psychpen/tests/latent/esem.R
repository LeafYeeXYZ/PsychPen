suppressPackageStartupMessages(library(lavaan))
set.seed(1)
estimates <- lapply(2:3, function(k) {
  L <- if (k == 2) {
    matrix(c(8,1, 7,0, 6,-1, 7,2, 1,5, 0,6, -1,5, 2,6, 4,-3), ncol=2, byrow=TRUE)/8
  } else {
    matrix(c(8,5,0, 5,6,0, 6,4,0, 4,7,0, 6,0,4, 5,0,5, 7,0,3, 3,0,4, 4,-3,5),
           ncol=3, byrow=TRUE)/8
  }
  codes <- c(1,2,3,4,8,12,16,32,48,64,85,106)
  x <- sapply(codes[seq_len(k+9)], function(mask) {
    vapply(bitwAnd(0:511,mask), function(v) (-1)^sum(as.numeric(intToBits(v))), numeric(1))
  })
  data <- as.data.frame(x %*% t(cbind(L, diag(9))))
  names(data) <- c(letters[1:8], "y")
  model <- paste0(paste0('efa("block")*F',1:k,collapse=" + "), ' =~ a+b+c+d+e+f+g+h\ny ~ ',
                  paste0("F", 1:k, collapse=" + "))
  lapply(c("ML", "MLR"), function(estimator) {
    fit <- sem(model, data=data, estimator=estimator,
               rotation=if (k==2) "varimax" else "biquartimin",
               rotation.args=list(orthogonal=TRUE, row.weights="kaiser", std.ov=FALSE))
    stopifnot(lavInspect(fit, "converged"), fitMeasures(fit, "df") == if (k==2) 19 else 12)
    pars <- parameterEstimates(fit)
    free <- pars$op %in% c("=~", "~") | (pars$op=="~~" & pars$lhs %in% names(data))
    list(pars$est[free], pars$se[free])
  })
})
cat(jsonlite::toJSON(estimates, digits=16))
