# big5.mjs supplies the same complete BIG5 responses to R and the browser.
source("run.R")
message("R ", getRversion(), ", lavaan ", packageVersion("lavaan"))
n <- 19718L
input <- file(Sys.getenv("BIG5_INPUT", "stdin"), "rb")
values <- readBin(input, "double", n * 50L, endian = "little")
close(input)
stopifnot(length(values) == n * 50L, all(values %in% 1:5))
items <- matrix(values, nrow = n)
factors <- c("E", "N", "A", "C", "O")
colnames(items) <- paste0(rep(factors, each = 10), 1:10)
ordinal <- as.data.frame(items[, 1:30])
syntax <- paste(vapply(factors[1:3], function(f) {
  paste(f, "=~", paste0(f, 1:10, collapse = " + "))
}, ""), collapse = "\n")
reverse <- c(2,4,6,8,10,12,14,21,23,25,27,32,34,36,38,42,44,46)
items[, reverse] <- 6 - items[, reverse]
scores <- vapply(0:4, function(j) rowSums(items[, j * 10 + 1:10]), numeric(n))
cases <- list(
  WLSMV = function() {
    fit <- cfa(syntax, data = ordinal, ordered = names(ordinal), estimator = "WLSMV")
    cfaValues(fit, ordinal, "WLSMV")
  },
  LPA = function() {
    # The one-class diagonal model on standardized scores has a closed-form ML fit.
    p <- ncol(scores)
    one <- -n * p / 2 * (1 + log(2 * pi * (n - 1) / n))
    two <- profiles(scores, offsets = seq(.2, 1, length.out = 20))
    c(one, 4*p - 2*one, 2*p*log(n) - 2*one, two)
  }
)
if ("--precision" %in% commandArgs(TRUE)) {
  source("precision/big5.R")
  quit(status = 0)
}
methods <- strsplit(Sys.getenv("BIG5_METHODS", "WLSMV,LPA"), ",", fixed = TRUE)[[1]]
stopifnot(length(methods) > 0, all(methods %in% names(cases)), !anyDuplicated(methods))
for (method in methods) {
  for (round in 0:7) {
    start <- clock()
    result <- cases[[method]]()
    elapsed <- clock() - start
    stopifnot(elapsed > 0, all(is.finite(result)))
    if (round == 0) {
      reference <- result
      message(method, " ", paste(signif(head(result, 7), 10), collapse = " "))
    } else stopifnot(isTRUE(all.equal(result, reference, tolerance = 1e-12)))
    cat(sprintf("%s,%d,%.3f\n", method, round, elapsed))
  }
}
