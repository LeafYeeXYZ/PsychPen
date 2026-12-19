local({
  options(mc.cores = 1L)
  stopifnot(is.raw(dataBytes), length(dataBytes) == 8 * nRows * nCols)
  values <- readBin(dataBytes, "double", n = length(dataBytes) / 8L, endian = "little")
  values[is.nan(values)] <- NA_real_
  dat <- as.data.frame(matrix(values, nrow = nRows))
  rm(values)
  # ANALYSIS
  # 一项对应一张数表，保留缺失值，不依赖额外的 JSON 包。
  unname(vapply(names(output), function(key) {
    tab <- output[[key]]
    if (is.null(dim(tab))) tab <- matrix(tab, nrow = 1L)
    paste(c(key, ncol(tab), sprintf("%.16g", as.numeric(t(tab)))), collapse = "\t")
  }, character(1)))
})
