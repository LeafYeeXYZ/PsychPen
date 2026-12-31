# R and webR run the same script on the same numeric files.
source("io.R")
suppressPackageStartupMessages({
  library(nlme)
  library(lavaan)
  library(nortest)
  library(MASS)
  library(nnet)
  library(Ckmeans.1d.dp)
})
versions <- paste(getRversion(), packageVersion("nlme"), packageVersion("lavaan"),
                  packageVersion("nortest"), packageVersion("MASS"), packageVersion("nnet"),
                  packageVersion("Ckmeans.1d.dp"), sep = "/")

# Shrout-Fleiss ICCs from the balanced two-way ANOVA.
icc <- function(y) {
  n <- nrow(y)
  k <- ncol(y)
  fit <- anova(lm(c(y) ~ factor(row(y)) + factor(col(y))))
  b <- fit[1, 3]
  j <- fit[2, 3]
  e <- fit[3, 3]
  within <- (j + (n - 1) * e) / n
  c((b - within) / (b + (k - 1) * within),
    (b - e) / (b + (k - 1) * e + k * (j - e) / n),
    (b - e) / (b + (k - 1) * e),
    1 - within / b, (b - e) / (b + (j - e) / n), 1 - e / b)
}

# Delta method using the covariance of multinomial proportions.
kappaTest <- function(tab, exponent = 0) {
  freq <- prop.table(tab)
  k <- nrow(freq)
  w <- if (exponent == 0) diag(k) else 1 - (abs(row(tab) - col(tab)) / (k - 1))^exponent
  observed <- sum(w * freq)
  expected <- sum(w * outer(rowSums(freq), colSums(freq)))
  value <- (observed - expected) / (1 - expected)
  de <- outer(c(w %*% colSums(freq)), c(t(w) %*% rowSums(freq)), "+")
  grad <- c((w + (value - 1) * de) / (1 - expected))
  v <- diag(c(freq)) - tcrossprod(c(freq))
  se <- sqrt(drop(t(grad) %*% v %*% grad) / sum(tab))
  c(value, se, value + qnorm(c(.025, .975)) * se)
}

# The most extreme 27% at either end, with tied scores sharing their weight.
reverseItems <- function(items) {
  items[,4:6] <- 3 - items[,4:6]
  total <- rowSums(items)
  m <- round(.27 * length(total))
  weight <- function(x) {
    first <- rank(x, ties.method = "min")
    last <- rank(x, ties.method = "max")
    pmin(1, pmax(0, (m - first + 1) / (last - first + 1)))
  }
  contrast <- weight(-total) - weight(total)
  c(alpha(items), mean(total), sd(total),
    vapply(1:6, function(i) cor(items[,i], total - items[,i]), 0),
    drop(crossprod(contrast, items)) / (3*m))
}

rocTest <- function(a, b) {
  wins <- outer(a, b, ">") + .5 * outer(a, b, "==")
  area <- mean(wins)
  se <- sqrt(var(rowMeans(wins)) / length(a) + var(colMeans(wins)) / length(b))
  c(area, se, area + qnorm(c(.025, .975)) * se)
}

alpha <- function(x) {
  covs <- cov(x)
  ncol(x) / (ncol(x) - 1) * (1 - sum(diag(covs)) / sum(covs))
}

# Matched resamples. Both implementations draw whole rows with replacement.
indirect <- function(x, m, y, w, moderated) {
  n <- length(x)
  wc <- w - mean(w)
  a <- if (moderated) cbind(1, x, wc, x * wc) else cbind(1, x)
  b <- if (moderated) cbind(1, x, m) else cbind(1, x, m, w)
  estimate <- function(i) {
    u <- lm.fit(a[i, ], m[i])$coefficients
    v <- lm.fit(b[i, ], y[i])$coefficients
    if (moderated) return(u[4] * v[3])
    u[2] * v[3] + lm.fit(a[i, ], w[i])$coefficients[2] * v[4]
  }
  set.seed(2026)
  draws <- replicate(100, estimate(sample.int(n, replace = TRUE)))
  c(estimate(seq_len(n)), sd(draws), quantile(draws, c(.025, .975)))
}

