# Same binary inputs and model settings as the timed callbacks. Extract full results separately.
source(commandArgs(TRUE)[1])
emit <- function(key, values, adjusted=FALSE) {
  stopifnot(is.numeric(values), all(is.finite(values)))
  cat(if(adjusted) paste0(key,".adjusted") else key, sprintf("%.17g", values), sep=",")
  cat("\n")
}
each <- function(xs, fn) unlist(lapply(xs, fn), use.names=FALSE)
pairwise <- function(n, fn) each(combn(n,2,simplify=FALSE), function(pair) fn(pair[1],pair[2]))
ss <- function(z) sum((z-mean(z))^2)
tied <- function(z) sum(duplicated(z)|duplicated(z,fromLast=TRUE))
orderedGroups <- function(z) factor(z,levels=unique(z))
fprob <- function(f,a,b) pf(f,a,b,lower.tail=FALSE)
tprob <- function(t,d) 2*pt(-abs(t),d)
zprob <- function(z) 2*pnorm(-abs(z))
summarize <- function(id, a, b=NULL) {
  paired <- id=="Paired"
  tt <- t.test(a,b,mu=if(id=="OneSample")20 else 0,paired=paired,var.equal=id=="Student")
  r2 <- tt$statistic^2/(tt$statistic^2+tt$parameter)
  if(is.null(b))return(emit(id,c(mean(a),sd(a),tt$stderr,(mean(a)-20)/sd(a),r2)))
  pooled <- if(paired) sd(a-b) else sqrt((ss(a)+ss(b))/(length(a)+length(b)-2))
  emit(id,c(mean(a),mean(b),sd(a),sd(b),mean(a)-mean(b),if(paired) pooled,
            tt$stderr,(mean(a)-mean(b))/pooled,r2,if(!paired)c(length(a)-1,length(b)-1)))
}

agreement <- function(tab, power=0) {
  freq <- prop.table(tab)
  weights <- if(power) 1-(abs(row(tab)-col(tab))/(nrow(tab)-1))^power else diag(nrow(tab))
  c(sum(freq*weights),sum(outer(rowSums(freq),colSums(freq))*weights))
}
reliability <- function(y) {
  n <- nrow(y)
  k <- ncol(y)
  d <- n-1
  fit <- anova(lm(c(y) ~ factor(row(y)) + factor(col(y))))
  B <- fit[1,3]
  J <- fit[2,3]
  E <- fit[3,3]
  W <- (J+d*E)/n
  r <- icc(y)[2]
  a <- k*r*J
  b <- (n*(1+(k-1)*r)-k*r)*E
  nu <- d*(k-1)*(a+b)^2/(d*a^2+b^2)
  limits <- function(e,df,offset=0){
    u <- B/qf(c(.975,.025),d,df)
    (u-e)/(u+(k-1)*e+k*offset)
  }
  single <- c(limits(W,n*(k-1)),limits(E,nu,(J-E)/n),limits(E,d*(k-1)))
  test <- function(e,df)c(B/e,d,df,fprob(B/e,d,df))
  c(single,k*single/(1+(k-1)*single),test(W,n*(k-1)),test(E,d*(k-1)))
}
itemStats <- function(items,reverse){
  if(reverse)items[,4:6] <- 3-items[,4:6]
  m <- round(.27*nrow(items))
  score <- rowSums(items)
  weights <- function(x) {
    lo <- rank(x,ties.method="min")
    hi <- rank(x,ties.method="max")
    pmax(0,pmin(1,(m+1-lo)/(hi+1-lo)))
  }
  w <- weights(-score)-weights(score)
  c(each(seq_len(ncol(items)),function(i){
    z <- items[,i]
    c(mean(z),sd(z),if(reverse)(mean(z)/3) else (mean(z)-1)/5,
      if(reverse)alpha(items[,-i]) else sum(z*w)/(5*m))
  }),mean(items),m,nrow(items))
}
with(environment(models()$Describe),{
  emit("Describe",c(sum(v$vocabulary),var(v$vocabulary),diff(range(v$vocabulary)),nrow(v)))
  test <- chisq.test(table(orderedGroups(g)))
  emit("Frequency",c(test$expected,test$residuals,length(g)))
  emit("Independence",c(t(chisq.test(cross)$expected),rowSums(cross),colSums(cross),sum(cross)))
  summarize("OneSample",s$ACT)
  for (id in c("Student","Welch"))summarize(id,a,b)
  summarize("Paired",g9,g8)
  emit("MannWhitney",c(2*wilcox.test(a,b)$statistic/(length(a)*length(b))-1,tied(x)))
  dif <- words$common-words$rare
  nz <- dif[dif!=0]
  emit("Wilcoxon",c(2*wilcox.test(nz)$statistic/sum(seq_along(nz))-1,sum(dif==0),tied(abs(nz))))
  emit("Kruskal",c(nlevels(g)-1,tapply(rank(x),g,mean)))
  emit("Friedman",c(ncol(growth)-1,rowMeans(apply(growth,1,rank))))
  emit("Lilliefors",c(mean(s$ACT),sd(s$ACT),nrow(s)))
  emit("Pearson",c(nrow(s)-2,cor(s$SATV,s$SATQ)^2))
  emit("PearsonLarge",c(nrow(v)-2,cor(v$education,v$vocabulary)^2))
  emit("Partial",nrow(s)-4)
  emit("CompareR",each(pairs,function(d)c(atanh(cor(d$SATV,d$SATQ)),nrow(d))))
  cuts <- sort(unique(x))
  perf <- t(vapply(cuts,function(k)c(k,mean(a>=k),mean(b<k),mean(a>=k)-mean(b>=k),
                     sum(a>=k),sum(b>=k),sum(b<k),sum(a<k)),numeric(8)))
  emit("ROC",c(perf[which.max(perf[,4]),],length(a),length(b)))
  emit("Items",itemStats(items,FALSE))
  emit("Reverse",itemStats(mood,TRUE))
  emit("ICC",reliability(growth))
  emit("Scoring",reliability(psg))
  emit("Kappa",c(agreement(paired),sum(paired)))
  emit("Weighted",c(agreement(couples,1),agreement(couples,2),sum(couples)))
})

