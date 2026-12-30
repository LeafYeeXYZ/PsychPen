# Untimed checks on public scales. Keep all fitting options at lavaan defaults
# apart from the estimator, missing-data treatment and list of ordinal items.
suppressPackageStartupMessages(library(lavaan))
source("io.R")
bfi <- read.csv("raw/bfi.csv", na.strings = c("", "NA"))
models <- list()
decimal <- function(x) sprintf("%.17g", x)
compare <- function(dataset, name, data, blocks, methods = c("ML", "MLR", "FIML", "WLSMV")) {
  items <- unlist(blocks, use.names = FALSE)
  factors <- setNames(blocks, paste0("F", seq_along(blocks)))
  syntax <- paste(names(factors), "=~", vapply(blocks, paste, "", collapse = " + "), collapse = "\n")
  data <- data[items]
  for (method in methods) {
    ordinal <- method == "WLSMV"
    fiml <- method == "FIML"
    x <- if (fiml) data[rowSums(!is.na(data)) > 0, ] else na.omit(data)
    fit <- if (ordinal) {
      lavaan::cfa(syntax, data = x, estimator = method, ordered = items)
    } else if (fiml) {
      lavaan::cfa(syntax, data = x, estimator = "MLR", missing = "fiml")
    } else {
      lavaan::cfa(syntax, data = x, estimator = method)
    }
    stopifnot(lavInspect(fit, "converged"), lavInspect(fit, "post.check"), lavInspect(fit, "nobs") == nrow(x))
    tab <- parameterEstimates(fit, standardized = TRUE)
    loads <- tab[tab$op == "=~", ]
    stopifnot(identical(loads$rhs, items))
    keys <- c("chisq", "df", "cfi", "tli", "rmsea")
    if (method != "ML") keys <- paste0(keys, ".scaled")
    measures <- fitMeasures(fit, keys)
    models[[length(models) + 1L]] <<- list(
      dataset = dataset, model = name, method = method, factors = factors, records = x,
      n = nrow(x), df = unname(measures[2]), chi = decimal(measures[1]),
      indices = decimal(measures[3:5]), loadings = decimal(loads$std.all)
    )
  }
}

for (scale in c("A", "C", "E", "N", "O")) compare("bfi", scale, bfi, list(paste0(scale, 1:5)))
compare("bfi", "EN", bfi, list(paste0("E", 1:5), paste0("N", 1:5)))
compare("bfi", "NEO", bfi, list(paste0("N", 1:5), paste0("E", 1:5), paste0("O", 1:5)))
compare("HS1939", "three-factor", readSample("HS1939"),
        list(paste0("x", 1:3), paste0("x", 4:6), paste0("x", 7:9)), c("ML", "MLR"))
compare("small.msq", "two-factor", readSample("small.msq"),
        list(c("anxious", "jittery", "nervous"), c("calm", "relaxed", "at.ease")), c("ML", "MLR", "WLSMV"))
adhd <- readSample("ADHD_df")
compare("ADHD_df", "six-item", adhd, list(c("fidget", "motor", "quiet", "runs", "seat", "talks")), "WLSMV")
compare("ADHD_df", "two-factor", adhd, list(names(adhd)[1:9], names(adhd)[10:18]), "WLSMV")
jsonlite::write_json(models, "models.json", digits = NA, auto_unbox = TRUE, na = "null")
