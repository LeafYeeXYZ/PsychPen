# The category margins are balanced, so tetrachoric correlations also have a closed form.
x <- matrix(c(1,1,1, 1,1,-1, 1,-1,1, -1,1,1), ncol = 3, byrow = TRUE)
x <- x[rep(1:4, c(27, 8, 8, 8)), ]
x <- rbind(x, -x)
shuffle <- function(col) {
  for (i in length(col):2) {
    j <- floor(runif(1) * i) + 1
    col[c(i,j)] <- col[c(j,i)]
  }
  col
}
set.seed(4367)
draws <- lapply(1:10, function(i) apply(x, 2, shuffle))
counts <- t(vapply(draws, function(y) crossprod(y)[lower.tri(diag(3))], numeric(3)))
roots <- apply(counts, 1, function(v) {
  r <- sin(pi * v / (2 * nrow(x)))
  prod(r) * sum(1 / r^2)
})
cat(jsonlite::toJSON(list(items = t(x), counts = counts, threshold = unname(quantile(roots, .95))),
                      digits = NA, auto_unbox = TRUE))
