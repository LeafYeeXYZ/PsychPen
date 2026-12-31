# Use R's native replacement sampler for all percentile checks.
set.seed(2026)
draws <- replicate(100, sample.int(256, replace = TRUE) - 1L)
if ("--draws" %in% commandArgs(TRUE)) {
  cat(draws)
  quit(status = 0)
}

suppressPackageStartupMessages(library(lavaan))
# The true bifactor loadings are dyadic so the covariance is exact in binary64.
L <- matrix(0, 9, 4)
L[cbind(1:9, rep(1:3, each = 3))] <- c(5, 3, 6, 4, 6, 3, 3, 5, 6) / 8
L[, 4] <- c(5, 7, 4, 7, 5, 6, 6, 7, 3) / 8
S <- tcrossprod(L) + diag(c(3, 5, 4, 4, 3, 5, 6, 3, 5) / 8)
dimnames(S) <- list(letters[1:9], letters[1:9])
model <- "A =~ a+b+c
          B =~ d+e+f
          C =~ g+h+i
          G =~ a+b+c+d+e+f+g+h+i"
X <- sapply(0:8, function(i) 2 * bitwAnd(bitwShiftR(0:511, i), 1) - 1)
data <- as.data.frame(X %*% chol(S))
fit <- cfa(model, data = data, std.lv = TRUE, orthogonal = TRUE)
stopifnot(lavInspect(fit, "converged"), lavInspect(fit, "post.check"))
std <- lavInspect(fit, "std")
load <- std$lambda
R <- tcrossprod(load) + std$theta
fd <- lavInspect(fit, "fs.determinacy")
h <- 1 - 1 / (1 + colSums(load^2 / (1 - load^2)))
omega <- sapply(1:4, function(j) {
  block <- which(load[, j] != 0)
  sum(load[, j])^2 / sum(R[block, block])
})
iecv <- load[, 4]^2 / rowSums(load^2)
ecv <- sum(load[, 4]^2) / sum(load^2)
puc <- mean((tcrossprod(load[, 1:3]) == 0)[lower.tri(R)])
raw <- lavInspect(fit, "est")
reliability <- function(est, single) {
  obs <- tcrossprod(est$lambda) + est$theta
  sapply(1:4, function(j) {
    block <- which(est$lambda[, j] != 0)
    portion <- colSums(est$lambda[block, , drop = FALSE])^2
    (if (single) portion[j] else sum(portion)) / sum(obs[block, block])
  })
}
bits <- sapply(0:7, function(i) 2 * bitwAnd(bitwShiftR(0:255, i), 1) - 1)
w <- bits[, 1] + 2 * bits[, 5]
rows <- cbind(outer(bits[, 1], 3:5) + sweep(bits[, 2:4], 2, 2:4, "*"),
              outer(w, c(4, 3, 4)) + sweep(bits[, 6:8], 2, c(6, 5, 7), "*"))
indices <- apply(draws, 2, function(ids) {
  rho <- abs(cor(rows[ids + 1, ]))
  a <- rho[1:3, 1:3]
  b <- rho[4:6, 4:6]
  load <- sqrt(prod(a[lower.tri(a)])) / c(a[2, 3], a[1, 3], a[1, 2])
  c(sum(load)^2 / sum(a), mean(load^2),
    mean(rho[1:3, 4:6]) / sqrt(mean(a[lower.tri(a)]) * mean(b[lower.tri(b)])))
})
limits <- apply(indices, 1, quantile, probs = c(.025, .975))
cat(sprintf("%.17g", c(fd, h, omega, iecv, ecv, puc, reliability(raw, TRUE),
                       reliability(std, FALSE), reliability(raw, FALSE), limits)))