# Contrasts use first-occurrence order, just as the returned cell means do.
twoFactors <- function(y,A,B=NULL) {
  mixed <- is.null(B)
  d <- length(A)-if(mixed)3 else 6
  rows <- split(seq_along(A),orderedGroups(A))
  if(mixed){
    cells <- lapply(rows,function(i)list(y[i,1],y[i,2]))
    between <- anova(lm(rowSums(y)~A))
    fit <- lm(I(y[,2]-y[,1])~A)
    within <- anova(fit)
    error <- c(between[2,2],rep(within[2,2],2))/2
    sums <- c(between[1,2],summary(fit)$coefficients[1,3]^2*within[2,3],within[1,2])/2
  }else{
    cells <- lapply(rows,function(i)split(y[i],orderedGroups(B)[i]))
    fit <- lm(y~A*B)
    sums <- drop1(fit,scope=~.,test="F")[2:4,2]
    error <- rep(deviance(fit),3)
  }
  main <- c(t(cbind(sums,c(2,1,2),d,error/d,sums/(sums+error))))
  data <- each(cells,function(group) each(group,function(z)c(length(z),mean(z),sd(z))))
  sets <- c(cells,lapply(1:2,function(j)lapply(cells,"[[",j)))
  simple <- each(seq_along(sets),function(i){
    z <- sets[[i]]
    mu <- vapply(z,mean,0)
    n <- lengths(z)
    u <- length(z)-1
    df <- if(mixed&&i<=3)n[1]-1 else d
    e <- if(!mixed)error[1] else if(i<=3)ss(z[[1]]-z[[2]])/2 else sum(vapply(z,ss,0))
    s <- sum(n*(mu-weighted.mean(mu,n))^2)
    f <- s*df/(u*e)
    c(s,u,df,e/df,f,fprob(f,u,df),s/(s+e),pairwise(length(z),function(j,k){
      delta <- mu[j]-mu[k]
      se <- sqrt(e/df*(1/n[j]+1/n[k]))
      c(delta,se,df,delta/se,tprob(delta/se,df))
    }))
  })
  c(main,data,simple)
}

