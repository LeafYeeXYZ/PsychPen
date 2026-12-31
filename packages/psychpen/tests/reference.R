script <- sub("^--file=", "", grep("^--file=", commandArgs(), value = TRUE))
setwd(dirname(dirname(normalizePath(script))))
options(digits=12)
cat(R.version.string, "\nnlme", as.character(packageVersion("nlme")), "\n")
library(nlme)
source("tests/mixedData.R")
zero <- lme(y~1,random=~1|id,data=m)
v <- as.numeric(VarCorr(zero)[, "Variance"])
cross <- lme(y~a+b+c+a:c,random=~1|id,data=m)
# The intercept gives the day-one prediction at the mean baseline.
slope <- lme(y~t*g+x,random=~t|id,data=transform(l,t=t-1,x=x-mean(x)),
             control=lmeControl(tolerance=1e-12,rel.tol=1e-12,x.tol=1e-12,msTol=1e-12))
ar <- lme(y~factor(t)*g+x,random=~1|id,data=l,correlation=corAR1(form=~t|id),method="ML")
icc <- v[1]/sum(v)
print(c(icc=icc, zero=AIC(zero), cross=AIC(cross), slope=AIC(slope), ar=AIC(ar)))
print(fixef(cross))
print(fixef(slope))
print(VarCorr(slope))
print(coef(ar$modelStruct$corStruct,unconstrained=FALSE))
print(anova(ar,type="marginal"))
stopifnot(abs(icc-.18035179)<1e-5,abs(AIC(slope)-1570.930)<.001,abs(AIC(ar)-1599.020)<.001)
sleep <- read.csv("benchmarks/datasets/sleepstudy.csv")
print(fixef(lme(Reaction~Days,random=~1|Subject,data=sleep)))

neuro <- read.csv("benchmarks/datasets/NeuroCog.csv")
x <- neuro$Speed
y <- neuro$Attention
n <- nrow(neuro)
f <- function(par) {
  w <- plogis(par[1])
  s <- rep(exp(par[-(1:5)]),length.out=4)
  -sum(log(w*dnorm(x,par[2],s[1])*dnorm(y,par[3],s[2])+
           (1-w)*dnorm(x,par[4],s[3])*dnorm(y,par[5],s[4])))
}
for (v in 1:2) {
  init <- c(0,30,30,50,50,rep(log(10),2*v))
  a <- optim(init,f,method="BFGS",control=list(reltol=1e-15,ndeps=rep(1e-6,length(init)),maxit=500))
  ll <- -a$value
  stopifnot(a$convergence==0,abs(ll-c(-1872.17766526,-1870.96377557)[v])<1e-5)
  b <- a$par
  q <- length(b)
  w <- plogis(b[1])
  s <- rep(exp(b[-(1:5)]),length.out=4)
  p1 <- w*dnorm(x,b[2],s[1])*dnorm(y,b[3],s[2])
  p2 <- (1-w)*dnorm(x,b[4],s[3])*dnorm(y,b[5],s[4])
  z <- p1/(p1+p2)
  print(c(ll=ll,bic=-2*ll+q*log(n),aic=-2*ll+2*q,sabic=-2*ll+q*log((n+2)/24),w,b[2:5],s,
          entropy=1+sum(z*log(z)+(1-z)*log(1-z))/n/log(2),count=sum(z>.5),posterior25=z[25]))
}

pair <- with(neuro, cor.test(Attention, Memory))
slopes <- coef(lm(Speed ~ Verbal, neuro))
increment <- anova(lm(Memory ~ Speed, neuro), lm(Memory ~ Speed + Attention + Visual, neuro))
indirect <- coef(lm(Attention ~ Age, neuro))[2] * coef(lm(Memory ~ Age + Attention, neuro))[3]
print(c(mean(neuro$Attention), sd(neuro$Attention), pair$estimate, pair$conf.int,
        slopes[2], increment$F[2], indirect), digits = 14)
stopifnot(n == 242, abs(pair$estimate - .64858442276865) < 1e-10,
          abs(increment$F[2] - 32.0389152) < 5e-6, abs(indirect + .028161073379487) < 1e-10)

adhd <- read.csv("benchmarks/datasets/ADHD_df.csv")
tab <- with(adhd, table(distract, forget))
mc <- mcnemar.test(tab, correct=TRUE)
exact <- binom.test(tab[1,2],tab[1,2]+tab[2,1])$p.value
partial <- cor(resid(lm(cbind(Attention,Verbal,Visual) ~ Age, neuro)))
welch <- oneway.test(Memory ~ Dx, neuro)
power.r <- function(n, r=.3) {
  t <- qt(.975,n-2)
  z <- atanh(t/sqrt(t^2+n-2))
  mu <- atanh(r)+r/(2*(n-1))
  pnorm((mu-z)*sqrt(n-3))+pnorm((-mu-z)*sqrt(n-3))
}
print(c(mc$statistic,mc$p.value,exact,partial[upper.tri(partial)],welch$statistic,
        welch$parameter,welch$p.value,power.r(84),power.r(85)))
stopifnot(tab[1,2]==16,tab[2,1]==80,signif(mc$p.value,6)==1.27679e-10,signif(exact,6)==2.07441e-11,
          all(round(partial[upper.tri(partial)],3)==c(.595,.514,.609)),
          round(welch$statistic,3)==13.409,signif(welch$p.value,6)==8.62439e-6,
          power.r(84)<.8,round(power.r(85),6)==.804396)

# Solve for the Johnson–Neyman bounds on the original moderator scale.
fit <- lm(Memory ~ Attention * Age, neuro)
slope <- coef(fit)[c(2,4)]
v <- vcov(fit)[c(2,4),c(2,4)]
delta <- tcrossprod(slope) - qt(.975,df.residual(fit))^2*v
jn <- sort(Re(polyroot(c(delta[1,1],2*delta[1,2],delta[2,2]))))
multi <- lm(Verbal ~ Speed + Attention + Visual, neuro)
X <- model.matrix(multi)
bread <- solve(crossprod(X))
meat <- crossprod(X*as.numeric(resid(multi)/(1-hatvalues(multi))))
hc3 <- coef(multi)[1] - qt(.975,df.residual(multi))*sqrt((bread %*% meat %*% bread)[1,1])
print(c(jn,confint(multi)[1,1],hc3),digits=16)
stopifnot(max(abs(jn-c(-5.929007349218,210.285639531133)))<1e-8,
          abs(confint(multi)[1,1]-10.0751695254112)<1e-10,abs(hc3-10.5595347067326)<1e-10)
