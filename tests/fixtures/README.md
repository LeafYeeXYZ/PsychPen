# 文件导入样本

除 `utf8.sav` 和 `mixed.parquet` 外，各文件均由下表中的四行练习数据生成。空白单元格表示缺失值。

| score | group |
| ----: | :---- |
|     1 | A     |
|   2.5 | B     |
|    −3 | A     |
|       | B     |

- `utf8.sav` 由 pyreadstat 1.3.8 用 `write_sav(row_compress=True)` 写入 5 行模拟数据，包含长变量名、跨 8 字节块的中文、空字符串、四种测量尺度设置、数值标签、系统缺失和用户缺失码 −99。完整数据见[表格测试](../../packages/psychpen/tests/sheet.test.ts)。
- `labels.sav` 在 `uncompressed.sav` 的四行数据上补入两列的中文标签、数值和文本值标签、数值缺失区间 −9 至 −2、缺失码 99 和文本缺失码 B，用于验证确认前后的差异。
- 使用 pyreadstat 的 `write_sav` 生成 `sample.sav`（`row_compress=True`）和 `uncompressed.sav`（默认设置），用 `write_dta` 生成 `sample.dta`。
- 使用 PyArrow 的 `parquet.write_table` 生成 `sample.parquet`，分数列类型为双精度浮点数。
- `mixed.parquet` 由 PyArrow 27 写入两个行组，使用未压缩的 v2 数据页，关闭字典编码。日期、定点数和嵌套列表等取值见 [Parquet 测试](../../packages/psychpen/tests/parquet.test.ts)。
- 使用 xlwt 生成 `sample.xls`，工作表名为 `Scores`，首行为列名。
- `stream.xlsx` 由 openpyxl 写入不可回退的字节流。生成时将 Python 的 `zipfile.ZIP64_LIMIT` 设为 128，覆盖 ZIP64 目录和数据描述符。

[应用测试](../sheet.test.ts) 还会核对导入后的缺失值和数字转换。运行测试无需安装 Python 或上述工具。