adjustedMeans <- function(y,x,A){
  common <- lm(y~x+A)
  separate <- lm(y~x*A)
  test <- anova(common,separate)
  a <- anova(common)
  at <- function(fit,point,details=FALSE){
    df <- df.residual(fit)
    groups <- split(y,A)
    M <- model.matrix(delete.response(terms(fit)),data.frame(x=rep(point,3),A=factor(levels(A))),contrasts.arg=fit$contrasts)
    b <- drop(M%*%coef(fit))
    V <- M%*%vcov(fit)%*%t(M)
    interval <- function(x,s)c(x,s,x+qt(c(.025,.975),df)*s)
    c(if(details)each(1:3,function(i)c(length(groups[[i]]),mean(groups[[i]]),interval(b[i],sqrt(V[i,i])))),
      pairwise(3,function(i,j){
        d <- b[i]-b[j]
        s <- sqrt(V[i,i]+V[j,j]-2*V[i,j])
        c(interval(d,s),tprob(d/s,df))
      }))
  }
  points <- seq(max(tapply(x,A,min)),min(tapply(x,A,max)),length.out=3)
  c(a[2,2]/sum(a[2:3,2]),test[2,3],test[2,1],test[2,5],test[2,6],test[2,4]/test[1,2],
    at(common,mean(x),TRUE),points,each(points,function(p)at(separate,p)))
}
multi <- function(Y,G){
  fit <- manova(Y~G)
  c(each(c("Wilks","Hotelling-Lawley","Roy"),function(k)summary(fit,test=k)$stats[1,2:6]),
    each(summary.aov(fit),function(a)c(a[,1],a[1,4],a[1,5],a[1,2]/sum(a[,2]))))
}
repeated <- function(Y){
  n <- nrow(Y)
  d <- ncol(Y)-1
  fit <- anova(lm(c(Y) ~ factor(row(Y))+factor(col(Y))))
  m <- mauchly.test(lm(Y~1),X=~1)
  D <- cov(t(scale(t(Y),scale=FALSE)))
  gg <- sum(diag(D))^2/(d*sum(D^2))
  hf <- min(1,(n*d*gg-2)/(d*(n-1-d*gg)))
  c(t(as.matrix(fit[c(2,1,3),c(2,3,1)])),m$statistic,m$p.value,
    each(c(gg,hf),function(e)c(e,d*e,d*e*(n-1),fprob(fit[2,4],d*e,d*e*(n-1)))),
    colMeans(Y),pairwise(ncol(Y),function(i,j){
      delta <- Y[,i]-Y[,j]
      t <- t.test(delta)
      c(mean(delta),var(delta),t$stderr,t$statistic,t$p.value,mean(delta)/sqrt(fit[3,3]))
    }),fit[2,2]/sum(fit[,2]),fit[2,2]/sum(fit[2:3,2]),sqrt(fit[2,2]/fit[3,2]))
}
with(environment(models()$Describe),{
  emit("Levene",c(each(groups,function(z){
    dev <- abs(z-mean(z))
    c(length(z),mean(z),median(z),mean(dev),median(dev))
  }),length(x)-1))
  tab <- anova(lm(x~g))
  emit("ANOVA",c(tab[,2],sum(tab[,2]),tab[,3],var(x),tab[1,2]/ss(x),sqrt(tab[1,2]/tab[2,2]),length(x)-1,
      each(groups,function(z)c(mean(z),length(z),sum(z))),pairwise(3,function(i,j){
        t <- mean(groups[[i]])-mean(groups[[j]])
        c(t,t/sqrt(tab[2,3]))
      })))
  emit("WelchANOVA",each(groups,function(z)c(mean(z),sd(z),length(z),var(z)/length(z))))
  emit("Tukey",pairwise(3,function(i,j)abs(mean(presentations[[i]])-mean(presentations[[j]]))/
         sqrt(deviance(lm(correct~group,recall))/(nrow(recall)-3)/length(presentations[[i]]))))
  emit("Repeated",repeated(growth))
  emit("TwoWay",twoFactors(x,g,h))
  emit("Jury",twoFactors(jury$years,attrGroup,crime))
  emit("MixedANOVA",twoFactors(cbind(an$Prewt,an$Postwt),arm))
  emit("ANCOVA",adjustedMeans(an$Postwt,an$Prewt,arm))
  emit("MANOVA",multi(cbind(x,m,y),g))
  emit("Grades",multi(as.matrix(health[,-1]),health$grade))
})

