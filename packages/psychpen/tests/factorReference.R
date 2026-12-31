options(mc.cores = 1L, warn = -1)
suppressPackageStartupMessages(library(psych))
suppressPackageStartupMessages(library(GPArotation))
bfi <- read.csv("benchmarks/datasets/bfi.csv")
bfi[c("E3","E4")] <- 7 - bfi[c("E3","E4")]
sets <- list(na.omit(bfi[c(paste0("N",1:4),paste0("E",1:4))]),
             na.omit(bfi[c(paste0("N",1:3),paste0("C",1:3),paste0("E",c(1,2,4)))]))
cases <- reliability <- icc <- list()
# Keep the defaults for the agreement report. Separately compare converged
# solutions using the same marginal thresholds and psych cell probabilities.
refineRho <- function(dat, r) {
  cuts <- lapply(dat, function(x) qnorm(head(cumsum(table(x)) / length(x), -1)))
  for (i in seq_len(ncol(dat))) for (j in seq_len(i - 1)) {
    a <- cuts[[i]]
    b <- cuts[[j]]
    freq <- table(dat[[i]], dat[[j]])
    score <- function(rho) {
      density <- outer(a, b, function(x, y) dnorm(x) * dnorm(y, rho*x, sqrt(1-rho^2)))
      derivative <- diff(rbind(0, density, 0))
      derivative <- t(diff(t(cbind(0, derivative, 0))))
      sum(freq * derivative / psych:::polyBinBvn(rho, a, b))
    }
    r[i,j] <- r[j,i] <- uniroot(score, r[i,j] + c(-.001,.001), tol = 1e-14)$root
  }
  r
}
for (dat in sets) {
  n <- nrow(dat)
  p <- ncol(dat)
  k <- p - 6L
  for (ordinal in c(FALSE, TRUE)) for (adjusted in c(FALSE, TRUE)) {
    set.seed(2026)
    r <- if (ordinal) polychoric(dat, progress = FALSE, smooth = FALSE)$rho else cor(dat)
    if (adjusted && ordinal) r <- refineRho(dat, r)
    kmo <- KMO(r)
    bart <- cortest.bartlett(r, n)
    invisible(capture.output(pa <- fa.parallel(r, n.obs = n, fa = "fa", fm = "minres",
                    plot = FALSE, n.iter = 40L, quant = .95)))
    threshold <- apply(pa$values[, (ncol(pa$values)-p+1):ncol(pa$values)], 2L, quantile, .95)
    nextSeed <- .Random.seed
    solutions <- list()
    for (method in c("minres", "ml", "pa")) for (rotation in c("none", "varimax", "promax", "geominQ", "oblimin")) {
      .Random.seed <- nextSeed
      refineVarimax <- adjusted && rotation == "varimax"
      model <- fa(r, nfactors = k, n.obs = n, rotate = if (refineVarimax) "none" else rotation,
                  fm = method, scores = "none", min.err = if (adjusted) 1e-13 else .001,
                  max.iter = if (adjusted) 200L else 50L)
      L <- unclass(model$loadings)
      if (refineVarimax) {
        L <- unclass(stats::varimax(L, eps = 1e-14)$loadings)
        L <- sweep(L, 2, sign(colSums(L)), "*")[, order(colSums(L^2), decreasing = TRUE)]
      }
      P <- if (is.null(model$Phi)) diag(k) else model$Phi
      S <- L %*% P
      h <- rowSums(L * S)
      v <- colSums(L * S)
      solutions[[length(solutions)+1]] <- list(extraction = method, rotation = rotation,
        items = cbind(kmo$MSAi, h, 1-h, L), phi = P, structure = S, variance = cbind(v, v/p, cumsum(v)/p),
        fit = c(k, model$STATISTIC, model$dof, model$PVAL, model$RMSEA[1], model$CFI, model$TLI, model$rms))
    }
    cases[[length(cases)+1]] <- list(adjusted = adjusted, columns = t(dat), ordinal = ordinal, k = k, r = r,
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
