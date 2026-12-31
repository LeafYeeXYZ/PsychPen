[User guide](README.md) · [简体中文](zh-CN/variables.md)

# Variables

Check column names, types and missing codes before scoring or transforming variables. PsychPen marks and imputes missing values, summarizes the source columns, creates and summarizes derived columns, then filters rows.

**The variable table and expressions use the data before filtering.** Data, plots, analyses and exports use the filtered rows. The effective sample for an analysis also depends on the selected columns and how the method handles missing values.

## Variables

Review each column’s name, type, valid and missing counts, mean, standard deviation, minimum and maximum. If a column is unavailable for a numeric calculation, check its type. When several observations each occur only once, the mode is undefined. For tied modes, the variable table, descriptive statistics and the `mode` function all use the smallest value.

Search for columns by name, label, role or measurement scale. Calculations use the original column names. The group selector shows the number of groups after filtering. Ask the [AI assistant](assistant.md) for valid, missing and distinct counts before and after filtering.

When defining missing codes, imputing values or transforming variables, review **Current settings** for each column. Valid counts include imputed values. The preview shows the first 10 selected columns, but changes apply to all selected columns.

## Review fields

Search by column name or label. A record ID identifies one row. A subject ID can recur across visits. You can change the roles suggested from column names. For scale items, enter both endpoints of the response range and verify them again when scoring.

For SAV files, review labels, measurement scales, numeric or short text value labels, missing codes and missing ranges. When the file omits the measurement scale, PsychPen infers a numeric or categorical type from the data. System missing values are recognized automatically. Review and edit user-defined missing rules by column, then select and apply them. A missing range includes both endpoints.

With value labels enabled, Data shows entries such as “1 · Baseline”. Analyses and exports keep the underlying codes. Editing missing rules updates the column summaries and filter. The original responses stay in this browser.

## Scale scoring

