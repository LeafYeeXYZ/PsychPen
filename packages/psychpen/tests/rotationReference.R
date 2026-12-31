options(mc.cores = 1L)
items <- c("N1", "N2", "N3", "C1", "C2", "C3")
x <- head(na.omit(read.csv("benchmarks/datasets/bfi.csv")[items]), 600)
set.seed(2026)
rows <- replicate(10, sample.int(nrow(x), replace = TRUE), simplify = FALSE)

fit <- function(data) {
  a <- psych::fa(data, nfactors = 2, rotate = "none", fm = "minres")$loadings
  w <- rbind(matrix(rep(c(0, 1), each = 3), 3, 2), matrix(rep(c(1, 0), each = 3), 3, 2))
  rotated <- GPArotation::pstQ(unclass(a), W = w, Target = matrix(0, 6, 2))
  signs <- sign(colSums(rotated$loadings))
  list(load = unclass(rotated$loadings) %*% diag(signs), phi = rotated$Phi * outer(signs, signs))
}

ref <- fit(x)
tucker <- function(a, b) unname(psych::factor.congruence(a, b, digits = 16))
primary <- function(a) max.col(abs(a), ties.method = "first")
align <- function(l) {
  t <- tucker(ref$load, l)
  if (sum(abs(diag(t))) < sum(abs(diag(t[, 2:1])))) l <- l[, 2:1]
  l %*% diag(sign(diag(tucker(ref$load, l))))
}

draws <- lapply(rows, function(id) align(fit(x[id, ])$load))
q <- function(p) apply(simplify2array(draws), 1:2, quantile, probs = p)
candidate <- cbind(-ref$load[, 2] + .1, ref$load[, 1] + .02)
result <- list(
  load = unname(ref$load), phi = unname(ref$phi),
  matrix = tucker(ref$load, candidate),
  lower = q(.025), upper = q(.975),
  congruence = rowMeans(sapply(draws, function(l) diag(tucker(ref$load, l)))),
  primary = rowMeans(sapply(draws, function(l) primary(l) == primary(ref$load)))
)
cat(jsonlite::toJSON(list(rows = rows, result = result), digits = NA))
