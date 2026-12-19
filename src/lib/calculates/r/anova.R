# 后续比较均以简单效应所在水平为一个校正族。两个方向的简单效应合并校正。
# 与 TS 的 isNegligibleSS 使用相同的相对精度。不能把舍入误差当作真实的误差均方。
tol <- (64 * .Machine$double.eps)^2
clean <- function(ss) if (ss <= tol * total) 0 else ss
effect <- function(ss, df1, err, df2, eps = 1) {
  ss <- clean(ss)
  err <- clean(err)
  mse <- err / df2
  f <- if (mse > 0) (ss / df1) / mse else NA_real_
  c(ss, df1, df2, mse, f, pf(f, df1, df2, lower.tail = FALSE),
    ss / (ss + err), eps, pf(f, df1 * eps, df2 * eps, lower.tail = FALSE))
}
pairsAt <- function(direction, level, means, counts, mse, df, paired = NULL) {
  test <- function(pair) {
    i <- pair[1L]
    j <- pair[2L]
    diff <- means[i] - means[j]
    if (is.null(paired)) {
      se <- sqrt(mse * (1 / counts[i] + 1 / counts[j]))
    } else {
      delta <- paired[, i] - paired[, j]
      se <- sqrt(clean(sum((delta - mean(delta))^2)) / (df * nrow(paired)))
    }
    t <- if (se > 0) diff / se else NA_real_
    c(direction, level, i, j, diff, se, df, t, 2 * pt(-abs(t), df))
  }
  tests <- t(combn(length(means), 2L, test))
  cbind(tests, p.adjust(tests[, 9L], method = correction))
}
epsilon <- function(res) {
  if (ncol(res) == 2L) return(1)
  deviations <- res - rowMeans(res)
  if (clean(sum(deviations^2)) == 0) return(NA_real_)
  scatter <- crossprod(deviations)
  min(1, sum(diag(scatter))^2 / ((ncol(res) - 1L) * sum(scatter^2)))
}
group <- factor(dat[[1L]])
a <- nlevels(group)
offset <- dat[[if (mixed) 2L else 3L]][1L]
y <- (if (mixed) as.matrix(dat[, -1L]) else dat[[3L]]) - offset
total <- sum((y - mean(y))^2)
if (mixed) {
  b <- ncol(y)
  size <- as.numeric(table(group))
  counts <- matrix(size, nrow = a, ncol = b)
  means <- rowsum(y, group) / size
  deviations <- vapply(split(seq_len(nrow(y)), group), function(i) {
    apply(y[i, , drop = FALSE], 2L, sd)
  }, numeric(b))
  deviations <- t(deviations)
  residual <- y - means[group, , drop = FALSE]
  between <- b * sum(size * (rowMeans(means) - mean(y))^2)
  errG <- b * sum(rowMeans(residual)^2)
  errT <- sum((residual - rowMeans(residual))^2)
  centered <- means - rowMeans(means)
  # III 型时间效应使用各组等权的边际均值，方差取决于组样本量的调和平均数。
  time <- a^2 / sum(1 / size) * sum(colMeans(centered)^2)
  pooled <- colSums(centered * size) / sum(size)
  interaction <- sum(size * sweep(centered, 2L, pooled)^2)
  eps <- epsilon(residual)
  dfG <- nrow(y) - a
  dfT <- dfG * (b - 1L)
  main <- rbind(effect(between, a - 1L, errG, dfG),
                effect(time, b - 1L, errT, dfT, eps),
                effect(interaction, (a - 1L) * (b - 1L), errT, dfT, eps))
  if (b > 2L) {
    sphericity <- if (is.na(eps)) c(NA, NA, NA) else tryCatch({
      test <- mauchly.test(lm(y ~ group), X = ~1)
      c(test$statistic, test$p.value, eps)
    }, error = function(e) c(NA, NA, eps))
  }
} else {
  second <- factor(dat[[2L]])
  b <- nlevels(second)
  counts <- table(group, second)
  means <- tapply(y, list(group, second), mean)
  deviations <- tapply(y, list(group, second), sd)
  err <- clean(sum((y - means[cbind(as.integer(group), as.integer(second))])^2))
  df <- length(y) - a * b
  # III 型主效应检验等权边际均值。各均值相互独立，其精度与所跨单元格样本量的调和平均数成正比。
  marginal <- function(m, weight) sum(weight * (m - weighted.mean(m, weight))^2)
  ssA <- marginal(rowMeans(means), b^2 / rowSums(1 / counts))
  ssB <- marginal(colMeans(means), a^2 / colSums(1 / counts))
  # 完整模型已拟合每个单元格均值。用格频数加权拟合无交互模型，避免构造 N × (a*b) 的矩阵。
  grid <- expand.grid(A = levels(group), B = levels(second), stringsAsFactors = TRUE)
  additive <- lm.wfit(model.matrix(~ A + B, grid), as.vector(means), as.vector(counts))
  ssAB <- sum(counts * additive$residuals^2)
  main <- rbind(effect(ssA, a - 1L, err, df), effect(ssB, b - 1L, err, df),
                effect(ssAB, (a - 1L) * (b - 1L), err, df))
}
simple <- list()
pairs <- list()
for (i in seq_len(a)) {
  m <- means[i, ]
  n <- counts[i, ]
  ss <- sum(n * (m - weighted.mean(m, n))^2)
  if (mixed) {
    res <- residual[group == levels(group)[i], , drop = FALSE]
    err <- sum((res - rowMeans(res))^2)
    df <- (nrow(res) - 1L) * (b - 1L)
    simple[[i]] <- effect(ss, b - 1L, err, df, epsilon(res))
    pairs[[i]] <- pairsAt(1, i, m, n, 0, nrow(res) - 1L, y[group == levels(group)[i], , drop = FALSE])
  } else {
    simple[[i]] <- effect(ss, b - 1L, err, df)
    pairs[[i]] <- pairsAt(1, i, m, n, err / df, df)
  }
}
for (j in seq_len(b)) {
  m <- means[, j]
  n <- counts[, j]
  if (mixed) {
    err <- clean(sum(residual[, j]^2))
    df <- dfG
  }
  ss <- sum(n * (m - weighted.mean(m, n))^2)
  simple[[a + j]] <- effect(ss, a - 1L, err, df)
  pairs[[a + j]] <- pairsAt(2, j, m, n, err / df, df)
}
simple <- do.call(rbind, simple)
output <- list(counts = counts, means = means + offset, deviations = deviations, main = main,
               simple = cbind(simple, p.adjust(simple[, 9L], method = correction)),
               pairs = do.call(rbind, pairs))
if (mixed && b > 2L) output$sphericity <- sphericity
