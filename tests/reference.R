# 在仓库根目录执行 Rscript --vanilla tests/reference.R
options(digits=12)
cat(R.version.string, "\nnlme", as.character(packageVersion("nlme")), "\n")
library(nlme)
m <- read.csv("public/mixed.csv", fileEncoding="UTF-8")
names(m) <- c("id", "t", "g", "x", "y", "z")
m$id <- factor(m$id)
m$g <- factor(m$g, levels=c("对照组", "训练组"))
m$a <- m$x - ave(m$x,m$id)
m$b <- ave(m$x,m$id) - mean(m$x)
m$c <- m$z - mean(m$z)
zero <- lme(y~1,random=~1|id,data=m)
v <- as.numeric(VarCorr(zero)[, "Variance"])
cross <- lme(y~a+b+c+a:c,random=~1|id,data=m)
slope <- lme(y~t*g+x,random=~t|id,data=m)
ar <- lme(y~factor(t)*g+x,random=~1|id,data=m,correlation=corAR1(form=~t|id),method="ML")
icc <- v[1]/sum(v)
print(c(icc=icc, zero=AIC(zero), cross=AIC(cross), slope=AIC(slope), ar=AIC(ar)))
print(fixef(cross))
print(fixef(slope))
print(anova(ar,type="marginal"))
stopifnot(abs(icc-.5733515)<1e-5,abs(AIC(slope)-463.399)<.001,abs(AIC(ar)-477.150)<.001)

p <- read.csv("public/profiles.csv",fileEncoding="UTF-8")
x <- p[[2]]
y <- p[[3]]
f <- function(par) {
 w<-plogis(par[1])
 s<-rep(exp(par[-(1:5)]), length.out=4)
 -sum(log(w*dnorm(x,par[2],s[1])*dnorm(y,par[3],s[2])+(1-w)*dnorm(x,par[4],s[3])*dnorm(y,par[5],s[4])))
}
for(v in 1:2){
 a<-optim(c(0,0,0,1.5,1.5,rep(-.2,2*v)),f,method='BFGS',control=list(reltol=1e-13))
 stopifnot(a$convergence==0, abs(-a$value - c(-515.66202994,-515.1577579)[v])<1e-5)
 l<--a$value; q<-length(a$par)
 b<-a$par;w<-plogis(b[1]);s<-rep(exp(b[-(1:5)]),length.out=4)
 p1 <- w*dnorm(x,b[2],s[1])*dnorm(y,b[3],s[2]); p2 <- (1-w)*dnorm(x,b[4],s[3])*dnorm(y,b[5],s[4])
 z<-p1/(p1+p2)
 print(c(l,-2*l+q*log(180),-2*l+2*q,-2*l+q*log(182/24),w,b[2:5],s,1+sum(z*log(z)+(1-z)*log(1-z))/180/log(2),sum(z>.5),z[1]))
}

# 同一批练习数据，检查报告中的变量方向、样本和原始精度
practice <- read.csv("public/practice.csv", fileEncoding = "UTF-8")
pair <- with(practice, cor.test(动机, 投入))
slopes <- coef(lm(前测 ~ 后测, practice))
increment <- anova(lm(投入 ~ 前测, practice), lm(投入 ~ 前测 + 动机 + 效能, practice))
indirect <- coef(lm(动机 ~ 支持, practice))[2] * coef(lm(投入 ~ 支持 + 动机, practice))[3]
print(c(mean(practice$动机), sd(practice$动机), pair$estimate, pair$conf.int,
        slopes[2], increment$F[2], indirect), digits = 14)
stopifnot(nrow(practice) == 240, abs(pair$estimate - .48055598751856) < 1e-10,
          abs(increment$F[2] - 65.34394) < 5e-6, abs(indirect - .14286442032029) < 1e-10)
