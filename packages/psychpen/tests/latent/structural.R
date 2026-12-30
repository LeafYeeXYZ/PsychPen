analyze <- function(){
  ng <- groupCount
  groups <- seq_len(ng)
  multi <- ng>1L
  p <- ncol(dat)-as.integer(multi)
  observed <- names(dat)[seq_len(p)]
  latent <- if(sum(sizes)>0L) paste0("F",seq_along(sizes)) else character(0)
  nodes <- c(observed,latent)
  if(multi){
    names(dat)[p+1L] <- "Grp"
    dat$Grp <- factor(dat$Grp,levels=groups)
  }
  # Keep user labels out of lavaan syntax by indexing generated names only.
  syntax <- character(0)
  items <- observed[seq_len(sum(sizes))]
  if(length(latent)){
    blocks <- split(items,rep(seq_along(sizes),sizes))
    syntax <- paste(latent,"=~",vapply(blocks,paste,character(1),collapse=" + "))
  }
  if(length(exogenous)>1L) {
    syntax <- c(syntax,combn(nodes[exogenous],2,function(x) paste(x,collapse=" ~~ ")))
  }
  if(pairs[1]>0) {
    pair <- matrix(pairs,ncol=2,byrow=TRUE)
    syntax <- c(syntax,paste(nodes[pair[,1]],"~~",nodes[pair[,2]]))
  }
  path <- paste(nodes[to],"~",nodes[from])
  fit <- function(equal){
    lavaan::sem(paste(c(syntax,path),collapse="\n"),data=dat,estimator=estimator,
      missing=missingMethod,meanstructure=TRUE,fixed.x=FALSE,conditional.x=FALSE,auto.cov.y=FALSE,auto.cov.lv.x=FALSE,
      ordered=if(estimator=="WLSMV") items else NULL,
      group=if(multi)"Grp" else NULL,group.label=if(multi)levels(dat$Grp) else NULL,
      group.equal=equal)
  }
  metric <- if(multi && length(latent)) "loadings" else character(0)
  f <- fit(metric)
  if(!isTRUE(lavaan::lavInspect(f,"converged"))) return(list(error=1))
  if(!isTRUE(lavaan::lavInspect(f,"post.check"))) return(list(error=2))
  measures <- modelMeasures(f,estimator)
  if(!is.finite(measures[2]) || measures[2]<0) return(list(error=3))
  pe <- lavaan::parameterEstimates(f,standardized=TRUE)
  if(!multi)pe$group<-1L
  pt <- lavaan::parTable(f)
  structural <- pt$op=="~"
  # Free parameter IDs index both the covariance matrix and the bootstrap columns.
  allKeys <- paste(pt$group,pt$lhs,pt$rhs)
  edges <- length(to)
  ids <- match(paste(rep(groups,each=edges),nodes[to],nodes[from]),ifelse(structural,allKeys,NA_character_))
  free <- pt$free[ids]
  allV <- lavaan::lavInspect(f,"vcov")
  if(!length(allV)||anyNA(free)||any(free<1)||any(!is.finite(allV))) return(list(error=3))
  v <- allV[free,free,drop=FALSE]
  if(any(diag(v)<=0))return(list(error=3))
  estimates <- pt$est[ids]
  conf <- function(est,se) {
    z <- ifelse(se>0,est/se,NA_real_)
    w <- qnorm(.975)*se
    cbind(est,se,z,2*pnorm(-abs(z)),est-w,est+w)
  }
  pathRows <- pe[pe$op=="~",]
  ix <- match(allKeys[ids],paste(pathRows$group,pathRows$lhs,pathRows$rhs))
  std <- pathRows$std.all[ix]
  output <- list(fit=measures,n=as.numeric(lavaan::lavInspect(f,"nobs")),
    paths=cbind(rep(groups,each=edges),seq_len(edges),conf(estimates,sqrt(diag(v))),std))
  extract <- function(rows)with(rows,cbind(group,match(lhs,nodes),match(rhs,nodes),est,se,z,pvalue,std.all))
  load <- pe[pe$op=="=~",]
  if(nrow(load))output$loadings <- extract(load)
  covs <- pe[pe$op=="~~" & pe$lhs!=pe$rhs,]
  if(nrow(covs))output$covariances <- extract(covs)
  r2 <- lavaan::lavInspect(f,"rsquare")
  if(!multi)r2 <- list(r2)
  output$r2 <- do.call(rbind,lapply(groups,function(g){
    z <- r2[[g]]
    cbind(g,match(names(z),nodes),as.numeric(z))
  }))
  # Differentiate products by omitting each factor in turn so zero coefficients remain valid.
  pos <- 1L
  read <- function(n=1L) {
    result <- products[pos-1L+seq_len(n)]
    pos <<- pos+n
    result
  }
  defs <- lapply(seq_len(effectCount),function(i) lapply(seq_len(read()),function(j){
    count <- read()
    read(count)
  }))
  evaluate <- function(b) vapply(defs,function(terms)
    sum(vapply(terms,function(idx)prod(b[idx]),numeric(1))),numeric(1))
  if(effectCount>0L){
    output$effects <- do.call(rbind,lapply(groups,function(g){
      k <- seq_len(edges)+(g-1L)*edges
      b <- estimates[k]
      grad <- matrix(0,effectCount,edges)
      for(i in seq_along(defs)) for(term in defs[[i]]) for(j in term)
        grad[i,j] <- grad[i,j]+prod(b[term[term!=j]])
      se <- sqrt(pmax(0,rowSums((grad %*% v[k,k,drop=FALSE])*grad)))
      cbind(g,seq_len(effectCount),conf(evaluate(b),se),evaluate(std[k]))
    }))
  }
  if(multi) {
    diff <- do.call(rbind,lapply(groups[-1],function(g){
      ref <- seq_len(edges)
      k <- ref+(g-1L)*edges
      se <- sqrt(pmax(0,diag(v)[k]+diag(v)[ref]-2*v[cbind(k,ref)]))
      cbind(g,ref,conf(estimates[k]-estimates[ref],se))
    }))
    output$diff <- cbind(diff,p.adjust(diff[,6],"holm"))
    output$lrt <- tryCatch({
      eq <- fit(c(metric,"regressions"))
      if(!isTRUE(lavaan::lavInspect(eq,"converged"))||!isTRUE(lavaan::lavInspect(eq,"post.check")))stop("unstable")
      test <- lavaan::lavTestLRT(f,eq)
      c(test[2,"Chisq diff"],test[2,"Df diff"],test[2,"Pr(>Chisq)"])
    },error=function(e)rep(NA_real_,3))
  }
  if(B>0L) {
    set.seed(seed)
    boot <- lavaan::bootstrapLavaan(f,R=B,type="ordinary",FUN="coef",iseed=seed)
    bad <- unique(c(attr(boot,"error.idx"),attr(boot,"nonadmissible")))
    valid <- complete.cases(boot) & !seq_len(nrow(boot)) %in% bad
    output$used <- sum(valid)
    if(sum(valid)>=.9*B) {
      output$bootstrap <- do.call(rbind,lapply(groups,function(g){
        sub <- boot[valid,free[seq_len(edges)+(g-1L)*edges],drop=FALSE]
        if(effectCount>0)sub <- cbind(sub,t(vapply(seq_len(nrow(sub)),function(i)
          c(0,evaluate(sub[i,])),numeric(effectCount+1L)))[,-1,drop=FALSE])
        cbind(g,seq_len(ncol(sub)),apply(sub,2,sd),
          t(apply(sub,2,quantile,probs=c(.025,.975),names=FALSE)))
      }))
    }
  }
  output
}
output <- suppressWarnings(analyze())