regression <- function(fit,full=FALSE){
  s <- summary(fit)
  f <- s$fstatistic
  x <- model.matrix(fit)[,-1,drop=FALSE]
  V <- vcov(fit)[-1,-1,drop=FALSE]
  c(t(s$coefficients[,3:4]), f[1], fprob(f[1],f[2],f[3]), f[2:3],
    ss(fitted(fit)),deviance(fit),ss(model.response(model.frame(fit))),nrow(x)-1,
    if(full)c(diag(solve(cor(x))),V[lower.tri(V,diag=TRUE)]))
}
modelTable <- function(fit,dfs=FALSE){
  s <- summary(fit)
  f <- s$fstatistic
  c(t(s$coefficients),s$r.squared,s$adj.r.squared,f[1],fprob(f[1],f[2],f[3]),if(dfs)f[2:3])
}
moderator <- function(x,y,w){
  u <- x-mean(x)
  v <- w-mean(w)
  small <- lm(y~u+v)
  large <- lm(y~u*v)
  terms <- coef(large)[c(2,4)]
  V <- vcov(large)[c(2,4),c(2,4)]
  df <- df.residual(large)
  crit <- qt(.975,df)
  roots <- tcrossprod(terms)-crit^2*V
  borders <- mean(w)+sort(Re(polyroot(c(roots[1,1],2*roots[1,2],roots[2,2]))))
  c(each(c(-sd(w),0,sd(w)),function(delta){
    L <- c(1,delta)
    b <- sum(L*terms)
    s <- sqrt(drop(L%*%V%*%L))
    c(b/s,tprob(b/s,df),b-crit*s,b+crit*s,mean(w)+delta)
  }),modelTable(small),modelTable(large),summary(large)$r.squared-summary(small)$r.squared,
    unlist(anova(small,large)[2,5:6]),borders)
}
effectsTable <- function(x,m,y,w,parallel){
  u <- x-mean(x)
  v <- w-mean(w)
  mc <- m-mean(m)
  n <- length(x)
  at <- c(-sd(w),0,sd(w))
  estimate <- function(i){
    if(parallel){
      a <- lm.fit(cbind(1,x[i]),m[i])$coefficients[2]
      b <- lm.fit(cbind(1,x[i]),w[i])$coefficients[2]
      z <- lm.fit(cbind(1,x[i],m[i],w[i]),y[i])$coefficients
      return(c(a,b,z[2:4],a*z[3],b*z[4],z[2]+a*z[3]+b*z[4]))
    }
    left <- lm.fit(cbind(1,u[i],v[i],u[i]*v[i]),m[i])$coefficients
    right <- lm.fit(cbind(1,u[i],mc[i]),y[i])$coefficients
    slope <- left[2]+at*left[4]
    c(right[2],rbind(slope,slope*right[3]))
  }
  raw <- estimate(seq_len(n))
  set.seed(2026)
  draws <- replicate(100,estimate(sample.int(n,replace=TRUE)))
  table <- cbind(raw,apply(draws,1,sd),t(apply(draws,1,quantile,c(.025,.975))))
  if(parallel){
    scale <- c(sd(x)/sd(m),sd(x)/sd(w),sd(x)/sd(y),sd(m)/sd(y),sd(w)/sd(y),rep(sd(x)/sd(y),3))
    return(c(t(cbind(table,raw*scale)),sum(raw[6:7])*sd(x)/sd(y)))
  }
  eq <- function(model)c(t(summary(model)$coefficients),summary(model)$r.squared,df.residual(model))
  c(table[1,],each(1:3,function(j)c(mean(w)+at[j],table[2*j,],table[2*j+1,])),
    eq(lm(m~u*v)),eq(lm(y~u+mc)))
}
mixedDetails <- function(y,x,id,slope,tune){
  data <- data.frame(y,x,id=factor(id))
  args <- list(fixed=y~x,random=if(slope)~x|id else ~1|id,data=data,method="REML")
  if(tune)args$control <- lmeControl(niterEM=100)
  fit <- do.call(lme,args)
  tab <- summary(fit)$tTable
  V <- as.matrix(fit$modelStruct$reStruct[[1]])
  F <- as.numeric(as.matrix(anova(fit,L=c(0,1))))
  e <- abs(residuals(fit,type="normalized"))
  c(each(1:2,function(i)c(tab[i,3:5],tab[i,1]+qt(c(.025,.975),tab[i,3])*tab[i,2])),
    AIC(fit),BIC(fit),if(slope)cov2cor(V)[1,2],length(x),length(unique(id)),F,sum(e>3),max(e))
}
categorical <- function(fit,kind,labels){
  binary <- kind=="binary"
  ordinal <- kind=="ordinal"
  b <- if(ordinal)c(coef(fit),fit$zeta) else if(binary)coef(fit) else c(t(coef(fit)))
  se <- sqrt(diag(vcov(fit)))
  freq <- table(labels)
  lr <- if(binary)fit$null.deviance-fit$deviance else 2*(as.numeric(logLik(fit))-sum(freq*log(prop.table(freq))))
  df <- length(b)-length(freq)+1
  c(each(seq_along(b),function(j){
    z <- b[j]/se[j]
    c(if(!binary)se[j],z,zprob(z),if(if(ordinal)j<=2 else (j-1)%%3!=0)exp(b[j]))
  }),if(!binary)lr,df,pchisq(lr,df,lower.tail=FALSE),if(binary){
    z <- colMeans(model.matrix(fit))
    eta <- sum(z*b)
    delta <- qnorm(.975)*sqrt(drop(z%*%vcov(fit)%*%z))
    c(t(table(labels,fitted(fit)>=.5)),plogis(c(eta,eta-delta,eta+delta)))
  })
}
with(environment(models()$Describe),{
  emit("SimpleOLS",regression(lm(vocabulary~education,v)))
  emit("OLS",regression(lm(ACT~SATV+SATQ+age,s),TRUE))
  selected <- models()$Stepwise()[1:3]
  emit("Stepwise",regression(lm(reformulate(c("SATV","SATQ","age","gender")[selected],"ACT"),s)))
  emit("Blocks",c(modelTable(lm(ACT~age,s),TRUE),modelTable(lm(ACT~age+SATV+SATQ,s),TRUE)))
  emit("Moderation",moderator(x,y,w))
  emit("Parallel",effectsTable(x,m,y,w,TRUE))
  emit("Conditional",effectsTable(trial$prot2,trial$respappr,trial$liking,trial$sexism,FALSE))
  for(tune in c(FALSE,TRUE)){
    emit("HLM",mixedDetails(schools$MathAch,schools$SES,schools$School,FALSE,tune),tune)
    emit("LMM",mixedDetails(long$Reaction,long$Days,long$Subject,TRUE,tune),tune)
    binaryFit <- glm(event~x+age,family=binomial(),control=if(tune)glm.control(epsilon=1e-14) else glm.control())
    ctrl <- if(tune)list(reltol=1e-12) else list()
    ordFit <- polr(ordered(N5)~N1+N2,personality,Hess=TRUE,control=ctrl)
    multiFit <- if(tune)multinom(g~x+age,trace=FALSE,reltol=1e-12) else multinom(g~x+age,trace=FALSE)
    stopifnot(binaryFit$converged,ordFit$convergence==0,multiFit$convergence==0)
    emit("Logistic",categorical(binaryFit,"binary",event),tune)
    emit("Ordinal",categorical(ordFit,"ordinal",personality$N5),tune)
    emit("Multinomial",categorical(multiFit,"multi",g),tune)
  }
})

