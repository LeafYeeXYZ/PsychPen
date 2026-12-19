if (paired) {
  samples <- unname(as.list(dat))
  meanRank <- colMeans(t(apply(dat, 1L, rank)))
} else {
  group <- factor(dat[[2L]])
  samples <- unname(split(dat[[1L]], group))
  meanRank <- tapply(rank(dat[[1L]]), group, mean)
}
k <- length(samples)
compare <- function(indices) {
  a <- samples[[indices[1L]]]
  b <- samples[[indices[2L]]]
  if (paired) {
    diff <- signif(a - b, 12)
    zero <- sum(diff == 0)
    d <- diff[diff != 0]
    scores <- abs(d)
    denom <- length(d) * (length(d) + 1) / 2
    exact <- length(d) < 50L
    if (length(d)) test <- wilcox.test(d, alternative = direction, exact = exact)
  } else {
    zero <- 0
    scores <- c(a, b)
    denom <- as.double(length(a)) * length(b)
    exact <- length(a) < 50L && length(b) < 50L
    if (length(unique(scores)) > 1L)
      test <- wilcox.test(a, b, alternative = direction, exact = exact)
  }
  tied <- sum(duplicated(scores) | duplicated(scores, fromLast = TRUE))
  if (!denom || (!paired && length(unique(scores)) < 2L))
    return(c(indices, NA, NA, NA, zero, tied, exact))
  stat <- unname(test$statistic)
  c(indices, stat, test$p.value, 2 * stat / denom - 1, zero, tied, exact)
}
comparisons <- t(combn(k, 2L, compare))
adjusted <- p.adjust(comparisons[,4L], method = correction, n = nrow(comparisons))
output <- list(ranks = as.numeric(meanRank), comparisons = cbind(comparisons, adjusted))
if (omnibus) {
  main <- if (paired) friedman.test(as.matrix(dat)) else kruskal.test(samples)
  output$main <- c(main$statistic, main$parameter, main$p.value)
}
