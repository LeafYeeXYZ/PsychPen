analyze <- function() {
  p <- sum(sizes)
  factors <- paste0("F", seq_along(sizes))
  items <- names(dat)[seq_len(p)]
  blocks <- split(items, rep(seq_along(sizes), sizes))
  model <- paste(factors, "=~", vapply(blocks, paste, character(1), collapse = " + "), collapse = "\n")
  ordinal <- estimator == "WLSMV"
  grouped <- groupCount > 1
  if (grouped) {
    names(dat)[p + 1L] <- "Grp"
    dat$Grp <- factor(dat$Grp, levels = seq_len(groupCount))
  }
  fit <- function(syntax, equal = character(0)) {
    if (ordinal && grouped) {
      # Wu & Estabrook (2016) 识别法。约束阈值时同步释放相应的截距及残差尺度。
      refine <- refineBinary && length(equal)==3L
      return(semTools::measEq.syntax(configural.model = syntax, data = dat, ordered = items,
        parameterization = "theta", ID.fac = "std.lv", ID.cat = "Wu.Estabrook.2016",
        group = "Grp", group.label = levels(dat$Grp), group.equal = equal,
        estimator = estimator, optim.method = if(refine) "BFGS" else "nlminb",
        control = if(refine) list(reltol=1e-14,maxit=10000) else list(), return.fit = TRUE))
    }
    lavaan::cfa(syntax, data = dat, estimator = estimator, missing = missingMethod,
      # Mplus 兼容模式会默认约束多组载荷和截距。形态等价模型须从组间自由估计起步。
      mimic = if (ordinal || grouped) "lavaan" else "Mplus", meanstructure = TRUE,
      ordered = if (ordinal) items else NULL, parameterization = if (ordinal) "theta" else "delta",
      # lavaan 默认按首个观测出现的顺序分组，这里显式采用前端编码的顺序。
      group = if (grouped) "Grp" else NULL,
      group.label = if (grouped) levels(dat$Grp) else NULL, group.equal = equal)
  }
  usable <- function(f) !is.null(f) && isTRUE(lavaan::lavInspect(f, "converged"))
  measures <- function(f) {
    if (!usable(f)) return(c(0, rep(NA_real_, 11L)))
    c(1 + as.numeric(isTRUE(lavaan::lavInspect(f, "post.check"))), modelMeasures(f,estimator))
  }
  target <- fit(model)
  if (!usable(target)) return(list(error = 1))
  estimates <- lavaan::parameterEstimates(target, standardized = TRUE)
  if (!grouped) estimates$group <- 1L
  load <- estimates[estimates$op == "=~", ]
  corr <- estimates[estimates$op == "~~" & estimates$lhs != estimates$rhs &
                      estimates$lhs %in% factors & estimates$rhs %in% factors, ]
  output <- list(
    n = as.numeric(lavaan::lavInspect(target, "nobs")),
    fit = measures(target),
    loadings = with(load, cbind(group, match(lhs, factors), match(rhs, items), est, se, z, pvalue, std.all))
  )
  if (nrow(corr)) output$correlations <- with(corr, cbind(group, match(lhs, factors), match(rhs, factors), std.all))
  # 单归属且残差独立，按完全标准化载荷计算等权合成分数的信度。
  if (output$fit[1] == 2) {
    output$quality <- do.call(rbind,lapply(seq_len(groupCount),function(g) {
      t(vapply(seq_along(factors),function(j) {
        lambda <- load$std.all[load$group==g & load$lhs==factors[j]]
        num <- sum(lambda)^2
        c(g,j,num/(num+sum(1-lambda^2)),mean(lambda^2),as.numeric(any(lambda<0)))
      },numeric(5)))
    }))
  }
  if (length(factors)>1L) {
    raw <- lavaan::lavInspect(target,"sampstat")
    if (!grouped) raw <- list(raw)
    output$htmt <- do.call(rbind,lapply(seq_along(raw),function(g) {
      r <- abs(cov2cor(raw[[g]]$cov[items,items,drop=FALSE]))
      mono <- vapply(blocks,function(keys) {
        z <- r[keys,keys]
        mean(z[lower.tri(z)])
      },numeric(1))
      t(combn(length(factors),2,function(ix) {
        denom <- sqrt(prod(mono[ix]))
        value <- if(is.finite(denom) && denom>0) mean(r[blocks[[ix[1]]],blocks[[ix[2]]]])/denom else NA_real_
        c(g,ix,value)
      }))
    }))
  }
  if (compare && length(factors) > 1L) {
    single <- tryCatch(fit(paste("F1 =~", paste(items, collapse = " + "))), error = function(e) NULL)
    output$single <- measures(single)
    rm(single)
  }
  if (grouped && any(steps > 0L)) {
    previous <- target
    constraints <- if (ordinal) c("thresholds", "loadings", "intercepts", "residuals") else
      c("loadings", "intercepts", "residuals")
    for (i in steps[steps > 0L]) {
      nextFit <- tryCatch(fit(model, constraints[seq_len(i)]), error = function(e) NULL)
      key <- paste0("step", i)
      output[[key]] <- measures(nextFit)
      if (!usable(nextFit)) break
      diff <- tryCatch({
        comparison <- lavaan::lavTestLRT(previous, nextFit)
        c(comparison[2L, "Chisq diff"], comparison[2L, "Df diff"], comparison[2L, "Pr(>Chisq)"])
      }, error = function(e) rep(NA_real_, 3L))
      if (length(diff) == 3L) output[[paste0("diff", i)]] <- diff
      if (constraints[i]=="intercepts" && output[[key]][1]==2) {
        pars <- lavaan::parameterEstimates(nextFit,ci=TRUE)
        means <- pars[pars$lhs %in% factors & pars$op=="~1" & pars$group>1,]
        if (nrow(means) && all(is.finite(means$se) & means$se>0)) {
          output$means <- with(means,cbind(group,match(lhs,factors),est,se,z,pvalue,ci.lower,ci.upper,p.adjust(pvalue,"holm")))
        }
      }
      previous <- nextFit
    }
  }
  output
}
output <- suppressWarnings(analyze())
