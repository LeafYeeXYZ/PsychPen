[User guide](README.md) · [简体中文](zh-CN/study.md)

# Score a scale and check follow-up data

## Review the fields

In **Variables → Review fields**, distinguish the row key from the participant ID. For SAV data, check labels, scales and missing codes before applying them. Value labels change the display. Analyses and exports keep the underlying codes.

## Score a scale

1. In **Variables → Scale scoring**, choose the items and specify the response range, reverse-scored items, missing codes and minimum number of valid responses according to the scale manual. Choose a mean or sum.
2. Check the preview for missing and out-of-range responses. Scoring uses the source items before filtering and interpolation. It excludes missing responses before reversing items. The sum includes only valid responses.
3. Select **Create score columns** and inspect the scores, aligned items and flags. Use the aligned items for reliability analysis without reversing them again.

## Compare visits

Open **Reshape longitudinal data**. Choose the participant ID and wave as keys. Check for duplicate visits, group changes and missing measurements. Review how many participants have scores at each visit and across all visits before comparing them.

## Choose a layout

For a paired comparison, use one row per person with a column for each occasion. For a [linear mixed model](cluster-models.md), use one row per visit and repeat the participant ID. Check the preview and save a copy before switching layouts.
