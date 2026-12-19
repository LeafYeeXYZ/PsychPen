# 对连续变量的递归路径模型，给定相同预测变量的方程组可用逐式 OLS 拟合。
# 用 lavaan 求原样本估计，重抽样用 QR 重新拟合全部方程，保留同一行内的依赖。
analyze <- function() {
  set.seed(seed)
  from <- as.integer(edgeFrom)
  to <- as.integer(edgeTo)
  columns <- names(dat)[-ncol(dat)]
  eq <- split(from, factor(to, levels = unique(to)))
  targets <- unique(to)
  syntax <- vapply(seq_along(eq), function(i) {
    paste(columns[targets[i]], "~", paste(columns[eq[[i]]], collapse = " + "))
  }, character(1))
  if (!serial && nM > 1) {
    covs <- combn(2:(nM + 1L), 2L, function(pair) paste(columns[pair], collapse = " ~~ "))
    syntax <- c(syntax, covs)
  }
  model <- paste(syntax, collapse = "\n")
  routes <- matrix(as.integer(pathIndex) + 1L, ncol = nM + 1L, byrow = TRUE)
  direct <- which(from == 1L & to == nM + 2L)
  effects <- function(slopes) {
    values <- c(1, slopes)
    products <- values[routes[, 1L]]
    for (j in 2:ncol(routes)) products <- products * values[routes[, j]]
    c(slopes, products, sum(products), slopes[direct], slopes[direct] + sum(products))
  }
  estimate <- function(mat) {
    coefs <- vector("list", length(targets))
    for (i in seq_along(targets)) {
      fit <- lm.fit(cbind(1, mat[, eq[[i]], drop = FALSE]), mat[, targets[i]])
      if (fit$rank <= length(eq[[i]])) return(NULL)
      coefs[[i]] <- fit$coefficients[-1L]
    }
    unlist(coefs, use.names = FALSE)
  }
  groups <- split(dat[, columns, drop = FALSE], dat[[ncol(dat)]])
  runs <- list()
  points <- list()
  standard <- list()
  attempts <- numeric(length(groups))
  for (g in seq_along(groups)) {
    data <- groups[[g]]
    matrixData <- as.matrix(data)
    ols <- estimate(matrixData)
    if (is.null(ols)) return(list(error = 1))
    fit <- lavaan::sem(model, data = data, fixed.x = TRUE, se = "none", test = "none")
    if (!isTRUE(lavaan::lavInspect(fit, "converged"))) return(list(error = 2))
    path <- lavaan::parameterEstimates(fit)
    path <- path[path$op == "~", ]
    slopes <- path$est[match(paste(columns[to], columns[from]), paste(path$lhs, path$rhs))]
    if (anyNA(slopes) || any(abs(slopes - ols) > 1e-4 * (1 + abs(ols)))) return(list(error = 2))
    points[[g]] <- effects(slopes)
    scales <- apply(matrixData, 2L, sd)
    standard[[g]] <- effects(slopes * scales[from] / scales[to])
    n <- nrow(matrixData)
    draws <- matrix(NA_real_, nrow = B, ncol = length(points[[g]]))
    valid <- 0L
    while (valid < B && attempts[g] < 2L * B) {
      attempts[g] <- attempts[g] + 1L
      slopes <- estimate(matrixData[sample.int(n, replace = TRUE), , drop = FALSE])
      if (is.null(slopes)) next
      valid <- valid + 1L
      draws[valid, ] <- effects(slopes)
    }
    if (valid < B) return(list(error = 3))
    runs[[g]] <- draws
  }
  summarize <- function(point, draws) {
    ci <- apply(draws, 2L, quantile, probs = c(.025, .975), names = FALSE)
    cbind(point, apply(draws, 2L, sd), t(ci))
  }
  output <- list(attempts = attempts)
  for (i in seq_along(groups)) {
    output[[paste0("g", i)]] <- cbind(summarize(points[[i]], runs[[i]]), standard[[i]])
    if (i > 1L) for (j in seq_len(i - 1L)) {
      output[[paste0("d", j, "_", i)]] <- summarize(points[[j]] - points[[i]], runs[[j]] - runs[[i]])
    }
  }
  output
}
output <- suppressWarnings(analyze())
