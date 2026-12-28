# Both native R and webR evaluate this file with the same numeric CSV inputs.
clock <- function() as.numeric(Sys.time()) * 1000
started <- clock()
suppressPackageStartupMessages({
  library(nlme)
  library(lavaan)
})
loaded <- clock()
versions <- paste(getRversion(), packageVersion("nlme"), packageVersion("lavaan"), sep = "/")

correlations <- function(data, method) {
  test <- cor.test(data$x, data$y, method = method, exact = FALSE)
  if (method == "spearman") return(c(test$estimate, test$p.value))
  c(test$estimate, test$statistic, test$p.value, test$conf.int)
}

regression <- function(data) {
  fit <- summary(lm(y ~ x + m + w, data))
  c(fit$coefficients[, 1:2], fit$r.squared, fit$adj.r.squared)
}

# Each callback returns the same unrounded fields as its JavaScript counterpart.
models <- function(d, long) {
  big <- d[rep(seq_len(nrow(d)), 50L), ]
  a <- d$post[d$group == 0]
  b <- d$post[d$group == 1]
  grades <- factor(d$grade)
  items <- as.matrix(d[c(paste0("M", 1:4), paste0("E", 1:4))])
  syntax <- "motivation =~ M1 + M2 + M3 + M4
             efficacy =~ E1 + E2 + E3 + E4"
  paths <- "m ~ x
            y ~ x + m"
  list(
    Pearson = function() correlations(d, "pearson"),
    Spearman = function() correlations(d, "spearman"),
    Welch = function() {
      test <- t.test(a, b)
      c(test$statistic, test$parameter, test$p.value, test$conf.int)
    },
    ANOVA = function() {
      test <- oneway.test(d$post ~ grades, var.equal = TRUE)
      c(test$statistic, test$parameter, test$p.value)
    },
    Alpha = function() {
      k <- ncol(items)
      k / (k - 1) * (1 - sum(apply(items, 2L, var)) / var(rowSums(items)))
    },
    OLS = function() regression(d),
    Logistic = function() {
      fit <- glm(event ~ pre + x, family = binomial(), data = d,
                 control = glm.control(epsilon = 1e-10))
      c(summary(fit)$coefficients[, 1:2], fit$null.deviance - fit$deviance, AIC(fit), BIC(fit))
    },
    Mixed = function() {
      base <- lme(score ~ 1, random = ~1 | id, data = long, method = "REML")
      fit <- lme(score ~ time + engagement, random = ~time | id, data = long, method = "REML")
      g <- as.matrix(base$modelStruct$reStruct[[1]])[1, 1]
      c(g / (1 + g), summary(fit)$tTable[, 1:2], as.numeric(logLik(fit)), fit$sigma^2)
    },
    CFA = function() {
      fit <- cfa(syntax, data = d, estimator = "MLR", meanstructure = TRUE, mimic = "Mplus")
      keys <- c("chisq.scaled", "df.scaled", "pvalue.scaled", "cfi.scaled", "tli.scaled",
                "rmsea.scaled", "srmr", "aic", "bic")
      tab <- parameterEstimates(fit)
      c(fitMeasures(fit, keys), tab$est[tab$op == "=~"], tab$se[tab$op == "=~"])
    },
    SEM = function() {
      fit <- sem(paths, data = d, estimator = "ML", meanstructure = TRUE,
                 fixed.x = FALSE, conditional.x = FALSE, auto.cov.y = FALSE, auto.cov.lv.x = FALSE)
      tab <- parameterEstimates(fit)
      b <- tab$est[tab$op == "~"]
      c(b, tab$se[tab$op == "~"], b[1] * b[3], b[2] + b[1] * b[3])
    },
    PearsonLarge = function() correlations(big, "pearson"),
    SpearmanLarge = function() correlations(big, "spearman"),
    OLSLarge = function() regression(big)
  )
}

measure <- function(fn, batch) {
  before <- clock()
  values <- fn()
  first <- clock() - before
  stopifnot(all(is.finite(values)))
  batchTime <- function() {
    start <- clock()
    for (i in seq_len(batch)) fn()
    (clock() - start) / batch
  }
  batchTime()
  rounds <- replicate(7L, batchTime())
  stopifnot(all(rounds > 0))
  paste(sprintf("%.17g", c(first, rounds, values)), collapse = ",")
}

runAll <- function(folder, batches) {
  callbacks <- models(read.csv(file.path(folder, "practice.csv")),
                      read.csv(file.path(folder, "mixed.csv")))
  stopifnot(length(batches) == length(callbacks))
  lines <- vapply(seq_along(callbacks), function(i) {
    paste(names(callbacks)[i], measure(callbacks[[i]], batches[i]), sep = ",")
  }, "")
  paste(c(paste(versions, sprintf("%.3f", started), sprintf("%.3f", loaded - started), sep = ","),
          lines), collapse = "\n")
}
