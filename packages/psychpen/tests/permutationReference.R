# Base R checks for permutation.test.ts. Use the same MT19937 words for random draws.
options(digits = 17)
x <- c(17, 22, 28, 11, 17)
y <- c(12, 19, 11, 11, 17)
mu <- 3
pool <- c(x - mu, y[1:3])
delta <- x - y - mu
gap <- function(second) mean(pool[-second]) - mean(pool[second])
r <- function(indices) cor(x, y[indices])
counts <- function(observed, values) {
  tol <- 1e-13
  c(two.sided = sum(abs(values) >= abs(observed) - tol),
    greater = sum(values >= observed - tol),
    less = sum(values <= observed + tol),
    total = length(values))
}
indices <- seq_along(y)
grid <- as.matrix(expand.grid(rep(list(indices), length(y))))
orders <- grid[apply(grid, 1, anyDuplicated) == 0, ]
signs <- as.matrix(expand.grid(rep(list(c(-1, 1)), length(delta))))
print(c(mean(x) - mean(y[1:3]), mean(x - y), cor(x, y)))
print(rbind(
  independent = counts(gap(6:8), combn(seq_along(pool), 3, gap)),
  paired = counts(mean(delta), drop(signs %*% delta) / length(delta)),
  correlation = counts(cor(x, y), apply(orders, 1, r))
))

draw <- function(n, size, statistic) {
  set.seed(731)
  order <- seq_len(n)
  results <- numeric(1999)
  for (step in seq_along(results)) {
    for (i in seq_len(size)) {
      remaining <- n - i + 1
      block <- floor(2^32 / remaining)
      repeat {
        offset <- floor(runif(1) * 2^32 / block)
        if (offset < remaining) break
      }
      j <- i + offset
      order[c(i, j)] <- order[c(j, i)]
    }
    results[step] <- statistic(order)
  }
  results
}
set.seed(731)
flips <- matrix(ifelse(runif(1999 * length(delta)) < .5, -1, 1), ncol = length(delta), byrow = TRUE)
print(rbind(
  independent = counts(gap(6:8), draw(8, 3, function(order) gap(order[1:3]))),
  paired = counts(mean(delta), drop(flips %*% delta) / length(delta)),
  correlation = counts(cor(x, y), draw(5, 4, r))
))