mixed <- function(y, x, id, slope) {
  d <- data.frame(y, x, id = factor(id))
  base <- lme(y ~ 1, random = ~ 1 | id, data = d, method = "REML")
  fit <- lme(y ~ x, random = if (slope) ~ x | id else ~ 1 | id,
             data = d, method = "REML")
  g <- as.matrix(base$modelStruct$reStruct[[1]])[1, 1]
  v <- as.matrix(fit$modelStruct$reStruct[[1]]) * fit$sigma^2
  c(g / (1 + g), summary(fit)$tTable[, 1:2], as.numeric(logLik(fit)),
    fit$sigma^2, v[1, 1], if (slope) c(v[2, 2], v[1, 2]))
}

# Parallel analysis on reduced correlations, with one-factor MINRES communalities.
communalities <- function(r) {
  objective <- function(psi) {
    diag(r) <- 1 - psi
    .5 * sum(eigen(r, symmetric = TRUE, only.values = TRUE)$values[-1]^2)
  }
  grad <- function(psi) {
    diag(r) <- 1 - psi
    ev <- eigen(r, symmetric = TRUE)
    psi - 1 + ev$values[1] * ev$vectors[, 1]^2
  }
  fit <- optim(1 / diag(solve(r)), objective, grad, method = "L-BFGS-B",
               lower = .005, upper = 1)
  stopifnot(fit$convergence == 0)
  1 - fit$par + grad(fit$par)
}
commonRoots <- function(r) {
  diag(r) <- communalities(r)
  eigen(r, symmetric = TRUE, only.values = TRUE)$values
}
efa <- function(items) {
  r <- cor(items)
  p <- ncol(items)
  n <- nrow(items)
  off <- lower.tri(r)
  ss <- sum(r[off]^2)
  kmo <- ss / (ss + sum(cov2cor(solve(r))[off]^2))
  chi <- -log(det(r)) * (n - 1 - (2 * p + 5) / 6)
  set.seed(2026)
  sim <- replicate(10, commonRoots(cor(matrix(rnorm(n * p), n))))
  suggest <- sum(cumprod(commonRoots(r) > apply(sim, 1, quantile, .95)))
  fit <- factanal(items, 1, rotation = "none")
  c(kmo, chi, fit$loadings[, 1], eigen(r, symmetric = TRUE)$values, suggest)
}
# Report each program’s default fit for the same model and estimator.
cfaValues <- function(fit, data, estimator) {
  n <- nrow(data)
  stopifnot(lavInspect(fit, "converged"), lavInspect(fit, "post.check"), lavInspect(fit, "nobs") == n)
  keys <- c("chisq", "df", "pvalue", "cfi", "tli", "rmsea")
  if (estimator != "ML") keys <- paste0(keys, ".scaled")
  values <- fitMeasures(fit, c(keys, "srmr", if (estimator != "WLSMV") c("aic", "bic")))
  # Use R's upper tail directly to preserve very small probabilities.
  values[3] <- pchisq(values[1], values[2], lower.tail = FALSE)
  tab <- parameterEstimates(fit, standardized = TRUE)
  loads <- tab[tab$op == "=~", ]
  stopifnot(identical(loads$rhs, names(data)))
  free <- duplicated(loads$lhs)
  c(values, loads$std.all, loads$est[free], loads$se[free])
}

confirm <- function(hs, estimator, returnFit = FALSE) {
  syntax <- "visual =~ x1 + x2 + x3
             textual =~ x4 + x5 + x6
             speed =~ x7 + x8 + x9"
  fit <- cfa(syntax, data = hs, estimator = estimator)
  if (returnFit) return(fit)
  cfaValues(fit, hs, estimator)
}

itemModel <- function(items, ordinal, returnFit = FALSE) {
  syntax <- "N =~ N1 + N2 + N3 + N4 + N5"
  fit <- if (ordinal) {
    cfa(syntax, data = items, ordered = names(items), estimator = "WLSMV")
  } else {
    cfa(syntax, data = items, estimator = "MLR", missing = "fiml")
  }
  if (returnFit) return(fit)
  cfaValues(fit, items, if (ordinal) "WLSMV" else "MLR")
}

