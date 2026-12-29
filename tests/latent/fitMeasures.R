# An RMSEA interval is undefined for a just-identified model.
modelMeasures <- function(f, method) {
  stats <- lavaan::fitMeasures(f)
  keys <- c("chisq","df","pvalue","cfi","tli","rmsea","rmsea.ci.lower","rmsea.ci.upper")
  if (method != "ML") keys <- paste0(keys, ".scaled")
  out <- unname(stats[c(keys,"srmr","aic","bic")])
  if (!is.finite(out[2]) || out[2] < 1 || isTRUE(out[7] > out[6]) || isTRUE(out[8] < out[6])) {
    out[7:8] <- NA_real_
  }
  out
}
