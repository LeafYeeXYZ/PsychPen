# Parse decimals once so all three engines receive exactly the same doubles.
# No sample is enlarged by repeating participants. IDs are used only to align records.
args <- commandArgs(TRUE)
sourceDir <- args[1]
out <- args[2]
source(file.path(out, "io.R"))
input <- function(name) {
  read.csv(file.path(sourceDir, paste0(name, ".csv")), na.strings = c("", "NA"))
}
saveData <- function(name, data, keepMissing = FALSE) {
  if (!keepMissing) data <- data[complete.cases(data), , drop = FALSE]
  stopifnot(all(vapply(data, is.numeric, TRUE)))
  values <- as.double(as.matrix(data))
  stopifnot(all(is.finite(values) | (keepMissing & is.na(values))))
  path <- file.path(out, name)
  writeLines(names(data), paste0(path, ".names"))
  writeBin(values, paste0(path, ".bin"), size = 8, endian = "little")
  restored <- readSample(name, out)
  stopifnot(identical(names(restored), names(data)), identical(as.double(as.matrix(restored)), values))
}
b <- input("bfi")
personality <- b[paste0("N", 1:5)]
saveData("bfi", personality)
stopifnot(all(rowSums(!is.na(personality)) >= 2))
saveData("bfiAll", personality, keepMissing = TRUE)
saveData("sat.act", input("sat.act")[c("ACT", "SATV", "SATQ", "age", "gender")])
saveData("Vocab", input("Vocab")[c("education", "vocabulary")])
saveData("VocabGrowth", input("VocabGrowth")[paste0("grade", 8:11)])
saveData("sleepstudy", input("sleepstudy")[c("Subject", "Days", "Reaction")])
saveData("MathAchieve", input("MathAchieve")[c("School", "SES", "MathAch")])
neuro <- input("NeuroCog")
neuro$group <- match(neuro$Dx, c("Control", "Schizophrenia", "Schizoaffective"))
neuro$male <- match(neuro$Sex, c("Female", "Male")) - 1
saveData("NeuroCog", neuro[c("group", "male", "Speed", "Attention", "Memory", "Verbal", "Age")])
an <- input("anorexia")
an$group <- match(an$Treat, c("Cont", "CBT", "FT"))
saveData("anorexia", an[c("group", "Prewt", "Postwt")])
s <- input("schizophrenia2")
s$event <- match(s$disorder, c("absent", "present")) - 1
visit <- function(month) {
  v <- s[s$month == month, ]
  stopifnot(!anyDuplicated(v$subject))
  v$event[match(unique(s$subject), v$subject)]
}
saveData("schizophrenia2", data.frame(first = visit(0), last = visit(10)))
w <- input("WordMemory")
recall <- function(freq, abstract = "Yes") {
  v <- w[w$Abstract == abstract & w$Frequent == freq, ]
  stopifnot(!anyDuplicated(v$Subject))
  v$Percent[match(unique(w$Subject), v$Subject)]
}
saveData("WordMemory", data.frame(common = recall("Yes"), rare = recall("No")))
saveData("WordConditions", data.frame(ay = recall("Yes"), an = recall("No"),
                                      cy = recall("Yes", "No"), cn = recall("No", "No")))
responses <- input("VerbAgg")
firstItem <- responses[responses$item == "S1WantCurse", ]
stopifnot(!anyDuplicated(firstItem$id), setequal(firstItem$id, responses$id))
saveData("VerbAgg", data.frame(male = match(firstItem$Gender, c("F", "M")) - 1,
                              yes = match(firstItem$r2, c("N", "Y")) - 1, anger = firstItem$Anger))
saveData("Garcia", input("Garcia")[c("prot2", "respappr", "liking", "sexism")])
saveData("StressAnxiety", input("StressAnxiety")[c("stress", "anxiety")])
rec <- input("Friendly")
rec$group <- match(rec$condition, c("Before", "Meshed", "SFR"))
saveData("Friendly", rec[c("group", "correct")])
saveData("small.msq", input("small.msq")[c("anxious", "jittery", "nervous", "calm", "relaxed", "at.ease")])
symptoms <- input("ADHD_df")
saveData("ADHD_df", symptoms[setdiff(names(symptoms), c("rownames", "group"))])
saveData("sleep_disorder_df", input("sleep_disorder_df")[c("manual", "automated", "partial")])
saveData("AddHealth", input("AddHealth")[c("grade", "depression", "anxiety")])
jury <- input("MockJury")
saveData("MockJury", data.frame(appearance = as.numeric(factor(jury$Attr)),
                                crime = as.numeric(factor(jury$Crime)), years = jury$Years))
couples <- input("SexualFun")
choices <- c("Never Fun", "Fairly Often", "Very Often", "Always fun")
stopifnot(!anyDuplicated(couples[c("Husband", "Wife")]))
saveData("SexualFun", data.frame(h = match(couples$Husband, choices),
                                 w = match(couples$Wife, choices), count = couples$Freq))
hs <- input("HS1939")
saveData("HS1939", hs[paste0("x", 1:9)])
saveData("HSFactors", data.frame(sex = hs$sex, school = as.integer(factor(hs$school)),
                                 grade = hs$grade, x1 = hs$x1))
