items <- as.matrix(jsonlite::fromJSON(file("stdin")))
a <- c(7, 6, 5, 4, 3, 4, 5, 6)
L <- cbind(c(rep(1, 4), rep(0, 4)), c(rep(0, 4), rep(1, 4))) * a / sqrt(a^2 + 16)
phi <- matrix(c(1, .6, .6, 1), 2)
score <- function(method) {
  fit <- psych::factor.scores(t(items), L, Phi = phi, method = method)
  list(weights = fit$weights, values = fit$scores)
}
cat(jsonlite::toJSON(list(regression = score("Thurstone"), bartlett = score("Bartlett")), digits = NA))
