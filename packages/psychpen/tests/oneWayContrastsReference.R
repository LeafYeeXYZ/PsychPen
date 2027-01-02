# Reproduce the test fixtures with base R. The group means model supplies
# the contrast covariance. poly on observation-level scores weights by n.
options(digits = 17)
scores <- c(1, 4, 2, 7)
samples <- list(c(1, 2, 4, 5), c(2, 3, 7), c(1, 4, 4, 5, 6), c(3, 4, 6, 7))
y <- unlist(samples)
group <- factor(rep(seq_along(samples), lengths(samples)))
model <- lm(y ~ group - 1)
df <- df.residual(model)
polynomials <- rowsum(poly(scores[group], 3), group)
trends <- sweep(polynomials, 2, sqrt(colSums(polynomials^2)), "/")
print(trends)
contrasts <- rbind(c(-2, 1, 1, 0), t(trends))
estimate <- contrasts %*% coef(model)
se <- sqrt(diag(contrasts %*% vcov(model) %*% t(contrasts)))
t <- estimate / se
width <- qt(.975, df) * se
print(cbind(estimate, se, t, p = 2 * pt(-abs(t), df), estimate - width, estimate + width))

# Two-sided Dunnett distribution using nested adaptive integration over
# the control normal and the chi-distributed residual scale.
dunnett <- function(n, t) {
  df <- sum(n - 1)
  a <- sqrt(n[-1] / n[1])
  b <- sqrt(1 + a^2) * t / sqrt(df)
  cdf <- function(s) {
    conditional <- function(x) prod(pnorm(b*s + a*x) - pnorm(-b*s + a*x)) * dnorm(x)
    p <- integrate(Vectorize(conditional), 0, 10, rel.tol = 1e-13)$value
    4 * s * dchisq(s^2, df) * p
  }
  1 - integrate(Vectorize(cdf), 0, sqrt(df) + 10, rel.tol = 1e-13)$value
}
for (n in list(c(4, 3, 5, 4), rep(2, 6))) {
  print(vapply(c(2, 2.5), function(t) dunnett(n, t), 0))
  print(uniroot(function(t) dunnett(n, t) - .05, c(2, 4), tol = 1e-13)$root)
}
print(dunnett(rep(2, 141), 2))
