import { readXlsx } from 'psychpen/sheet'
import { createZip } from 'psychpen/zip'
import { describe, expect, it } from 'vite-plus/test'

// Keep the workbook order different from both ZIP entry order and numeric sheet IDs.
async function workbook(rows: string, date1904 = false) {
  const file = await createZip({
    '_rels/.rels':
      '<Relationships><Relationship Id="doc" Type="rel/officeDocument" Target="book/main.xml"/></Relationships>',
    'book/main.xml':
      '<?xml version="1.0"?><workbook xmlns:rel="urn:relationships"><workbookPr date1904="' +
      Number(date1904) +
      '"/><sheets><sheet name="A &amp; B" sheetId="2" rel:id="first"/><sheet name="B" sheetId="1" rel:id="last"/></sheets></workbook>',
    'book/_rels/main.xml.rels':
      '<Relationships><Relationship Id="last" Type="rel/worksheet" Target="sheet1.xml"/>' +
      '<Relationship Id="text" Type="rel/sharedStrings" Target="../strings.xml"/>' +
      '<Relationship Id="first" Type="rel/worksheet" Target="/book/sheet2.xml"/></Relationships>',
    'book/sheet1.xml': 'unused',
    'strings.xml':
      '<sst><si><t>编号</t></si><si><r><t>张</t></r><r><t xml:space="preserve"> 三</t></r><rPh sb="0" eb="1"><t>zhang</t></rPh></si></sst>',
    'book/sheet2.xml':
      '<x:worksheet xmlns:x="urn:sheet"><x:dimension ref="A1:XFD1048576"/><x:sheetData>' +
      rows +
      '</x:sheetData></x:worksheet>',
  })
  return file.buffer
}

describe('XLSX', () => {
  it('按关系读取第一张表，保留稀疏列、共享富文本、编码字符和公式缓存', async () => {
    const bytes = await workbook(
      '<row><c t="s"><v>0</v></c><c t="inlineStr"><is><t>姓&amp;名</t></is></c>' +
        '<c r="AA1" t="str"><v>总分</v></c><c t="str"><v>有效</v></c></row>' +
        '<row><c t="inlineStr"><is><r><t>00</t></r><r><t>1</t></r></is></c><c t="s"><v>1</v></c>' +
        '<c r="AA2"><f>1-4</f><v>-3</v></c><c t="b"><v>0</v></c></row>' +
        '<row/><!-- blank --><row r="1048576"><c t="str"><v>_x005F_x0041__x000D_&#10;&#x1F600;</v></c>' +
        '<c t="inlineStr"><is><t><![CDATA[<A>&]]></t></is></c><c r="AA1048576"><f>1+1</f></c><c t="e"><v>#N/A</v></c></row>',
    )
    const { rows, cols } = await readXlsx(bytes)
    expect(cols.map((c) => c.name)).toEqual(['编号', '姓&名', '总分', '有效'])
    expect(rows).toEqual([
      { 编号: '001', '姓&名': '张 三', 总分: -3, 有效: 0 },
      { 编号: '_x0041_\r\n😀', '姓&名': '<A>&' },
    ])
  })
  it.each([
    [false, 1462.5],
    [true, 0.5],
  ] as const)('日期按照工作簿的日期系统换算，date1904=%s', async (epoch, serial) => {
    const data = await workbook(
      '<row><c t="str"><v>date</v></c><c t="str"><v>time</v></c></row>' +
        '<row><c t="d"><v>1904-01-01T12:00:00</v></c><c t="d"><v>06:00:00</v></c></row>',
      epoch,
    )
    expect((await readXlsx(data)).rows).toEqual([{ date: serial, time: 0.25 }])
  })
  it.each([
    '<row><c t="s"><v>9</v></c></row>',
    '<row><c r="XFE1"><v>1</v></c></row>',
    '<row><c r="A1048577"><v>1</v></c></row>',
    '<row><c><v>NaN</v></c></row>',
    '<row><c><v>1</c></row>',
    '<row><c t="str"><v>&missing;</v></c></row>',
    '<!DOCTYPE row><row/>',
  ])('拒绝无效的单元格或 XML：%s', async (row) => {
    await expect(readXlsx(await workbook(row))).rejects.toThrow('XLSX')
  })
  it('拒绝截断的 ZIP', async () => {
    await expect(readXlsx((await workbook('<row/>')).slice(0, -20))).rejects.toThrow('XLSX')
  })
})
