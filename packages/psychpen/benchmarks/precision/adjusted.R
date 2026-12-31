# Run from data.R's output directory. Do not change the default callbacks or their timings.
source(commandArgs(TRUE)[1])
callbacks <- models()
adjust <- function(name, fit) {
  values <- fit()
  stopifnot(all(is.finite(values)), length(values) == length(callbacks[[name]]()))
  cat(name, sprintf("%.17g", values), sep = ",")
  cat("\n")
}
# Reuse the benchmark definitions, changing only the documented optimizer controls.
lme <- function(...) nlme::lme(..., control = lmeControl(niterEM = 100))
polr <- function(...) MASS::polr(..., control = list(reltol = 1e-12))
multinom <- function(...) nnet::multinom(..., reltol = 1e-12)
factanal <- function(...) stats::factanal(..., control = list(opt = list(factr = 1000)))
glm <- function(...) stats::glm(..., control = glm.control(epsilon = 1e-14))
for (key in c("Logistic", "HLM", "LMM", "Ordinal", "Multinomial", "EFA")) adjust(key, callbacks[[key]])
optim <- function(...) stats::optim(..., control = list(factr = 1000))
adjust("Omega", callbacks$Omega)
rm(optim)

# Give both bootstrap implementations the same row indices.
for (name in c("NeuroCog", "Garcia")) {
  n <- nrow(readSample(name))
  set.seed(2026)
  write.table(t(replicate(100, sample.int(n, replace = TRUE))) - 1,
              paste0(name, ".draws"), row.names = FALSE, col.names = FALSE)
}

# Fixed normal samples and starting directions only. Refit MINRES in multiprecision.
set.seed(2026)
for (i in 1:10) {
  sim <- matrix(rnorm(2694 * 5), 2694)
  r <- cor(sim)
  h <- communalities(r)
  diag(r) <- h
  direction <- sign(eigen(r, symmetric = TRUE)$vectors[, 1])
  writeBin(c(sim, direction * sqrt(h)), paste0("parallel", i, ".bin"), endian = "little")
}

# Check the separate diagnostic table with the default ML fit.
fit <- confirm(readSample("HS1939"), "ML", TRUE)
mi <- as.data.frame(modindices(fit))
modification <- function(lhs, op, rhs) {
  pick <- mi$lhs == lhs & mi$op == op & mi$rhs == rhs
  stopifnot(sum(pick) == 1)
  unlist(mi[pick, c("mi", "epc", "sepc.all")])
}
diagnostics <- c(modification("visual", "=~", "x9"), modification("x7", "~~", "x8"),
                 fitted(fit)$cov[7, 8], residuals(fit)$cov[7, 8],
                 lavResiduals(fit, type = "cor.bentler")$cov[7, 8])
saved <- read.csv(file.path(dirname(commandArgs(TRUE)[1]), "results", "sem-diagnostics.csv"))
stopifnot(length(diagnostics) == nrow(saved), all(abs(diagnostics - saved$R) < 1e-10))
