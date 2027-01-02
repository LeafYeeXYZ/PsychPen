# Match the deletion masks before comparing with base R.
options(digits = 17)
data <- data.frame(x = c(1:6, NA, 8), y = c(2, 1, 3, 4, 6, 5, 7, NA),
                   z = c(8, 1, 5, 3, NA, NA, 3, 4))
items <- cbind(c(1, 2, 3, 4, 3, 6, 1, 3), c(2, 1, NA, 4, 3, 5, 6, 5))
for (rule in c("listwise", "pairwise")) {
  mask <- if (rule == "listwise") complete.cases(data) else rep(TRUE, nrow(data))
  sample <- data[mask, ]
  print(sapply(sample, function(x) c(n = sum(!is.na(x)), M = mean(x, na.rm = TRUE), SD = sd(x, na.rm = TRUE))))
  a <- items[mask & complete.cases(data$x, items), ]
  print(c(n = nrow(a), alpha = 2 * (1 - sum(diag(cov(a))) / var(rowSums(a)))))
  for (method in c("pearson", "spearman")) {
    print(combn(sample, 2, function(two) {
      values <- na.omit(two)
      exact <- !anyDuplicated(values[[1]]) && !anyDuplicated(values[[2]])
      test <- cor.test(values[[1]], values[[2]], method = method, exact = exact)
      c(n = nrow(values), test$estimate, p = test$p.value)
    }))
  }
}
