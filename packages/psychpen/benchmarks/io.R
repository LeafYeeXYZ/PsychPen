# Each column is a contiguous block of little-endian binary64 values.
readSample <- function(name, folder = ".") {
  path <- file.path(folder, name)
  keys <- readLines(paste0(path, ".names"))
  file <- paste0(path, ".bin")
  size <- file.size(file)
  stopifnot(length(keys) > 0L, !anyDuplicated(keys), size > 0, size %% (8 * length(keys)) == 0)
  bytes <- readBin(file, "raw", n = size)
  values <- readBin(bytes, "double", n = size / 8, size = 8, endian = "little")
  stopifnot(length(bytes) == size, identical(writeBin(values, raw(), size = 8, endian = "little"), bytes))
  as.data.frame(matrix(values, ncol = length(keys), dimnames = list(NULL, keys)))
}
