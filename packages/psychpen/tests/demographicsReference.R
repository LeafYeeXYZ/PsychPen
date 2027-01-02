# Base R 4.6 or later for exact rank-sum probabilities with ties.
options(digits = 17)
y <- c(1, 2, 4, 5, 2, 3, 7, 4, 7, 9, 10, 15)
g <- rep(1:3, c(4, 3, 5))
samples <- split(y, g)
test <- function(result, effect) c(statistic = unname(result$statistic),
                                   df = unname(result$parameter),
                                   p = result$p.value, effect = unname(effect))
for (method in c("standard", "welch", "rank")) {
  pair <- function(a, b) {
    if (method == "rank") {
      u <- wilcox.test(a, b, exact = TRUE)
      return(test(u, 2 * u$statistic / (length(a) * length(b)) - 1))
    }
    pooled <- sqrt((sum((a - mean(a))^2) + sum((b - mean(b))^2)) / (length(a) + length(b) - 2))
    test(t.test(a, b, var.equal = method == "standard"), (mean(a) - mean(b)) / pooled)
  }
  if (method == "rank") {
    h <- kruskal.test(y, g)
    omnibus <- test(h, h$statistic / (length(y) - 1))
  } else {
    omnibus <- test(oneway.test(y ~ g, var.equal = method == "standard"),
                    summary(lm(y ~ factor(g)))$r.squared)
  }
  overall <- list(omnibus, pair(y[g < 3], y[g == 3]))
  pairs <- combn(3, 2, function(ij) pair(samples[[ij[1]]], samples[[ij[2]]]), simplify = FALSE)
  for (family in list(overall, pairs)) {
    adjusted <- p.adjust(vapply(family, function(row) row["p"], 0), method = "holm")
    for (i in seq_along(family)) cat(sprintf("%.17g", c(family[[i]], adjusted[i])), "\n")
  }
}
