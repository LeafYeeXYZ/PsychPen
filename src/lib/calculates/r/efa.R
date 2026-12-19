analyze <- function() {
  p <- ncol(dat)
  n <- nrow(dat)
  set.seed(seed)
  if (ordinal) {
    # 等级编码只保留顺序，避免将不连续的分值误当作空类别。
    items <- as.data.frame(lapply(dat, function(v) as.integer(factor(v))))
    r <- psych::polychoric(items, progress = FALSE, smooth = FALSE)$rho
  } else {
    r <- cor(dat)
  }
  if (any(!is.finite(r)) || min(eigen(r, symmetric = TRUE, only.values = TRUE)$values) <= 1e-8)
    return(list(error = 1))
  kmo <- psych::KMO(r)
  bart <- psych::cortest.bartlett(r, n = n)
  # 直接传相关矩阵与样本量，values 的最后 p 列为模拟公因子特征值。
  invisible(capture.output(pa <- psych::fa.parallel(r, n.obs = n, fa = "fa",
      fm = "minres", plot = FALSE, n.iter = iterations, quant = .95)))
  simulated <- pa$values[, (ncol(pa$values) - p + 1L):ncol(pa$values), drop = FALSE]
  threshold <- apply(simulated, 2L, quantile, .95)
  suggested <- sum(cumprod(pa$fa.values > threshold))
  df <- function(k) ((p - k)^2 - (p + k)) / 2
  maxK <- max(which(df(seq_len(p - 1L)) >= 0))
  k <- if (requested == 0) min(maxK, max(1, suggested)) else requested
  fit <- function(count, rotate) {
    psych::fa(r, nfactors = count, n.obs = n, rotate = if (count == 1) "none" else rotate,
              fm = extraction, scores = "none", max.iter = 200)
  }
  solution <- fit(k, rotation)
  loading <- unclass(solution$loadings)
  phi <- if (is.null(solution$Phi)) diag(k) else solution$Phi
  structure <- loading %*% phi
  h2 <- rowSums(loading * structure)
  variance <- colSums(loading * structure)
  fitRow <- function(count) {
    model <- if (count == k) solution else tryCatch(fit(count, "none"), error = function(e) NULL)
    if (is.null(model)) return(c(count, rep(NA_real_, 7)))
    scalar <- function(v) if (length(v)) v[1L] else NA_real_
    c(count, scalar(model$STATISTIC), model$dof, scalar(model$PVAL), scalar(model$RMSEA),
      scalar(model$CFI), scalar(model$TLI), scalar(model$rms))
  }
  counts <- sort(unique(c(k, compare[compare > 0])))
  list(summary = c(kmo$MSA, bart$chisq, bart$df, bart$p.value, suggested, k),
       spectrum = cbind(pa$pc.values, pa$fa.values, threshold),
       fit = t(vapply(counts, fitRow, numeric(8L))),
       items = cbind(kmo$MSAi, h2, 1 - h2, loading), structure = structure, phi = phi,
       variance = cbind(variance, variance / p, cumsum(variance) / p))
}
output <- analyze()