# Independent maximum likelihood fit via BFGS, with analytic scores.
# Two equally dispersed diagonal normal components on standardized indicators.
profiles <- function(dat, returnFit = FALSE, offsets = seq(.2, 1, by = .2), control = list()) {
  z <- scale(dat)
  n <- nrow(z)
  p <- ncol(z)
  model <- function(theta, type) {
    mix <- plogis(theta[1])
    mu <- matrix(theta[2:(2*p+1)], 2, byrow = TRUE)
    v <- exp(tail(theta, p))
    a <- sweep(z, 2, mu[1, ])
    b <- sweep(z, 2, mu[2, ])
    norm <- sum(log(2 * pi * v))
    left <- log(mix) - .5 * (norm + drop(a^2 %*% (1/v)))
    right <- log1p(-mix) - .5 * (norm + drop(b^2 %*% (1/v)))
    top <- pmax(left, right)
    joint <- top + log(exp(left - top) + exp(right - top))
    if (type == 1) return(-sum(joint))
    q <- plogis(left - right)
    if (type == 4) return(q)
    if (type == 2) return(-c(sum(q) - n * mix, colSums(q * a) / v, colSums((1-q) * b) / v,
                             .5 * (colSums(q * a^2 + (1-q) * b^2) / v - n)))
    1 + mean(q * log(q) + (1 - q) * log1p(-q)) / log(2)
  }
  starts <- lapply(offsets, function(s) {
    init <- c(0, rep(c(-s, s), each = p), rep(0, p))
    optim(init, function(t) model(t, 1), function(t) model(t, 2),
          method = "BFGS", control = control)
  })
  stopifnot(all(vapply(starts, function(s) s$convergence == 0, TRUE)))
  best <- starts[[which.min(vapply(starts, function(s) s$value, 0))]]
  if (returnFit) return(list(theta = best$par, q = model(best$par, 4), ll = -best$value))
  ll <- -best$value
  k <- length(best$par)
  c(ll, 2*k - 2*ll, k*log(n) - 2*ll, model(best$par, 3))
}

# Fit the same joint ML model in both engines, including exogenous variances.
structural <- function(data, syntax, terms, grouped = FALSE) {
  fit <- sem(syntax, data = data, estimator = "ML", fixed.x = FALSE,
             meanstructure = TRUE, group = if (grouped) "g" else NULL)
  stopifnot(lavInspect(fit, "converged"), lavInspect(fit, "post.check"))
  tab <- parameterEstimates(fit, standardized = TRUE)
  tab <- tab[match(terms, tab$label), ]
  values <- c(t(as.matrix(tab[c("est", "se", "z", "std.all")])))
  if (!grouped) return(c(values, fitMeasures(fit, c("chisq", "df"))))
  equal <- sem("x1 ~ x0\nx2 ~ x0 + x1", data = data, estimator = "ML", fixed.x = FALSE,
               meanstructure = TRUE, group = "g", group.equal = "regressions")
  stopifnot(lavInspect(equal, "converged"), lavInspect(equal, "post.check"))
  # The two groups are independent. Contrast the three slopes in group order.
  slopes <- tab[1:3, ]
  other <- tab[6:8, ]
  delta <- other$est - slopes$est
  se <- sqrt(other$se^2 + slopes$se^2)
  c(values, c(rbind(delta, se, delta / se)), fitMeasures(equal, c("chisq","df")) -
    fitMeasures(fit, c("chisq","df")))
}

