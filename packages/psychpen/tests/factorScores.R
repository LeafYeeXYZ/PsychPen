items <- as.matrix(jsonlite::fromJSON(file("stdin")))
a <- c(7, 6, 5, 4, 3, 4, 5, 6)
L <- cbind(c(rep(1, 4), rep(0, 4)), c(rep(0, 4), rep(1, 4))) * a / sqrt(a^2 + 16)
phi <- matrix(c(1, .6, .6, 1), 2)
score <- function(method) {
  fit <- psych::factor.scores(t(items), L, Phi = phi, method = method)
  list(weights = fit$weights, values = fit$scores)
}
# The equal-size item blocks have an analytic orthogonal Varimax solution.
pattern <- L %*% matrix(c(3, 1, 1, 3), 2) / sqrt(10)
main <- max.col(abs(pattern))
second <- 3 - main
primary <- pattern[cbind(seq_along(a), main)]
secondary <- pattern[cbind(seq_along(a), second)]
diagnostics <- list(
  continuous = cbind(primary, secondary, abs(primary) - abs(secondary),
                     rowSums(pattern^2)^2 / rowSums(pattern^4)),
  discrete = cbind(main, second, as.integer(abs(secondary) >= .25))
)
cat(jsonlite::toJSON(list(regression = score("Thurstone"), bartlett = score("Bartlett"),
                          diagnostics = diagnostics), digits = NA))
