[User guide](README.md) · [简体中文](zh-CN/study.md)

# Score a scale and check follow-up data

Open **Scoring and follow-up**. The 12 records include six participants, duplicate visits, missing values and an out-of-range response.

## Review the fields

In **Variables → Review fields**, distinguish the row key from the participant ID. For SAV data, check labels, scales and missing codes before applying them. Value labels change the display. Analyses and exports keep the underlying codes.

## Score four items

1. Choose **Scale scoring → Try the Q1–Q4 rule**. Q2 is reversed on a 1–5 scale. Blanks and −99 are missing. At least three responses must be valid.
2. Check R01 and R02. Their means are 4 and 4.5. The sum gives 16 and 18. R05 has too few valid responses. The value of 6 on Q4 prevents scoring R08.
3. Select **Create score columns**. Inspect the score, aligned items and flags. For a reliability analysis use the aligned items without reversing Q2 again.

Scoring uses source items before filtering and interpolation. For your own data use the scoring rules for the scale.

## Compare visits

Open **Reshape longitudinal data**. Select participant and wave as keys. Check duplicate visits and changes of group. If both copies of the duplicate key for S05 are held out, eight observations have scores and three people have scores at both visits. Requiring all four items reduces these counts to six and two.

## Choose a layout

For a paired comparison, use one row per person with a column for each occasion. For a [linear mixed model](cluster-models.md), use one row per visit and repeat the participant ID. Check the preview and save a copy before switching layouts.