factorialModels <- function() {
  students <- readSample("HSFactors")
  for (key in c("sex", "school", "grade")) {
    students[[key]] <- factor(students[[key]])
    contrasts(students[[key]]) <- contr.sum(nlevels(students[[key]]))
  }
  words <- readSample("WordConditions")
  recall <- expand.grid(Subject = factor(seq_len(nrow(words))), Frequent = c("Yes", "No"),
                        Abstract = c("Yes", "No"))
  recall$Percent <- as.vector(as.matrix(words))
  list(
    Factorial = function() {
      model <- lm(x1 ~ sex * school * grade, students)
      tests <- drop1(model, scope = ~., test = "F")[-1, ]
      ss <- tests[["Sum of Sq"]]
      df <- tests$Df
      error <- deviance(model)
      residual <- df.residual(model)
      c(t(cbind(ss, df, ss / df, tests[["F value"]], tests[["Pr(>F)"]], ss / (ss + error))),
        error, residual, error / residual)
    },
    FactorialRM = function() {
      fit <- summary(aov(Percent ~ Abstract * Frequent + Error(Subject / (Abstract * Frequent)),
                         data = recall))
      unlist(lapply(fit[-1], function(stratum) {
        tab <- stratum[[1]]
        ss <- tab[1, 2]
        c(ss, tab[1, 1], tab[1, 3], tab[1, 4], tab[1, 5], ss / (ss + tab[2, 2]),
          tab[2, 2], tab[2, 1], tab[2, 3])
      }))
    }
  )
}

