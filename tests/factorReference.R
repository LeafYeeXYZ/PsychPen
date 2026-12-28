# 本地 R 参考，浏览器不依赖 R。对照旧版 psych 调用和模拟分布。
options(mc.cores = 1L, warn = -1)
suppressPackageStartupMessages(library(psych))
suppressPackageStartupMessages(library(GPArotation))
sets <- list(read.csv("public/practice.csv")[17:24], read.csv("public/demo.csv")[10:18])
cases <- reliability <- icc <- list()
for (dat in sets) {
  n <- nrow(dat)
  p <- ncol(dat)
  k <- p - 6L
  for (ordinal in c(FALSE, TRUE)) {
    set.seed(2026)
    r <- if (ordinal) polychoric(dat, progress = FALSE, smooth = FALSE)$rho else cor(dat)
    kmo <- KMO(r)
    bart <- cortest.bartlett(r, n)
    invisible(capture.output(pa <- fa.parallel(r, n.obs = n, fa = "fa", fm = "minres",
                    plot = FALSE, n.iter = 40L, quant = .95)))
    threshold <- apply(pa$values[, (ncol(pa$values)-p+1):ncol(pa$values)], 2L, quantile, .95)
    nextSeed <- .Random.seed
    solutions <- list()
    for (method in c("minres", "ml", "pa")) for (rotation in c("none", "varimax", "promax", "geominQ", "oblimin")) {
      .Random.seed <- nextSeed
      model <- fa(r, nfactors = k, n.obs = n, rotate = rotation, fm = method, scores = "none", max.iter = 200)
      L <- unclass(model$loadings)
      P <- if (is.null(model$Phi)) diag(k) else model$Phi
      S <- L %*% P
      h <- rowSums(L * S)
      v <- colSums(L * S)
      solutions[[length(solutions)+1]] <- list(extraction = method, rotation = rotation,
        items = cbind(kmo$MSAi, h, 1-h, L), phi = P, structure = S, variance = cbind(v, v/p, cumsum(v)/p),
        fit = c(k, model$STATISTIC, model$dof, model$PVAL, model$RMSEA[1], model$CFI, model$TLI, model$rms))
    }
    cases[[length(cases)+1]] <- list(columns = t(dat), ordinal = ordinal, k = k, r = r,
      summary = c(kmo$MSA, bart$chisq, bart$df, bart$p.value, sum(cumprod(pa$fa.values > threshold))),
      spectrum = cbind(pa$pc.values, pa$fa.values, threshold), solutions = solutions)
  }
  for (reverse in c(FALSE, TRUE)) for (groups in 1:4) {
    x <- dat
    if (reverse) x[c(2, 4)] <- -x[c(2, 4)]
    invisible(capture.output(out <- suppressMessages(psych::omega(x, nfactors = groups, plot = FALSE))))
    reliability[[length(reliability)+1]] <- list(columns = t(x), k = groups, value = out$omega.tot)
  }
}
for (k in c(2,3,4,6)) for (n in c(6,9,18,40,80)) {
  i <- seq_len(n)-1
  x <- sapply(seq_len(k), function(j) sin(i*j+n) + cos(i*.37)*(n%%3) + (j-1)*.31)
  icc[[length(icc)+1]] <- list(columns = t(x), result = as.matrix(psych::ICC(x, lmer = FALSE, check.keys = FALSE)$results[,2:8]))
}
cat(jsonlite::toJSON(list(cases = cases, reliability = reliability, icc = icc), digits = NA, auto_unbox = TRUE))
