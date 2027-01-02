# Match the constructed records in outliers.test.ts.
options(digits = 17)
x <- c(1, 2, 3, NA, 4, 5, 6, 7, 8, 9, 10, 11, 36)
y <- c(0, 1, 1, 9, 0, -2, 0, 3, 0, 0, -1, NA, 2)
m <- cbind(x, y)
for (v in list(x, y)) {
  z <- drop(scale(v))
  modified <- qnorm(.75) * (v - median(v, na.rm = TRUE)) / mad(v, constant = 1, na.rm = TRUE)
  fences <- quantile(v, c(.25, .75), na.rm = TRUE) + c(-1.5, 1.5) * IQR(v, na.rm = TRUE)
  print(cbind(z, modified))
  print(fences)
  print(list(z = which(abs(z) > 3), mad = which(abs(modified) > 3.5),
             iqr = which(v < fences[1] | v > fences[2])))
}

complete <- na.omit(m)
d2 <- mahalanobis(m, colMeans(complete), cov(complete))
print(cbind(d2, p = pchisq(d2, 2, lower.tail = FALSE)))
critical <- qchisq(.05, 2, lower.tail = FALSE)
print(critical)
print(which(d2 > critical))
