m <- read.csv("benchmarks/datasets/MathAchieve.csv")
m$id <- factor(m$School)
m$y <- m$MathAch
m$a <- m$SES - ave(m$SES,m$id)
m$b <- ave(m$SES,m$id) - mean(m$SES)
m$c <- ave(as.numeric(m$Sex=="Female"),m$id) - mean(m$Sex=="Female")

# Day zero defines the baseline and groups, so only subsequent days enter the fit.
l <- read.csv("benchmarks/datasets/sleepstudy.csv")
baseline <- subset(l,Days==0)
l$id <- factor(l$Subject)
l$x <- baseline$Reaction[match(l$Subject,baseline$Subject)]
l$g <- factor(as.integer(l$x > median(baseline$Reaction)))
l$y <- l$Reaction
l$t <- l$Days
l <- subset(l,t>0)
