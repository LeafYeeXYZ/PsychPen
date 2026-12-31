file <- sub("^--file=", "", grep("^--file=", commandArgs(FALSE), value=TRUE))
csv <- file.path(dirname(file), "../benchmarks/datasets/bfi.csv")
items <- c("N1", "N2", "N3", "N4", "E1", "E2", "E3", "E4")
x <- na.omit(read.csv(csv)[items])[1:150, ]
r <- cor(x)
fit <- psych::VSS(r, n=3, n.obs=nrow(x), plot=FALSE)
roots <- eigen(r, symmetric=TRUE, only.values=TRUE)$values
p <- ncol(x)
# Braeken & van Assen (2017), equation 2, with the observed eigenvalues.
ekc <- pmax(1, (1 + sqrt(p / nrow(x)))^2 * (p - c(0, cumsum(roots)[-p])) / p:1)
counts <- c(which.min(fit$map), sum(cumprod(roots > ekc)), which.max(fit$cfit.1), which.max(fit$cfit.2))
cat(sprintf("%.17g", c(counts, fit$map, ekc, fit$cfit.1[1], as.vector(rbind(fit$cfit.1[-1], fit$cfit.2[-1])))))
