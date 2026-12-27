items <- as.matrix(dat)
model <- if (factors > 0) psych::omega(items, nfactors = factors, plot = FALSE) else
  psych::omega(items, plot = FALSE)
output <- list(omega = model$omega.tot)
