models <- function() {
  d <- as.matrix(read.csv("sample.csv", header = FALSE))
  x <- d[,1:4]
  cloud <- d[,5:6]
  group <- factor(d[,7])
  fold <- d[,8]
  classify <- function(fit) {
    train <- predict(fit(x, group), x)
    post <- matrix(0, nrow(x), 3)
    for (i in 1:5) {
      out <- fold == i
      post[out,] <- predict(fit(x[!out,], group[!out]), x[out,])$posterior
    }
    c(mean(train$class == group), mean(max.col(post, ties.method = "first") == as.integer(group)),
      train$posterior[1,1:2], post[1,1:2])
  }
  groupStats <- function(membership, distances) {
    id <- match(membership, unique(membership))
    counts <- tabulate(id)
    sums <- rowsum(as.matrix(distances), id)
    own <- cbind(id, seq_along(id))
    a <- sums[own] / (counts[id] - 1)
    sums[own] <- Inf
    b <- apply(sums / counts, 2, min)
    c(sum(id != as.integer(group)), counts, mean((b - a) / pmax(a, b)))
  }
  list(
    PCA = function() {
      fit <- prcomp(x, scale. = TRUE)
      v <- fit$rotation[,1]
      s <- sign(v[which.max(abs(v))])
      c(fit$sdev^2, s * v[1] * fit$sdev[1], s * fit$x[1,1])
    },
    CCA = function() {
      a <- x[,1:2]
      b <- x[,3:4]
      fit <- cancor(a, b)
      lambda <- prod(1 - fit$cor^2)
      chi <- -(nrow(x) - 3.5) * log(lambda)
      c(fit$cor, lambda, chi, pchisq(chi, 4, lower.tail = FALSE),
        mean(cor(a, b %*% fit$ycoef[,1])^2), mean(cor(b, a %*% fit$xcoef[,1])^2))
    },
    KMeansMulti = function() {
      z <- scale(cloud)
      set.seed(2026)
      # Draw the same ten K-means++ starts as PsychPen.
      fit <- NULL
      for (start in 1:10) {
        centers <- floor(runif(1) * nrow(z)) + 1
        closest <- Inf
        for (j in 1:2) {
          closest <- pmin(closest, rowSums(sweep(z, 2, z[centers[j],])^2))
          centers <- c(centers, which(cumsum(closest) > runif(1) * sum(closest))[1])
        }
        trial <- kmeans(z, z[centers,], algorithm = "Lloyd", iter.max = 300)
        if (is.null(fit) || trial$tot.withinss < fit$tot.withinss) fit <- trial
      }
      c(groupStats(fit$cluster, dist(z)), fit$tot.withinss)
    },
    Hierarchical = function() {
      distances <- dist(scale(cloud))
      fit <- hclust(distances, method = "ward.D2")
      c(groupStats(cutree(fit, 3), distances), tail(fit$height, 1))
    },
    LDA = function() classify(lda),
    QDA = function() classify(qda)
  )
}
