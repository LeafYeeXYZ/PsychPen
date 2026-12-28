[User guide](README.md) · [简体中文](../variables.md)

# Prepare variables

In **Variables**, inspect the source columns, valid counts and missing values. Set missing codes before imputing or transforming values.

## Define missing codes

Select the source columns, enter each code and press Enter. Apply the settings to replace the previous codes for those columns. Clear the codes and apply again to use the recorded values. A code such as −99 may represent a valid response in another column.

## Impute missing values

Check that the predictor and outcome are paired correctly. Interpolation uses the valid pairs in the full column before filtering. It does not automatically split observations by subject or class. To remove interpolation, leave the method empty and apply.

## Center, standardize or group

Centering subtracts the mean. Standardizing also divides by the sample standard deviation, so a constant column cannot be standardized. For bins choose equal width, equal frequency or K-means. Tied values stay together, so equal-frequency bins can differ in size.

K-means assigns labels from 0 in ascending order and leaves missing cells blank. Choose at most as many groups as there are distinct values. For that number of groups, K-means minimizes the within-group sum of squares.

## Filter rows

With the reading example open, enter `:::ReadingInterest::: >= mean(:::ReadingInterest:::)`. Inspect the first five records, then apply the filter. It retains 149 rows. A missing value in a referenced column excludes that row. The filter affects analyses, plots and exports.

![Preview a filter](../../readme/en/filter.png)

## Compute a column

With **Statistics practice**, name a column `Change` and enter `:::Posttest::: - :::Pretest:::`. The new column stores values for all rows at the time you create it. For questionnaire items, use [scale scoring](study.md) to align item directions and specify the minimum valid count.

![Preview a computed column](../../readme/en/compute.png)