explore <- function(items, tune) {
  r <- cor(items)
  n <- nrow(items)
  null <- -log(det(r))
  a <- rowSums(r^2)-1
  msa <- a/(a+rowSums(cov2cor(solve(r))^2)-1)
  fit <- if(tune) factanal(items,1,rotation="none",control=list(opt=list(factr=1000))) else factanal(items,1,rotation="none")
  L <- fit$loadings[,1]
  h <- L^2
  S <- tcrossprod(L)+diag(1-h)
  objective <- log(det(S))+null+sum(solve(S)*r)-5
  weight <- n-3.5-2/3
  stat <- objective*weight
  nullStat <- null*(n-3.5)
  c(10,pchisq(nullStat,10,lower.tail=FALSE),rbind(msa,h,1-h),stat,5,pchisq(stat,5,lower.tail=FALSE),
    sqrt(stat/(5*n)-1/(n-1)),1-(stat-5)/(nullStat-10),(null/10-objective/5)/(null/10-1/weight),
    sqrt(sum((S-r)^2)/40),commonRoots(r),sum(h),mean(h))
}

factorDetails <- function(fit, data, scaled=TRUE) {
  stopifnot(lavInspect(fit,"converged"), lavInspect(fit,"post.check"))
  tab <- parameterEstimates(fit,standardized=TRUE)
  loads <- tab[tab$op=="=~",]
  z <- loads$z[duplicated(loads$lhs)]
  idx <- split(seq_len(nrow(loads)),factor(loads$lhs,levels=unique(loads$lhs)))
  phi <- lavInspect(fit,"cor.lv")
  keys <- c("rmsea.ci.lower","rmsea.ci.upper")
  if(scaled) keys <- paste0(keys,".scaled")
  limits <- fitMeasures(fit,keys)
  quality <- each(idx,function(i){
    L <- loads$std.all[i]
    c(sum(L)^2/(sum(L)^2+length(L)-sum(L^2)),mean(L^2))
  })
  if(length(idx)>1) {
    r <- abs(cor(data))
    withinMean <- function(i) mean(r[i,i][lower.tri(r[i,i])])
    htmt <- pairwise(length(idx),function(i,j){
      a <- idx[[i]]
      b <- idx[[j]]
      mean(r[a,b])/sqrt(withinMean(a)*withinMean(b))
    })
  }
  c(rbind(z,zprob(z)),limits,phi[lower.tri(phi)],quality,if(length(idx)>1)htmt)
}

