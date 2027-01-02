# Compare the 216 complete and incomplete patterns in scaleScoring.test.ts.
grid <- expand.grid(c = c(1:5, NA), b = c(1:5, NA), a = c(1:5, NA))
keyed <- with(grid, cbind(a, b = 6 - b, c))
total <- rowMeans(keyed, na.rm = TRUE)
total[rowSums(!is.na(keyed)) < 2] <- NA
first <- rowSums(keyed[, 1:2], na.rm = TRUE)
first[first == 0] <- NA
second <- rowMeans(keyed[, 2:3])
other <- grid$b + 2
for (i in seq_along(total)) {
  cat(paste(sprintf("%.17g", c(total[i], first[i], second[i], other[i])), collapse = ","), "\n", sep = "")
}
