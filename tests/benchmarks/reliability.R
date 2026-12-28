# Independent package checks, separate from the timed ANOVA and nlme calls.
source("io.R")
reliability <- function(name) {
  estimates <- psych::ICC(readSample(name))$results
  stopifnot(identical(as.character(estimates$type), c("ICC1", "ICC2", "ICC3", "ICC1k", "ICC2k", "ICC3k")))
  list(icc = estimates$ICC, low = estimates[["lower bound"]], high = estimates[["upper bound"]])
}
mixed <- function(fit) {
  stopifnot(!lme4::isSingular(fit), is.null(fit@optinfo$conv$lme4$messages))
  v <- as.matrix(lme4::VarCorr(fit)[[1]])
  c(lme4::fixef(fit), sqrt(diag(as.matrix(stats::vcov(fit)))), as.numeric(logLik(fit)),
    sigma(fit)^2, v[1, 1], if (nrow(v) == 2) c(v[2, 2], v[1, 2]))
}
items <- readSample("bfi")
neuro <- readSample("NeuroCog")
# Reversing the groups makes R evaluate the small tail directly.
reverseRank <- with(neuro, wilcox.test(Speed[group != 1], Speed[group == 1]))
# Only total omega is defined for one factor.
omega <- withCallingHandlers(
  suppressMessages(psych::omega(items, nfactors = 1, plot = FALSE))$omega.tot,
  warning = function(w) {
    if (startsWith(conditionMessage(w), "Omega_h and Omega_asymptotic")) invokeRestart("muffleWarning")
  }
)
results <- list(
  rankP = reverseRank$p.value,
  Alpha = psych::alpha(items)$total$raw_alpha,
  Dichotomous = psych::alpha(readSample("ADHD_df"))$total$raw_alpha,
  Omega = omega,
  growth = reliability("VocabGrowth"),
  sleep = reliability("sleep_disorder_df"),
  HLM = mixed(lme4::lmer(MathAch ~ SES + (1 | School), data = readSample("MathAchieve"))),
  LMM = mixed(lme4::lmer(Reaction ~ Days + (Days | Subject), data = readSample("sleepstudy")))
)
jsonlite::write_json(results, "reliability.json", digits = NA)