pathDetails <- function(paths) {
  # Compare joint likelihoods with a mean vector and random exogenous variable.
  fit <- sem("m ~ a*x
              y ~ d*x + b*m
              indirect := a*b
              total := d+a*b",data=paths,estimator="ML",fixed.x=FALSE,meanstructure=TRUE)
  tab <- parameterEstimates(fit,standardized=TRUE)
  paths <- tab[tab$op %in% c("~",":="),]
  stopifnot(identical(paths$label,c("a","d","b","indirect","total")))
  c(each(1:5,function(i)with(paths[i,],c(z,zprob(z),std.all,ci.lower,ci.upper,if(i>3)se))),
    lavInspect(fit,"r2")[c("m","y")],AIC(fit),BIC(fit))
}

profileDetails <- function(dat) {
  fit <- profiles(dat,TRUE)
  n <- nrow(dat)
  s <- apply(dat,2,sd)
  mu <- matrix(fit$theta[2:9],2,byrow=TRUE)
  q <- fit$q
  if(sum(mu[1,])>sum(mu[2,])) {
    mu <- mu[2:1,]
    q <- 1-q
  }
  centers <- sweep(sweep(mu,2,s,"*"),2,colMeans(dat),"+")
  ll <- -2*n*(1+log(2*pi*(n-1)/n))
  penalty <- log((n+2)/24)
  bic <- 8*log(n)-2*ll
  c(t(centers),exp(tail(fit$theta,4)/2)*s,sum(q>=.5),sum(q<.5),mean(q[q>=.5]),mean(1-q[q<.5]),
    13*penalty-2*fit$ll,ll,16-2*ll,bic,8*penalty-2*ll,8,13,which.min(c(bic,13*log(n)-2*fit$ll)))
}

with(environment(models()$Describe),{
  for(tune in c(FALSE,TRUE)) emit("EFA",explore(items,tune),tune)
  emit("CFAml",factorDetails(confirm(hs,"ML",TRUE),hs,FALSE))
  emit("CFA",factorDetails(confirm(hs,"MLR",TRUE),hs))
  emit("FIML",factorDetails(itemModel(allItems,FALSE,TRUE),allItems))
  emit("WLSMV",factorDetails(itemModel(personality,TRUE,TRUE),personality))
  emit("SEM",pathDetails(paths))
  emit("LPA",profileDetails(cbind(x,m,y,w)))
})
