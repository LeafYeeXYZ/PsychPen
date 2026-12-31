suppressPackageStartupMessages(library(lavaan))
suppressPackageStartupMessages(library(semTools))
options(warn = -1)
source("tests/latent/fitMeasures.R")
cases <- list()
add <- function(id, data, sizes, estimator = "MLR", group = NULL, steps = integer(),
                paths = NULL, exo = NULL, residuals = NULL, effects = list(), B = 0L, seed = 2026L) {
  kind <- if (is.null(paths)) "cfa" else "sem"
  missingMethod <- if (anyNA(data)) "fiml" else "listwise"
  compare <- length(sizes) > 1L
  dat <- as.data.frame(data)
  names(dat) <- paste0("V",seq_along(dat))
  if (is.null(group)) group <- rep(1L,nrow(dat))
  groupCount <- max(group)
  inputs <- lapply(seq_len(groupCount),function(g)unname(t(as.matrix(dat[group == g,,drop=FALSE]))))
  if (groupCount > 1L) dat$group <- group
  if (kind == "cfa") {
    refineBinary <- FALSE
    source("tests/latent/cfa.R",local=TRUE)
    if (id=="binary groups") {
      # Cross-check the binary scalar invariance fit with BFGS because nlminb can stop early.
      base <- output
      refineBinary <- TRUE
      source("tests/latent/cfa.R",local=TRUE)
      stopifnot(!is.null(output$means))
      base$refinedMeans <- output$means
      output <- base
    }
    params <- list(kind=kind,steps=as.list(steps),compare=compare)
  } else {
    to <- paths[,1]
    from <- paths[,2]
    exogenous <- exo
    pairs <- if (is.null(residuals)) 0L else as.vector(t(residuals))
    effectCount <- length(effects)
    products <- unlist(lapply(effects,function(terms) c(length(terms),
      unlist(lapply(terms,function(term)c(length(term),term))))))
    source("tests/latent/structural.R",local=TRUE)
    auto <- if(length(exo)>1) t(combn(exo,2)) else NULL
    covs <- rbind(auto,residuals)
    params <- list(kind=kind,paths=paths-1L,covariances=if(is.null(covs))list() else covs-1L,
      effects=lapply(effects,function(ts)lapply(ts,function(v)as.list(v-1L))), B=B,seed=seed)
  }
  stopifnot(is.null(output$error))
  params <- c(params,list(sizes=as.list(sizes),estimator=estimator,fiml=missingMethod=="fiml"))
  cases[[length(cases)+1L]] <<- list(id=id,params=params,groups=inputs,expected=output)
}

bfi <- read.csv("benchmarks/datasets/bfi.csv")
complete <- na.omit(bfi[c(paste0("N",1:4), paste0("E",1:4), "gender", "age", "education")])
x <- as.matrix(complete[1:8])
g <- complete$gender
for (est in c("ML","MLR")) {
  add(paste(est,"one"),x,c(4,4),est)
  add(paste(est,"group"),x[-1,],c(4,4),est,g[-1],1:3)
  y <- x
  y[seq(1,nrow(x),11),4] <- NA
  y[seq(2,nrow(x),7),6] <- NA
  add(paste(est,"fiml"),y,c(4,4),est)
  add(paste(est,"group fiml"),y,c(4,4),est,g,1:3)
}
add("ordinal",x,c(4,4),"WLSMV")
add("ordinal groups",x[-1,],c(4,4),"WLSMV",g[-1],1:4)
add("ternary",pmin(pmax(x,2),4),c(4,4),"WLSMV",g,2:4)
mixed <- x
mixed[,1] <- as.numeric(x[,1]>3)
add("mixed levels",mixed,c(4,4),"WLSMV",g,3:4)

set.seed(5221)
n <- 780L
grp <- sample(rep(1:3,c(190,260,330)))
z <- rnorm(n)
w <- z*.24+rnorm(n)
a <- .5*z+rnorm(n)+.24*grp
b <- .56*a+.23*w+(rchisq(n,8)-8)/4
c1 <- .33*grp*b+.3*z+rnorm(n)
items <- sapply(1:9,function(j)cbind(a,b,c1)[,ceiling(j/3)] * (if(j==6)-.82 else .7+j*.03)+rnorm(n,sd=.49+j*.03))
scales <- c(1,1.5,.4,3,1,.75,.6,1.1,.75)
raw <- t(t(items)*scales+(1:9))
add("MLR three factors",raw,c(3,3,3),"MLR",grp,1:3)
bin <- (items[,1:6]>matrix(rep(c(-.8,0,.95,-.66,.1,.72),each=n),n))*1
add("binary groups",bin,c(3,3),"WLSMV",grp,3:4)
add("binary",bin,c(3,3),"WLSMV")

observed <- cbind(z+10,w*3,a,b*1.4+42,c1)
edge <- rbind(c(3,1),c(3,2),c(4,1),c(4,3),c(5,3),c(5,4),c(5,1))
effects <- list(list(c(1,4)),list(c(1,4),3),list(c(1,5)),list(c(1,4,6)),list(c(3,6)),
  list(c(1,5),c(1,4,6),c(3,6)),list(c(1,5),c(1,4,6),c(3,6),7))
add("path bootstrap",observed,integer(),"ML",paths=edge,exo=1:2,effects=effects,B=100)
add("group path bootstrap",observed,integer(),"ML",grp,paths=edge,exo=1:2,effects=effects,B=100,seed=42)
add("group path",observed,integer(),"MLR",grp,paths=edge,exo=1:2,effects=effects)
observed[seq(1,n,8),3] <- NA
observed[seq(4,n,13),2] <- NA
add("path fiml",observed,integer(),"MLR",paths=edge,exo=1:2,effects=effects)
add("path bootstrap fiml",observed,integer(),"ML",paths=edge,exo=1:2,effects=effects,B=100)
chain <- rbind(c(11,10),c(12,11),c(12,10))
for(est in c("ML","MLR")){
 add(paste("sem",est),raw,c(3,3,3),est,paths=chain,exo=10,effects=list(list(c(1,2)),list(c(1,2),3)),
   B=if(est=="ML")100 else 0)
 add(paste("group sem",est),raw,c(3,3,3),est,grp,paths=chain,exo=10,effects=list(list(c(1,2)),list(c(1,2),3)))
}
raw[seq(1,n,6),1] <- NA
raw[seq(2,n,9),7] <- NA
add("residual and fiml",raw,c(3,3,3),"MLR",paths=chain,exo=10,residuals=matrix(c(1,2),1),effects=list(list(c(1,2))))
ordered <- matrix(findInterval(items,c(-.65,-.1,.56)),n)
add("ordinal SEM",ordered,c(3,3,3),"WLSMV",paths=chain,exo=10,effects=list(list(c(1,2))))
add("mixed SEM",cbind(x,complete$education,complete$age),c(4,4),"WLSMV",
  paths=rbind(c(11,10),c(12,11),c(9,12),c(9,10)),exo=10,effects=list(list(c(1,2,3)),list(c(1,2,3),4)))
cat(jsonlite::toJSON(cases,auto_unbox=TRUE,digits=15,na="null"))
