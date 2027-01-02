"""Independent likelihood equations and lavaan FIML checks for missingData.test.ts."""

from subprocess import check_output

from mpmath import mp


def reference(digits):
    mp.dps = digits
    complete = [(1, 3), (2, 5), (4, 1), (6, 7)]
    x_only = (5, 8)
    y_only = (2, 4)

    def joint(x, y, a, b, c):
        return (b*x*x + a*y*y - 2*c*x*y) / (a*b - c*c)

    # Twice the negative log likelihood of the observed entries, up to a constant.
    def objective(u, v, a, b, c):
        loss = 4*mp.log(a*b - c*c) + 2*mp.log(a) + 2*mp.log(b)
        loss += sum(joint(x-u, y-v, a, b, c) for x, y in complete)
        return loss + sum((x-u)**2/a for x in x_only) + sum((y-v)**2/b for y in y_only)

    orders = [[int(i == j) for i in range(5)] for j in range(5)]

    def score(*theta):
        return [mp.diff(objective, theta, order) for order in orders]

    solution = mp.findroot(score, (4, 4, 5, 4, 1))
    u, v, a, b, c = solution
    assert a > 0 and a*b > c*c
    assert mp.norm(score(*solution)) < mp.sqrt(mp.eps)
    mp.cholesky(mp.jacobian(score, solution))
    between = 4*joint(mp.mpf(13)/4-u, 4-v, a, b, c)
    x2 = between + 2*(mp.mpf(13)/2-u)**2/a + 2*(3-v)**2/b
    for copies in (1, 100):
        yield x2*copies
        yield mp.exp(-copies*x2/2)  # df = 2
    # Three equally sized pairwise patterns with no complete row. Only the
    # first mean shifts (+1, -1), with pooled ML variance 2 and zero covariances.
    yield 4
    yield mp.gammainc(mp.mpf(3)/2, 2, mp.inf, regularized=True)


low, high = list(reference(60)), list(reference(100))
assert all(abs(a/b - 1) < mp.mpf("1e-40") for a, b in zip(low, high))
print("Independent", [float(x) for x in high])

output = check_output(["Rscript", "--vanilla", "-e", """
little <- function(x) {
    fit <- lavaan::lavCor(x, missing="fiml", output="fit",
                          em.h1.args=list(tol=1e-14, max_iter=2000))
    m <- lavaan::lavInspect(fit, "sampstat")
    patterns <- split(x, apply(is.na(x), 1, paste, collapse=""))
    parts <- sapply(patterns, function(z) {
        j <- !is.na(z[1, ])
        delta <- colMeans(z[, j, drop=FALSE]) - m$mean[j]
        w <- m$cov[j, j, drop=FALSE]
        c(nrow(z) * crossprod(delta, solve(w, delta)), sum(j))
    })
    df <- sum(parts[2, ]) - ncol(x)
    stat <- sum(parts[1, ])
    cat(sprintf("%.17g", c(stat, pchisq(stat, df, lower.tail=FALSE))), "\\n")
}
z <- data.frame(x=c(1,2,4,6,5,8,NA,NA), y=c(3,5,1,7,NA,NA,2,4))
little(z)
little(z[rep(seq_len(nrow(z)), 100), ])
pair <- expand.grid(x=c(-1,1), y=c(-1,1))
little(data.frame(x=c(1+pair$x,pair$x-1,rep(NA,4)),
                  y=c(pair$y,rep(NA,4),pair$x),
                  z=c(rep(NA,4),pair$y,pair$y)))
"""], text=True)
observed = list(map(float, output.split()))
assert len(observed) == len(high)
errors = [float(abs(a-b)/max(1, abs(b))) for a, b in zip(observed, high)]
print("R", observed)
print("R scaled errors", errors)
assert max(errors) < 1e-12
