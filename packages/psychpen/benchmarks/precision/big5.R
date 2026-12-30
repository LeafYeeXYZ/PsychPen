# The default fits use the timing callbacks' estimators. Only the second
# set changes optimizer settings. No refit enters timing results.
emit <- function(method, values) {
  stopifnot(all(is.finite(values)), !anyDuplicated(names(values)))
  cat(sprintf("%s,%s,%.17g\n", method, names(values), values), sep = "")
}

numbered <- function(prefix, x) setNames(unname(x), paste0(prefix, seq_along(x)))
ordinalResults <- function(tuned) {
  fit <- if (tuned) {
    cfa(syntax, data = ordinal, ordered = names(ordinal), estimator = "WLSMV",
        optim.method = "BFGS", control = list(reltol = 1e-14, maxit = 2000L))
  } else {
    cfa(syntax, data = ordinal, ordered = names(ordinal), estimator = "WLSMV")
  }
  primary <- cfaValues(fit, ordinal, "WLSMV")
  tab <- parameterEstimates(fit, standardized = TRUE)
  L <- tab[tab$op == "=~", ]
  free <- duplicated(L$lhs)
  ids <- L$rhs[free]
  names(primary) <- c("chiSquare", "df", "p", "CFI", "TLI", "RMSEA", "SRMR",
                      paste0("std.", L$rhs), ids, paste0(ids, "SE"))
  z <- L$z[free]
  limits <- fitMeasures(fit, c("rmsea.ci.lower.scaled", "rmsea.ci.upper.scaled"))
  phi <- lavInspect(fit, "cor.lv")
  r <- abs(lavInspect(fit, "sampstat")$cov)
  blocks <- split(seq_along(L$lhs), factor(L$lhs, levels = unique(L$lhs)))
  quality <- unlist(lapply(seq_along(blocks), function(i) {
    load <- L$std.all[blocks[[i]]]
    setNames(c(sum(load)^2 / (sum(load)^2 + length(load) - sum(load^2)), mean(load^2)),
             paste0("quality", i, c(".cr", ".ave")))
  }))
  mono <- function(i) mean(r[i, i][lower.tri(r[i, i])])
  htmt <- combn(3, 2, function(pair) {
    a <- blocks[[pair[1]]]
    b <- blocks[[pair[2]]]
    mean(r[a, b])/sqrt(mono(a)*mono(b))
  })
  c(primary, setNames(z, paste0("loading", seq_along(z), ".z")),
    setNames(2*pnorm(-abs(z)), paste0("loading", seq_along(z), ".p")),
    low = unname(limits[1]), high = unname(limits[2]),
    numbered("correlation", phi[lower.tri(phi)]), quality, numbered("htmt", htmt))
}

profileResults <- function(control = list()) {
  fit <- profiles(scores, TRUE, offsets = seq(.2, 1, length.out = 20), control = control)
  p <- ncol(scores)
  centers <- matrix(fit$theta[2:(2*p+1)], 2, byrow = TRUE)
  q <- fit$q
  if (centers[1, 1]>centers[2, 1]) {
    centers <- centers[2:1, ]
    q <- 1-q
  }
  s <- apply(scores, 2, sd)
  mu <- sweep(sweep(centers, 2, s, "*"), 2, colMeans(scores), "+")
  one <- -n*p/2*(1+log(2*pi*(n-1)/n))
  penalty <- log((n+2)/24)
  k <- length(fit$theta)
  bic <- k*log(n)-2*fit$ll
  c(logLik = fit$ll, AIC = 2*k-2*fit$ll, BIC = bic, entropy = 1+mean(q*log(q)+(1-q)*log1p(-q))/log(2),
    numbered("mean", c(t(mu))), numbered("sd", exp(tail(fit$theta, p)/2)*s),
    count1 = sum(q>=.5), count2 = sum(q<.5), average1 = mean(q[q>=.5]), average2 = mean(1-q[q<.5]),
    sabic = k*penalty-2*fit$ll, one.ll = one, one.aic = 4*p-2*one, one.bic = 2*p*log(n)-2*one,
    one.sabic = 2*p*penalty-2*one, one.parameters = 2*p, parameters = k,
    bestK = which.min(c(2*p*log(n)-2*one, bic)))
}
emit("WLSMV", ordinalResults(FALSE))
emit("LPA", profileResults())
emit("WLSMV.adjusted", ordinalResults(TRUE))
emit("LPA.adjusted", profileResults(list(reltol = 1e-14)))
