# Variables

Choose a category or press `/` to search. **Filtering follows missing-value handling and transformations.** Standardization always uses the mean and sample standard deviation before filtering.

| Operation                                                                | Data used                                                                                           |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| [Scale scoring](#scale-scoring) and [dummy coding](#dummy-coding)        | Source columns before filtering or imputation in the current table                                  |
| Variable table, transformations and [expressions](#expression-syntax)    | All rows, including imputed values                                                                  |
| Data preview, [reshaping](#choose-a-layout), analyses, plots and exports | Rows retained by the filter. Each method handles missing values in the selected columns separately. |

## Variables

The variable table shows column types, valid and missing counts and descriptive statistics. Valid counts include imputed values. The group selector counts groups after filtering. The [AI assistant](assistant.md) can compare valid, missing and distinct counts before and after filtering.

When multiple observations each occur only once, the mode is undefined. For tied modes, the variable table, descriptive statistics and the `mode` function all use the smallest value.

For missing codes, imputation and transformations, **Current settings** previews the first 10 selected columns. Changes apply to all selected columns.

## Review fields

Search by name, label, role or measurement scale. Calculations use the original column names. A record ID identifies a single row, while a subject ID can recur across visits. Roles inferred from column names are editable. Item ranges require both endpoints.

SAV files can specify variable labels, measurement scales and value labels for numbers or short strings. When the scale is unspecified, PsychPen infers a numeric or categorical type. Value labels affect the display only. Analyses and exports use the original codes.

## Define missing values

Missing codes apply to individual source columns. For example, define `-99` only for items that use it to indicate a skipped response. PsychPen recognizes SAV system missing values automatically. Select and apply user-defined missing codes and ranges to enable them. Ranges include both endpoints.

New definitions replace previous ones for the selected columns and update summaries, derived variables and filters. Applying an empty set of codes restores the recorded values. Blank cells remain missing.

## Impute missing values

Imputation uses the full column before filtering, without grouping by participant or class. When imputing multiple columns, each uses the same data before imputation.

| Method           | Replacement                                                                                                                                                                              |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mean or median   | Mean or median of the valid observations in the column                                                                                                                                   |
| Nearest neighbor | Value from the row with the closest reference value. The earliest valid row breaks ties.                                                                                                 |
| Lagrange         | Mean of the observations at an exact reference match. Otherwise, polynomial interpolation uses up to three distinct reference points on each side, averaging observations at each point. |

The last two methods require a separate numeric reference column. Selecting all numeric columns excludes that reference. Rows with missing reference values remain unimputed. Apply an empty method to clear imputation while keeping the missing codes.

## Scale scoring

Score multiple scales and dimensions together. Scoring retains the original items and adds scores, aligned items and check columns. Dimensions use a subset of their scale’s items and share its range, keying and missing codes. Each scale and dimension has its own minimum valid item count and choice of mean or sum.

- **Reverse scoring** excludes missing responses before applying `upper + lower − response`. For [reliability or item analysis](statistics/reliability.md), use the aligned items without reversing them again.
- **Missing responses** drop out of the mean or sum. Sums are not prorated. Each scale or dimension stays blank if too few of its items are valid or any of its responses are out of range or nonnumeric.
- **Review flags** identify identical original responses across all items (at least three) and missing, invalid or out-of-range response times. These flags alone do not suppress the score.

### Revise and reuse scoring rules

Existing scores retain the original missing rules. To use current rules, clear **Use saved missing codes by item** when revising a score and specify any additional codes. Revising a score under the same name reruns subsequent processing steps. To keep both versions, rename the scale and each dimension.

A scoring template stores item names and rules in a JSON file (up to 1 MiB) for reuse across questionnaires with matching item names and meanings.

[API · `scaleScorer`](https://psychpen.leaf.place/docs/api/functions/psychpen.scaleScorer/)

## Dummy coding

The first observed category is the default reference. Each other category gets a column with 1 for members and 0 for all other observed categories. The reference group has zeros in every column. Missing values stay blank throughout. Changing the reference replaces the existing dummy columns for that variable.

[API · `dummyCode`](https://psychpen.leaf.place/docs/api/functions/categorical.dummyCode/)

## Experiment data

[Append multiple files](data.md#import-data) first if needed. Summarize filtered trials by participant, condition and block using values before imputation.

With a response outcome column, only correct trials contribute to reaction times. Accuracy, error and omission rates use all nonpractice trials with complete grouping data, regardless of reaction time exclusions. Missing outcomes count as omissions.

Reaction time limits include both endpoints. Optionally exclude outliers once using a sample SD cutoff around the mean for each participant or each condition combination within participant.

The trial review lists reasons for exclusion. The long table has one row per participant and condition combination. The wide table supports [repeated-measures ANOVA](statistics/anova.md#repeated-measures-anova) and condition differences (A − B, blank if either is missing). Applying either table clears filters and variable settings. The report stays available and you can restore the original data.

[API · `aggregateTrials`](https://psychpen.leaf.place/docs/api/functions/psychpen.aggregateTrials/)

## Reshape longitudinal data

Paired tests typically use a wide table with one row per participant and one column per occasion. A [linear mixed model](statistics/mixed.md) uses a long table with one row per visit and the same subject ID across visits.

### Compare visits

Subject ID and wave identify each visit. Checks cover duplicates, group changes and missing measurements. Counts use the current filter and selected score, distinguishing participants with scores at each wave from those with scores at every wave. Departures and new entries are relative to the first wave in sorted order. Checks leave all rows intact.

### Choose a layout

- **Long to wide** requires resolving missing IDs or waves. For duplicate visits, set aside all duplicates or keep the first or last row in the current order. Each wave gets its own source row number and measurement columns.
- **Automatic conversion back to long** uses source row numbers to restore recorded visits, even those with no valid measurements. Missed visits produce no extra rows.
- **Manual conversion to long** requires unique, nonempty IDs. Map each set of measurements in wave label order, up to 100 waves. Other columns repeat across visits. Without source row numbers the result includes every participant–wave combination.

Reshaping retains imputed values, clears the active filter and records previous processing steps. Score original responses before reshaping. **Restore original data** removes processing steps and derived columns added after import but preserves field descriptions and the [statistical report](reports.md).

## Transform variables

A numeric column can have several transformations. Derived columns update when the source column’s missing settings change. Discretizing again replaces only the grouped column. An empty selection removes centering, standardization and binning for the selected variables. Clear dummy coding separately.

| Method          | Calculation                                                                                                      | Column suffix      |
| --------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------ |
| Center          | Subtract the mean                                                                                                | `_centered`        |
| Standardize     | Divide centered values by the sample SD. Requires at least two valid values and a positive SD.                   | `_z`               |
| Equal width     | Divide the range into equal intervals                                                                            | `_equal_width`     |
| Equal frequency | Assign each distinct value by its first position in sorted order. Ties stay together, so group sizes may differ. | `_equal_frequency` |
| K-means         | Minimize the within-group sum of squares for the given group count                                               | `_kmeans`          |

Groups are numbered from 0 in ascending order. Missing values stay blank. Choose between two groups and the number of valid observations. K-means also limits the group count to the number of distinct values.

[API · `centralize`](https://psychpen.leaf.place/docs/api/functions/psychpen.centralize/) · [API · `standardize`](https://psychpen.leaf.place/docs/api/functions/psychpen.standardize/) · [API · `kmeans1d`](https://psychpen.leaf.place/docs/api/functions/psychpen.kmeans1d/)

## Filter rows

A filter keeps rows that satisfy an [expression](#expression-syntax). A missing value in any referenced column excludes the row. Clearing the filter restores all rows.

For example, in the public dataset `HS1939`, `:::x1::: >= mean(:::x1:::)` keeps observations where `x1` is at or above the full-table mean.

When sampling with `Math.random()`, the random seed defaults to the local date in YYYYMMDD format. The same source table, processing steps and seed reproduce the sample.

## Sampling & assignment

Each row retained by the filter is a separate unit. Strata and optional IDs use recorded values before imputation. Rows with missing strata are excluded. If you select an ID, it must be present and unique across eligible rows.

- **Sampling** allocates up to one million draws in proportion to eligible stratum sizes. The new column counts draws per row, including zero. Filtering by draw count keeps each selected row only once. To preserve repeated draws in order, export the sample from the preview.
- **Assignment** creates 2–100 nonempty groups numbered from 1. Equal allocation keeps group sizes within one row of each other overall and in each stratum. Specify positive ratios or positive group sizes that sum to the eligible count. For unequal allocations, each group's final total is apportioned by stratum size, rounding up or down.

Proportional allocations use the largest remainder method for stratum sample sizes and overall group sizes, with random tie-breaking. Confirming adds a column, leaves excluded rows blank and preserves the filter.

Changing the filter leaves saved values intact. Reusing a plan applies the current filter. Revising an earlier scale reruns subsequent allocations. Reproduction requires the same eligible rows, row order, strata, plan and seed.

[API · `randomizeRows`](https://psychpen.leaf.place/docs/api/functions/psychpen.randomizeRows/)

## Compute a variable

The [expression](#expression-syntax) writes numeric or text results to **all rows** under a unique column name. A missing value in any referenced column gives a missing result. Later changes to source settings leave the saved values unchanged.

For example, in the public dataset `anorexia`, `:::Postwt::: - :::Prewt:::` gives the change in weight after treatment. Positive values indicate a gain.

## Expression syntax

Filters and computed variables share the same syntax. Use `:::name:::` for a value in the current row and quotation marks for text.

| Task                               | Expression                                          |
| ---------------------------------- | --------------------------------------------------- |
| Reverse a 1–5 item                 | `6 - :::item2:::`                                   |
| Create a dummy variable            | `:::group::: === 'Treatment' ? 1 : 0`               |
| Group scores by the mean           | `:::score::: >= mean(:::score:::) ? 'High' : 'Low'` |
| Keep ages 18 through 25            | `:::age::: >= 18 && :::age::: <= 25`                |
| Absolute difference between scores | `Math.abs(:::post::: - :::pre:::)`                  |

### Column summaries

These functions use valid values in numeric columns before filtering.

| Functions             | Results                                              |
| --------------------- | ---------------------------------------------------- |
| `min`, `max`          | Minimum and maximum                                  |
| `mean`, `mode`, `std` | Mean, mode and sample standard deviation             |
| `q1`, `q2`, `q3`      | 25th, 50th and 75th percentiles. The median is `q2`. |

### Arithmetic and conditions

| Operators                     | Meaning                                                                       |
| ----------------------------- | ----------------------------------------------------------------------------- |
| `+`, `-`, `*`, `/`, `**`, `%` | Addition, subtraction, multiplication, division, exponentiation and remainder |
| `>`, `<`, `>=`, `<=`          | Greater than, less than, greater than or equal to, less than or equal to      |
| `==`, `!=`                    | Equal or unequal. Comparisons between text and numbers may convert types.     |
| `===`, `!==`                  | Compare both value and type                                                   |
| `&&`, `\|\|`, `!`             | AND, OR and NOT                                                               |
| `? :`                         | Return the first value if the condition holds, otherwise the second           |

Parentheses control the order of operations. Supported [math functions](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Math) include `Math.abs()`, `Math.sqrt()` and `Math.log()`.
