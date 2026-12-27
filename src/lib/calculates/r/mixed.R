# 输入列依次为结果、聚类编号、随机斜率、时间、固定效应设计矩阵。
names(dat)[1:4] <- c("y", "id", "slope", "visit")
dat$id <- factor(dat$id)
p <- ncol(dat) - 4L
fixed <- if (p) reformulate(names(dat)[-(1:4)], response = "y") else y ~ 1
random <- if (hasSlope) ~ slope | id else ~ 1 | id
structureAR <- if (ar1) nlme::corAR1(form = ~ visit | id) else NULL
estimate <- function() {
  X <- model.matrix(fixed, dat)
  if (qr(X)$rank < ncol(X)) return(list(problem = 1))
  if (sd(qr.resid(qr(X), dat$y)) < 1e-10 * sd(dat$y)) return(list(problem = 2))
  ctrl <- nlme::lmeControl(msMaxIter = 150, maxIter = 100)
  base <- nlme::lme(y ~ 1, data = dat, random = ~ 1 | id, method = estimator, control = ctrl)
  fit <- if (!p && !hasSlope && !ar1) base else
    nlme::lme(fixed, data = dat, random = random, correlation = structureAR,
              method = estimator, control = ctrl)
  tt <- summary(fit)$tTable
  if (any(!is.finite(tt)) || any(tt[,3] <= 0)) return(list(problem = 3))
  half <- qt(.975, tt[,3]) * tt[,2]
  G <- as.matrix(fit$modelStruct$reStruct[[1]]) * fit$sigma^2
  G0 <- as.matrix(base$modelStruct$reStruct[[1]])[1,1] * base$sigma^2
  slopeVar <- if (hasSlope) G[2,2] else NA_real_
  covar <- if (hasSlope) G[1,2] else NA_real_
  rho <- if (ar1) as.numeric(coef(fit$modelStruct$corStruct, unconstrained = FALSE)) else NA_real_
  resid <- residuals(fit, type = "normalized")
  result <- list(
    baseline = c(G0, base$sigma^2, G0/(G0 + base$sigma^2)),
    components = c(G[1,1], fit$sigma^2, slopeVar, covar, covar/sqrt(G[1,1]*slopeVar), rho),
    fixed = cbind(tt, tt[,1] - half, tt[,1] + half),
    fit = c(logLik(fit), AIC(fit), BIC(fit), sum(abs(resid) > 3), max(abs(resid)),
            is.character(fit$apVar), var(dat$y))
  )
  if (p) {
    # 同一因素的虚拟变量（或交互项）一起检验。不同误差层的项不混用自由度。
    result$tests <- do.call(rbind, lapply(unique(blocks), function(block) {
      idx <- which(blocks == block) + 1L
      if (length(unique(tt[idx,3])) != 1L) return(c(length(idx), NA, NA, NA))
      L <- diag(p + 1L)[idx,,drop = FALSE]
      as.numeric(as.matrix(anova(fit, L = L)))
    }))
  }
  if (draw) {
    grid <- matrix(predictions, ncol = p + 1L, byrow = TRUE)
    V <- vcov(fit)
    if (estimator == "ML") V <- V * nrow(dat) / (nrow(dat) - ncol(grid))
    result$means <- cbind(as.vector(grid %*% tt[,1]),
                          sqrt(pmax(0, rowSums((grid %*% V) * grid))))
  }
  result
}
output <- estimate()