models <- function() {
  factorial <- factorialModels()
  d <- readSample("NeuroCog")
  x <- d$Speed
  m <- d$Attention
  y <- d$Memory
  w <- d$Verbal
  age <- d$Age
  g <- factor(d$group)
  successes <- sum(d$male)
  h <- factor(d$male)
  contrasts(g) <- contr.sum(nlevels(g))
  contrasts(h) <- contr.sum(nlevels(h))
  event <- as.numeric(g == 1)
  a <- x[event == 1]
  b <- x[event == 0]
  groups <- split(x, g)
  cross <- table(g, h)
  v <- readSample("Vocab")
  s <- readSample("sat.act")
  pairs <- split(s, s$gender)
  visits <- readSample("schizophrenia2")
  paired <- table(visits$first, visits$last)
  an <- readSample("anorexia")
  arm <- factor(an$group)
  contrasts(arm) <- contr.sum(nlevels(arm))
  growth <- as.matrix(readSample("VocabGrowth"))
  g8 <- growth[, 1]
  g9 <- growth[, 2]
  words <- readSample("WordMemory")
  responses <- readSample("VerbAgg")
  binary <- table(responses$male, responses$yes)
  events <- binary[,2]
  totals <- rowSums(binary)
  trial <- readSample("Garcia")
  anxiety <- readSample("StressAnxiety")
  recall <- readSample("Friendly")
  recall$group <- factor(recall$group)
  presentations <- split(recall$correct, recall$group)
  jury <- readSample("MockJury")
  attrGroup <- factor(jury$appearance)
  crime <- factor(jury$crime)
  contrasts(attrGroup) <- contr.sum(nlevels(attrGroup))
  contrasts(crime) <- contr.sum(nlevels(crime))
  health <- readSample("AddHealth")
  health$grade <- factor(health$grade)
  psg <- as.matrix(readSample("sleep_disorder_df"))
  symptoms <- as.matrix(readSample("ADHD_df"))
  mood <- as.matrix(readSample("small.msq"))
  couples <- xtabs(count ~ h + w, readSample("SexualFun"))
  long <- readSample("sleepstudy")
  schools <- readSample("MathAchieve")
  personality <- readSample("bfi")
  allItems <- readSample("bfiAll")
  items <- as.matrix(personality)
  halves <- cbind(items[,1] + items[,3], items[,2] + items[,4])
  hs <- readSample("HS1939")
  paths <- data.frame(x,m,y)
  measurement <- "A =~ x1 + x2 + x3
                  B =~ x4 + x5 + x6
                  C =~ x7 + x8 + x9"
  mediation <- "ind := a*b
                tot := direct + a*b"
  abc <- paste(measurement, "B ~ a*A; C ~ b*B + direct*A", mediation, sep = "\n")
  acb <- paste(measurement, "C ~ a*A; B ~ b*C + direct*A", mediation, sep = "\n")
  latentTerms <- c("a","b","direct","ind","tot")
  serial <- "x1 ~ a*x0
             x2 ~ b*x1
             x3 ~ cc*x2 + direct*x0
             ab := a*b
             bc := b*cc
             abc := a*b*cc
             tot := direct+a*b*cc"
  serialTerms <- c("a","b","cc","direct","ab","bc","abc","tot")
  cognitive <- data.frame(x0=x,x1=m,x2=y,x3=w)
  grades <- setNames(as.data.frame(growth), paste0("x",0:3))
  bySex <- data.frame(x0=x,x1=m,x2=y,g=d$male)
  grouped <- "x1 ~ c(a0,a1)*x0
              x2 ~ c(d0,d1)*x0 + c(b0,b1)*x1
              ind0 := a0*b0
              tot0 := d0+a0*b0
              ind1 := a1*b1
              tot1 := d1+a1*b1"
  groupTerms <- c("a0","d0","b0","ind0","tot0","a1","d1","b1","ind1","tot1")
  tTest <- function(t) c(t$statistic, t$parameter, t$p.value, t$conf.int)
  fTest <- function(t) c(t$statistic, t$parameter, t$p.value)
  zTest <- function(estimate, se, null = 0) {
    z <- (estimate - null) / se
    c(estimate, se, z, 2 * pnorm(-abs(z)), estimate + qnorm(c(.025,.975)) * se)
  }
  binaryConditions <- symptoms[,1:3]
  rankTest <- function(t) c(t$statistic, t$p.value)
  pearson <- function(x, y) {
    test <- cor.test(x, y)
    c(test$estimate, test$statistic, test$p.value, test$conf.int)
  }
  spearman <- function(x, y) {
    test <- cor.test(x, y, method = "spearman", exact = FALSE)
    c(test$estimate, test$p.value)
  }
  linear <- function(model) {
    fit <- summary(model)
    c(fit$coefficients[, 1:2], fit$r.squared, fit$adj.r.squared)
  }
  list(
    Describe = function() {
      q <- v$vocabulary
      counts <- table(q)
      c(mean(q), sd(q), median(q), quantile(q,c(.25,.75)), range(q), length(counts),
        as.numeric(names(which.max(counts))))
    },
    Extended = function() {
      u <- x - mean(x)
      scale <- sqrt(mean(u^2))
      c(sd(x)/sqrt(length(x)), t.test(x)$conf.int, IQR(x), sd(x)/mean(x),
        mad(x, constant=1), mean((u/scale)^3), mean((u/scale)^4)-3,
        quantile(x, .9), 100*mean(x<=40))
    },
    Box = function() {
      x <- responses$anger
      q <- quantile(x, c(.25, .5, .75))
      margin <- 1.5 * (q[3] - q[1])
      keep <- x >= q[1] - margin & x <= q[3] + margin
      c(min(x[keep]), q, max(x[keep]), sum(!keep))
    },
    QQ = function() {
      p <- (1:99) / 100
      q <- quantile(scale(responses$anger), p)
      c(rbind(qnorm(p), q)[, c(1, 50, 99)])
    },
    KMeans = function() {
      fit <- Ckmeans.1d.dp(v$vocabulary, 3)
      c(fit$size, fit$centers)
    },
    Frequency = function() {
      test <- chisq.test(table(g))
      c(fTest(test), sqrt(test$statistic / length(x)))
    },
    Independence = function() {
      test <- chisq.test(cross)
      c(fTest(test), sqrt(test$statistic / sum(cross)))
    },
    Fisher = function() fisher.test(binary)$p.value,
    Binomial = function() {
      fit <- binom.test(successes, length(x), p = .6)
      c(fit$estimate, fit$p.value, fit$conf.int)
    },
    Proportions = function() {
      fit <- prop.test(events, totals)
      c(fit$estimate[1] - fit$estimate[2], fit$statistic, fit$p.value, fit$conf.int)
    },
    McNemar = function() {
      test <- mcnemar.test(paired)
      c(rankTest(test), binom.test(paired[1,2], sum(paired[row(paired) != col(paired)]))$p.value)
    },
    OneSample = function() tTest(t.test(s$ACT, mu = 20)),
    Student = function() tTest(t.test(a, b, var.equal = TRUE)),
    Paired = function() tTest(t.test(g9, g8, paired = TRUE)),
    Welch = function() tTest(t.test(a, b)),
    ANOVA = function() fTest(oneway.test(x ~ g, var.equal = TRUE)),
    WelchANOVA = function() fTest(oneway.test(x ~ g)),
    Tukey = function() {
      tab <- TukeyHSD(aov(correct ~ group, recall))$group
      c(rbind(-tab[,1], (tab[,3] - tab[,2]) / 2, tab[,4]))
    },
    GamesHowell = function() {
      unlist(combn(presentations, 2, function(pair) {
        n <- lengths(pair)
        v <- vapply(pair, var, 0) / n
        df <- sum(v)^2 / sum(v^2/(n-1))
        delta <- mean(pair[[1]]) - mean(pair[[2]])
        se <- sqrt(sum(v)/2)
        q <- abs(delta)/se
        width <- qtukey(.95, length(presentations), df) * se
        c(delta, df, q, ptukey(q, length(presentations), df, lower.tail = FALSE),
          delta-width, delta+width)
      }))
    },
    Adjustment = function() {
      p <- combn(presentations, 2, function(pair) t.test(pair[[1]], pair[[2]])$p.value)
      c(p.adjust(p, "holm"), p.adjust(p, "BH"))
    },
    Repeated = function() {
      fit <- anova(lm(c(growth) ~ factor(row(growth)) + factor(col(growth))))
      unlist(fit[2,4:5])
    },
    TwoWay = function() {
      tests <- drop1(lm(x ~ g*h), scope = ~., test = "F")
      c(t(as.matrix(tests[2:4, 5:6])))
    },
    Jury = function() {
      tests <- drop1(lm(jury$years ~ attrGroup*crime), scope = ~., test = "F")
      c(t(as.matrix(tests[2:4, 5:6])))
    },
    Factorial = factorial$Factorial,
    FactorialRM = factorial$FactorialRM,
    MixedANOVA = function() {
      between <- anova(lm(I(an$Prewt + an$Postwt) ~ arm))
      within <- summary(lm(I(an$Postwt - an$Prewt) ~ arm))
      t <- within$coefficients[1, ]
      c(unlist(between[1,4:5]), t[3]^2, t[4], unlist(anova(lm(I(an$Postwt - an$Prewt) ~ arm))[1,4:5]))
    },
    ANCOVA = function() {
      fit <- anova(lm(an$Postwt ~ an$Prewt + arm))
      c(fit[2,4],fit[2,1],fit[3,1],fit[2,5])
    },
    MANOVA = function() summary(manova(cbind(x,m,y) ~ g), test = "Pillai")$stats[1,2:6],
    Grades = function() summary(manova(cbind(depression, anxiety) ~ grade, data = health,
                                       contrasts = list(grade = "contr.sum")), test = "Pillai")$stats[1,2:6],
    ZOne = function() zTest(mean(x), 10/sqrt(length(x)), 20),
    ZTwo = function() zTest(mean(a)-mean(b), sqrt(100/length(a) + 144/length(b))),
    Variance = function() {
      v <- var(x)
      df <- length(x)-1
      stat <- df*v/100
      p <- 2*min(pchisq(stat, df), pchisq(stat, df, lower.tail=FALSE))
      c(v, stat, df, p, df*v/qchisq(c(.975,.025),df))
    },
    VarianceRatio = function() {
      fit <- var.test(a, b)
      c(fit$estimate, fTest(fit), fit$conf.int)
    },
    Mood = function() {
      center <- median(x)
      c(center, fTest(chisq.test(table(g, x > center))))
    },
    Cochran = function() fTest(friedman.test(binaryConditions)),
    KS2 = function() rankTest(ks.test(a,b)),
    MannWhitney = function() rankTest(wilcox.test(a,b)),
    Sign = function() {
      pos <- sum(words$common > words$rare)
      neg <- sum(words$common < words$rare)
      fit <- binom.test(pos, pos + neg)
      c(pos, neg, nrow(words) - pos - neg, fit$estimate, fit$p.value, fit$conf.int)
    },
    Wilcoxon = function() {
      diff <- words$common - words$rare
      rankTest(wilcox.test(diff[diff != 0]))
    },
    Kruskal = function() rankTest(kruskal.test(groups)),
    Friedman = function() rankTest(friedman.test(growth)),
    Shapiro = function() rankTest(shapiro.test(s$ACT)),
    Lilliefors = function() rankTest(lillie.test(s$ACT)),
    Moments = function() {
      u <- s$ACT - mean(s$ACT)
      n <- length(u)
      z <- u / sqrt(mean(u^2))
      moment <- function(m, se) c(m, m/se, 2 * pnorm(-abs(m/se)))
      c(moment(mean(z^3), sqrt(6/n)), moment(mean(z^4)-3, sqrt(24/n)))
    },
    Levene = function() fTest(oneway.test(abs(x - ave(x,g)) ~ g, var.equal = TRUE)),
    PointBiserial = function() pearson(x, d$male),
    Phi = function() {
      fit <- chisq.test(binary, correct=FALSE)
      c(cor(responses$male, responses$yes), rankTest(fit), fisher.test(binary)$p.value)
    },
    KendallW = function() {
      fit <- friedman.test(t(psg))
      c(fit$statistic / (ncol(psg)*fit$parameter), fTest(fit))
    },
    Pearson = function() pearson(s$SATV, s$SATQ),
    Kendall = function() {
      fit <- cor.test(x, m, method="kendall")
      c(fit$estimate, fit$p.value)
    },
    Spearman = function() spearman(s$SATV, s$SATQ),
    Partial = function() {
      fit <- lm(cbind(SATV, SATQ) ~ age + ACT, s)
      r <- cor(resid(fit))[1,2]
      df <- df.residual(fit) - 1
      t <- r * sqrt(df / (1 - r^2))
      c(r, t, 2 * pt(-abs(t), df), tanh(atanh(r) + qnorm(c(.025,.975)) / sqrt(df - 1)))
    },
    CompareR = function() {
      r <- vapply(pairs, function(d) cor(d$SATV, d$SATQ), 0)
      z <- -diff(atanh(r)) / sqrt(sum(1 / (vapply(pairs,nrow,0) - 3)))
      c(r, -diff(r), z, 2 * pnorm(-abs(z)))
    },
    Logistic = function() {
      fit <- glm(event ~ x + age, family = binomial())
      stopifnot(fit$converged)
      c(summary(fit)$coefficients[, 1:2], fit$null.deviance - fit$deviance, AIC(fit), BIC(fit))
    },
    Ordinal = function() {
      fit <- polr(ordered(N5) ~ N1 + N2, personality)
      stopifnot(fit$convergence == 0)
      c(coef(fit), fit$zeta, AIC(fit), BIC(fit))
    },
    Multinomial = function() {
      fit <- multinom(g ~ x + age, trace = FALSE)
      stopifnot(fit$convergence == 0)
      c(t(coef(fit)), AIC(fit), BIC(fit))
    },
    ROC = function() rocTest(a,b),
    SimpleOLS = function() linear(lm(vocabulary ~ education, v)),
    Quadratic = function() coef(lm(anxiety ~ stress + I(stress^2), anxiety)),
    OLS = function() linear(lm(ACT ~ SATV + SATQ + age, s)),
    Stepwise = function() {
      terms <- c("SATV", "SATQ", "age", "gender")
      selected <- character()
      fit <- lm(ACT ~ 1, s)
      while (length(selected) < length(terms)) {
        remaining <- setdiff(terms, selected)
        tests <- add1(fit, scope = remaining, test = "F")[-1, "Pr(>F)"]
        index <- which.min(tests)
        if (tests[index] >= .05) break
        selected <- c(selected, remaining[index])
        fit <- lm(reformulate(selected, "ACT"), s)
      }
      c(match(selected, terms), linear(fit))
    },
    Blocks = function() {
      base <- lm(ACT ~ age, s)
      full <- lm(ACT ~ age + SATV + SATQ, s)
      c(summary(full)$r.squared - summary(base)$r.squared, unlist(anova(base,full)[2,5:6]))
    },
    Mediation = function() {
      a <- coef(lm(m ~ x))[2]
      b <- coef(lm(y ~ x + m))
      c(a, b[3], b[2], a * b[3], coef(lm(y ~ x))[2])
    },
    Parallel = function() indirect(x,m,y,w,FALSE),
    Moderation = function() {
      fit <- lm(y ~ x*w)
      L <- cbind(0,1,0,mean(w) + c(-1,0,1)*sd(w))
      c(t(cbind(L %*% coef(fit), sqrt(diag(L %*% vcov(fit) %*% t(L))))))
    },
    Conditional = function() indirect(trial$prot2,trial$respappr,trial$liking,trial$sexism,TRUE),
    HLM = function() mixed(schools$MathAch,schools$SES,schools$School,FALSE),
    LMM = function() mixed(long$Reaction,long$Days,long$Subject,TRUE),
    ICC = function() icc(growth),
    Scoring = function() icc(psg),
    Kappa = function() kappaTest(paired),
    Weighted = function() c(kappaTest(couples, 1), kappaTest(couples, 2)),
    Items = function() {
      total <- rowSums(items)
      c(alpha(items), mean(total), sd(total),
        vapply(1:5, function(i) cor(items[,i], total - items[,i]), 0),
        vapply(1:5, function(i) alpha(items[,-i]), 0))
    },
    Reverse = function() reverseItems(mood),
    Retest = function() cor(g8,g9),
    Split = function() {
      r <- cor(halves)[1,2]
      2 * r / (1 + r)
    },
    Alpha = function() alpha(items),
    Dichotomous = function() alpha(symptoms),
    Omega = function() {
      r <- cor(items)
      1 - sum(1 - communalities(r)) / sum(r)
    },
    EFA = function() efa(items),
    CFA = function() confirm(hs, "MLR"),
    CFAml = function() confirm(hs, "ML"),
    FIML = function() itemModel(allItems, FALSE),
    WLSMV = function() itemModel(personality, TRUE),
    SEM = function() {
      fit <- sem("m ~ x\ny ~ x + m", data = paths, estimator = "ML")
      stopifnot(lavInspect(fit, "converged"))
      tab <- parameterEstimates(fit)
      b <- tab$est[tab$op == "~"]
      c(b, tab$se[tab$op == "~"], b[1] * b[3], b[2] + b[1] * b[3])
    },
    SEMABC = function() structural(hs, abc, latentTerms),
    SEMACB = function() structural(hs, acb, latentTerms),
    SEMSerial = function() structural(cognitive, serial, serialTerms),
    SEMGrowth = function() structural(grades, serial, serialTerms),
    SEMGroups = function() structural(bySex, grouped, groupTerms, TRUE),
    LPA = function() profiles(cbind(x,m,y,w)),
    Power = function() {
      d <- abs(mean(g9 - g8)) / sd(g9 - g8)
      n <- ceiling(power.t.test(delta = d, sd = 1, power = .8, type = "paired", strict = TRUE)$n)
      c(n, power.t.test(delta = d, sd = 1, n = n, type = "paired", strict = TRUE)$power)
    },
    SpearmanLarge = function() spearman(v$education,v$vocabulary),
    PearsonLarge = function() pearson(v$education,v$vocabulary)
  )
}

clock <- function() as.numeric(Sys.time()) * 1000
measure <- function(fn, timing, includeValues) {
  before <- clock()
  values <- fn()
  first <- clock() - before
  if (includeValues) stopifnot(all(is.finite(values)))
  if (!timing) return(values)
  batch <- function(n) {
    start <- clock()
    for (i in seq_len(n)) fn()
    (clock() - start) / n
  }
  count <- 1L
  repeat {
    elapsed <- batch(count) * count
    if (elapsed >= 25) break
    count <- count * min(10, max(2, ceiling(30 / max(elapsed, 1))))
    stopifnot(count < 1e7)
  }
  rounds <- replicate(7L, batch(count))
  stopifnot(all(rounds > 0))
  c(count, first, rounds, if (includeValues) values)
}

runAll <- function(timing = TRUE, includeValues = TRUE, only = NULL) {
  stopifnot(timing || includeValues)
  callbacks <- models()
  if (!is.null(only)) callbacks <- callbacks[names(callbacks) %in% only]
  lines <- vapply(names(callbacks), function(name) {
    paste(c(name, sprintf("%.17g", measure(callbacks[[name]], timing, includeValues))), collapse = ",")
  }, "")
  paste(c(versions, lines), collapse = "\n")
}
