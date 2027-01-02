# Match K-means++ starts with runif, then let stats fit each Lloyd partition.
lloyd <- function(x, k, seed, starts) {
  set.seed(seed)
  n <- nrow(x)
  fits <- replicate(starts, {
    id <- floor(runif(1) * n) + 1
    d <- rep(Inf, n)
    for (j in 2:k) {
      d <- pmin(d, rowSums(sweep(x, 2, x[id[j-1], ])^2))
      id[j] <- which(cumsum(d) >= runif(1) * sum(d))[1]
    }
    kmeans(x, x[id, ], algorithm = 'Lloyd', iter.max = 300)
  }, simplify = FALSE)
  fits[[which.min(vapply(fits, function(f) f$tot.withinss, numeric(1)))]]
}

for (n in c(9, 32, 217)) for (p in c(2, 5)) {
  set.seed(339 + n + p)
  data <- sweep(matrix(rnorm(n * p), n), 2, seq_len(p), '*')
  for (standardized in c(FALSE, TRUE)) for (k in c(2, 4)) {
    x <- if (standardized) scale(data) else data
    for (method in c('kmeans', 'ward.D2', 'single', 'complete', 'average')) {
      for (metric in if (method %in% c('kmeans', 'ward.D2')) 'euclidean' else c('euclidean', 'manhattan')) {
        distances <- dist(x, method = metric)
        if (method == 'kmeans') {
          fit <- lloyd(x, k, n, p)
          labels <- fit$cluster
          stats <- list(withinSS = fit$withinss[unique(labels)], total = fit$tot.withinss)
        } else {
          fit <- hclust(distances, method = method)
          labels <- cutree(fit, k)
          stats <- list(merges = fit$merge, heights = fit$height, order = fit$order - 1)
        }
        membership <- match(labels, unique(labels))
        s <- cluster::silhouette(membership, distances)[, 'sil_width']
        output <- list(data = t(data), method = method, metric = metric, standardized = standardized,
                       membership = membership, counts = tabulate(membership), stats = stats,
                       centers = rowsum(data, membership) / tabulate(membership),
                       silhouette = mean(s), byCluster = as.vector(tapply(s, membership, mean)))
        cat(jsonlite::toJSON(output, auto_unbox = TRUE, digits = NA), '\n')
      }
    }
  }
}
