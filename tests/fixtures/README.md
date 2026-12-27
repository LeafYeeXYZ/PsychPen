# 文件导入样本

这些文件均由下表中的四行练习数据生成。空白单元格表示缺失值。

| score | group |
| ----: | :---- |
|     1 | A     |
|   2.5 | B     |
|    −3 | A     |
|       | B     |

- `labels.sav` 在 `uncompressed.sav` 的四行数据上补入两列的中文标签、数值和文本值标签、数值缺失区间 −9 至 −2、缺失码 99 和文本缺失码 B，用于验证确认前后的差异。
- 使用 pyreadstat 的 `write_sav` 生成 `sample.sav`（`row_compress=True`）和 `uncompressed.sav`（默认设置），用 `write_dta` 生成 `sample.dta`。
- 使用 PyArrow 的 `parquet.write_table` 生成 `sample.parquet`，分数列类型为双精度浮点数。
- 使用 xlwt 生成 `sample.xls`，工作表名为 `Scores`，首行为列名。

[表格测试](../sheet.test.ts) 直接读取这些文件，运行测试无需安装 Python 或上述工具。其他格式还会通过中文、小数和负数的导出与重新导入进行验证。