1. Follow the scale manual to select items, enter the response range, mark reverse-scored items and specify missing codes and the minimum valid item count. Choose a mean or sum.
2. Check the preview. Scoring uses the source items before filtering and imputation in the current table. It excludes missing responses before reversing items with `upper + lower − response`. A sum includes only valid responses, with no adjustment for missing items.
3. The score stays blank if too few items are valid or a response is out of range or nonnumeric. Identical responses across all items (at least three) and durations outside the specified limits are flagged for review. You decide which records to exclude.
4. Select **Create score columns**. PsychPen keeps the original items and adds the scale score, aligned item scores and a check column. The default names are `ScaleScore` and `ScaleScore_check`. Use the scale score for modeling. For [reliability or item analysis](statistics.md#reliability-and-agreement), use the aligned items and leave the reverse selection empty. When using individual items, check how the method handles missing responses.

Changing missing codes does not update existing scores. To rescore with the current settings, clear **Use saved missing codes by item**, review any extra missing codes and choose **Revise scoring**. Revising a score under the same name reruns subsequent steps and retains previous reports in the analysis history. Use a new name to keep both scores.

**Save template** downloads the item names and scoring rules as a JSON file of up to 1 MiB. Before loading it for another questionnaire, check that items with the same names have the same meaning.

## Reshape longitudinal data

For a paired comparison, use a wide table with one row per person and a column for each occasion. For a [linear mixed model](statistics.md#mixed-models), use a long table with one row per visit and repeat the subject ID. Check the preview and save a copy before switching layouts.

### Compare visits

Choose the subject ID and wave to identify each visit. Select the group, measurement columns and score for checks. Inspect duplicate visits, group changes and missing measurements. Counts of departures and new participants use the first wave in sorted order as the baseline.

Checks reflect the current filter and selected score. Compare the number of participants with scores at each wave with the number who have scores at every wave. Checks do not remove rows. Reshaping keeps records with missing scores.

### Choose a layout

- **Long to wide** requires a decision about missing IDs or waves and duplicate visits. Set aside all duplicates or keep the first or last row per visit in the current row order. Each wave gets its own source row number and measurement columns.
- **Automatic conversion back to long** uses the source row numbers to restore recorded visits, including rows with no valid measurements. Participants who missed a visit get no extra row for that wave.
- **Manual conversion to long** requires one row per participant and a unique, nonempty ID. Name the wave column, enter the wave labels in order and map each set of measurements in that same order. Other columns repeat for each participant. You can map up to 100 waves manually. Without source row numbers, the output includes every participant–wave combination.

Reshaping takes the filtered, processed values, including any imputations. It clears the current filter and records earlier operations in the processing steps. To score original responses, do so before reshaping or select **Restore original data**.

Restoring the original data removes later processing and derived columns but keeps field descriptions and previous reports. To hand off an analysis, [export the steps](reports.md) first and keep the source data separately.

## Define missing values

If `-99` marks an unanswered item, select the relevant source columns, enter `-99` and press Enter. Confirm each code separately, then select **Apply missing codes**. The same code may be valid in another column. Choose **All variables** on its own only if the codes apply to every source column.

The new codes replace the previous settings for the selected columns. Clear the codes and apply again to use the recorded values. Blank cells remain missing. Centered, standardized and grouped columns update with their source.

## Impute missing values

Select one or more numeric source columns, choose a method and select **Apply imputation**.

- Mean and median imputation use the valid observations in each column.
- Nearest neighbor and Lagrange interpolation need a separate numeric reference column. Selecting all numeric variables excludes the reference. A row with a missing reference value remains unimputed.

Imputation uses the full column before filtering, without splitting observations by participant or class. Interpolating several columns uses only the original valid pairs, so column order does not affect the result. Leave the method blank and apply to clear imputation while keeping the missing codes.

## Transform variables

Select one or more numeric source columns. You can apply several transformations at once.

- **Center** subtracts the column mean and creates `name_centered`.
- **Standardize** divides the centered values by the sample standard deviation and creates `name_z`. It requires at least two valid values and a positive standard deviation.
- **Discretize** takes a group count. Equal width, equal frequency and K-means create `name_equal_width`, `name_equal_frequency` and `name_kmeans`, respectively. Equal-frequency bins keep ties together, so their sizes may differ.

K-means labels groups from 0 in ascending order. Equal values stay together and missing cells stay blank. Choose at most as many groups as there are distinct values. For that group count, K-means minimizes the within-group sum of squares.

Select **Apply transformations** and inspect the results in Variables or Data. Discretizing again replaces the grouped column and keeps other transformations. Apply an empty selection to clear all derived columns for the selected variables.

## Filter rows

Search for columns and insert them into an [expression](#expression-syntax). In the public dataset `HS1939`, `:::x1::: >= mean(:::x1:::)` keeps rows where `x1` is at or above its mean. A missing value in a referenced column excludes that row. Preview the first five rows, then choose **Apply filter**. Choose **Clear filter** to restore all rows.

Using `Math.random()` reveals the random seed. To repeat a sample, use the same source table, steps and seed. See [analysis history and reruns](reports.md).

## Compute a variable

Enter a unique column name and an [expression](#expression-syntax), check the first five rows and choose **Create variable**. In the public dataset `anorexia`, `:::Postwt::: - :::Prewt:::` calculates weight after treatment minus weight before treatment.

PsychPen writes numeric or text results to **all rows**. If a referenced value is missing, the result is missing too. The new column keeps its values when you subsequently change the source settings. Use [scale scoring](#scale-scoring) to align item directions or specify a minimum valid item count.

### Expression syntax

In filters and computed columns, `:::name:::` refers to a value in the current row. Insert the column name to avoid typos. Expressions support numbers, quoted text, comparisons, logical operators, conditional expressions, column summaries and common `Math` functions.

| Task                                                       | Expression                                                                        |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Average five items                                         | `(:::item1::: + :::item2::: + :::item3::: + :::item4::: + :::item5:::) / 5`       |
| Reverse a 1–5 item                                         | `6 - :::item2:::`                                                                 |
| Square, take a square root and find an absolute difference | `:::item1::: ** 2 + Math.sqrt(:::item2:::) + Math.abs(:::item3::: - :::item4:::)` |
| Standardize an item                                        | `(:::item1::: - mean(:::item1:::)) / std(:::item1:::)`                            |
| Group scores by the mean                                   | `:::score::: >= mean(:::score:::) ? 'High' : 'Low'`                               |
| Keep rows where a exceeds b                                | `:::a::: > :::b:::`                                                               |
| Keep values above the mean                                 | `:::a::: > mean(:::a:::)`                                                         |
| Keep values above the mean and below the median            | `(:::a::: > mean(:::a:::)) && (:::a::: < q2(:::a:::))`                            |

#### Column summaries

These functions apply to numeric columns. For example, `mean(:::score:::)` returns the mean score before filtering.

| Functions             | Results                                              |
| --------------------- | ---------------------------------------------------- |
| `min`, `max`          | Minimum and maximum                                  |
| `mean`, `mode`, `std` | Mean, mode and sample standard deviation             |
| `q1`, `q2`, `q3`      | 25th, 50th and 75th percentiles. The median is `q2`. |

#### Arithmetic and conditions

Use parentheses `()` to group operations. Square brackets and braces cannot serve as parentheses.

| Operators                     | Meaning or example                                                                                       |
| ----------------------------- | -------------------------------------------------------------------------------------------------------- |
| `+`, `-`, `*`, `/`, `**`, `%` | Addition, subtraction, multiplication, division, exponentiation and remainder                            |
| `Math.abs()`, `Math.sqrt()`   | `Math.abs(:::a::: - :::b:::)` gives the absolute difference. `Math.sqrt(:::a:::)` gives the square root. |
| `>`, `<`, `>=`, `<=`          | Greater than, less than, greater than or equal to, less than or equal to                                 |
| `==`, `!=`                    | Equal or unequal. Comparing text and numbers can convert their types.                                    |
| `===`, `!==`                  | Compare both value and type                                                                              |
| `&&`, `\|\|`, `!`             | AND, OR and NOT. For example, `!(:::a::: > :::b:::)` means a does not exceed b.                          |
| `? :`                         | Choose between two results, as in `:::a::: > :::b::: ? 'a exceeds b' : 'a is at most b'`.                |

[Supported functions](../../../src/lib/calculates/expression.ts) · [MDN Math reference](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Math)
