emit <- function(...) cat(sprintf("%.17g", c(...)), "\n")
# Center the chi density at its mode so quadrature captures the peak even at large df.
referenceT <- function(alpha,df,delta,one) {
  crit <- qt(if(one) alpha else alpha/2,df,lower.tail=FALSE)
  mode <- sqrt(df-1)
  f <- function(x){
    u <- x+mode
    t <- crit*u/sqrt(df)
    (pnorm(delta-t)+if(one) 0 else pnorm(-delta-t))*2*u*dchisq(u*u,df)
  }
  lo <- max(-mode,-12)
  knots <- c(lo,12)
  if(crit!=0) knots <- c(knots,pmin(12,pmax(lo,(delta+c(-10,0,10))*sqrt(df)/abs(crit)-mode)))
  knots <- sort(unique(knots))
  sum(vapply(seq_len(length(knots)-1),function(i)
    integrate(f,knots[i],knots[i+1],abs.tol=2e-14,rel.tol=1e-12)$value,0))
}
referenceF <- function(alpha,df1,df2,lambda) {
  a <- df1/2
  b <- df2/2
  m <- lambda/2
  js <- qpois(1e-18,m):qpois(1e-18,m,lower.tail=FALSE)
  x <- qbeta(alpha,a,b,lower.tail=FALSE)
  tail <- if(x<.5) pbeta(x,a+js,b,lower.tail=FALSE) else pbeta(qbeta(alpha,b,a),b,a+js)
  sum(dpois(js,m)*tail)
}
probs <- c(1e-6,.001,.05,.25,.5,.8,.999999)
for(df in c(1,2,4,15,99,1000,80000,999999,1999998)) for(alpha in probs) for(one in c(0,1)){
  for(delta in c(.0001,.2,1,2.8,5,12,30,60,141)){
    value <- referenceT(alpha,df,delta,one)
    emit(0,one,alpha,1,df,delta^2,value)
  }
}
for(df1 in c(1,2,9,50,99,500)) for(df2 in c(1,2,6,20,300,10000,999499,99999900)) for(alpha in probs){
  for(lambda in c(1e-6,.2,1,9,25,80,260,1000,10000)){
    value <- referenceF(alpha,df1,df2,lambda)
    emit(0,2,alpha,df1,df2,lambda,value)
  }
}
# Solve for a continuous sample size before rounding up to the next integer.
set.seed(3190)
for(id in 1:6) for(i in 1:32){
 kind <- c("one","paired","independent","anova","regression","correlation")[id]
 one <- as.integer(id %in% c(1:3,6) && i%%2==0)
 alpha <- sample(c(.001,.01,.05,.1),1)
 target <- sample(c(.65,.75,.8,.9,.95),1)
 groups <- sample(2:10,1)
 predictors <- sample(1:20,1)
 tested <- sample.int(predictors,1)
 loss <- sample(c(0,5,10,13.5,20,37.5),1)
 k <- switch(kind,independent=2,anova=groups,1)
 minimum <- switch(kind,regression=predictors+2,correlation=4,2)
 n <- sample(35:240,1)
 effect <- switch(kind,anova=runif(1,.12,.4),regression=runif(1,.02,.3),
   correlation=runif(1,.1,.55),runif(1,.15,.75))
 power <- function(n,e){
   if(e==0) return(alpha)
   if(kind=="correlation"){
     critical <- qt(alpha/(2-one),n-2,lower.tail=FALSE)
     z <- atanh(critical/sqrt(critical^2+n-2))
     shift <- atanh(e)+e/(2*(n-1))
     return(pnorm((shift-z)*sqrt(n-3))+(1-one)*pnorm((-shift-z)*sqrt(n-3)))
   }
   if(kind %in% c("anova","regression")){
     df1 <- if(kind=="anova") k-1 else tested
     df2 <- if(kind=="anova") k*(n-1) else n-predictors-1
     lambda <- if(kind=="anova") n*k*e^2 else n*e
     return(pf(qf(alpha,df1,df2,lower.tail=FALSE),df1,df2,ncp=lambda,lower.tail=FALSE))
   }
   df <- k*(n-1)
   crit <- qt(alpha/(2-one),df,lower.tail=FALSE)
   delta <- e*sqrt(n/k)
   pt(crit,df,ncp=delta,lower.tail=FALSE)+(1-one)*pt(-crit,df,ncp=delta)
 }
 right <- minimum
 while(power(right,effect)<target) right <- right*2
 size <- if(right==minimum) minimum else ceiling(uniroot(function(v)power(v,effect)-target,
    c(minimum,right),tol=1e-10)$root)
 upper <- if(id==6) 1-1e-12 else .5
 while(power(n,upper)<target)upper <- upper*2
 sensitivity <- uniroot(function(e)power(n,e)-target,c(0,upper),tol=1e-12)$root
 stopifnot(power(size,effect)>=target, size==minimum||power(size-1,effect)<target)
 emit(1,id,one,alpha,target,groups,predictors,tested,loss,n,effect,k,size,
     ceiling(size*100/(100-loss)),power(size,effect),power(n,effect),sensitivity)
}
