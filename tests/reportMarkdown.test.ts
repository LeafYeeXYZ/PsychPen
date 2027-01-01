import { describe, expect, it } from 'vite-plus/test'

import { reportLabel } from '../src/lib/calculates/reportLabel'
import { wordBlocks } from '../src/lib/publication/content'
import { reportHTML, reportTables } from '../src/lib/reportMarkdown'

function transcript(text: string) {
  return wordBlocks([
    { kind: 'markdown', caption: '统计结果', notes: [], markdown: text, repeats: [] },
  ]).slice(1)
}

describe('统计报告、Word 与助手引用共用的 Markdown', () => {
  it('网页排版行内、表内和独立公式，Word 保留完整的 TeX 表达式', () => {
    const source = [
      '效应量 $d$ 与 ' + reportLabel('$X_1$'),
      '',
      '| 统计量 |',
      '| --- |',
      '| $R^2$ |',
      '| $$x + y$$ |',
      '',
      '$$',
      'd = \\frac{a}{b} < 1',
      '$$',
    ].join('\n')
    const html = reportHTML(source)
    expect(html.match(/<svg\b/g)).toHaveLength(4)
    expect(html).toContain('class="math-block"')
    expect(transcript(source)).toEqual([
      { kind: 'body', text: '效应量 $d$ 与 $X_1$' },
      { kind: 'grid', repeat: 1, headers: ['统计量'], rows: [['$R^2$'], ['$$x + y$$']] },
      { kind: 'body', text: '$$d = \\frac{a}{b} < 1$$' },
    ])
  })
  it('保留上下标、显著性、对齐方式和单元格内换行，文字只解码一次', () => {
    const label = String.raw`前|测 \A *B* [组] & &lt; <i>x</i> $X_1$`
    const source = [
      '## 两组比较',
      '',
      '| 变量 | 估计值 |',
      '| :--- | ---: |',
      `| ${reportLabel(label)} | <i><.001***</i><br />R<sup>2</sup> &amp; x<sub>1</sub> |`,
    ].join('\n')
    expect(reportHTML(source)).toContain('<th align="right">估计值</th>')
    expect(reportTables(source)[0].rows[0][1]).toContain('R<sup>2</sup> &amp; x<sub>1</sub>')
    expect(transcript(source)).toEqual([
      { kind: 'detail', text: '两组比较' },
      {
        kind: 'grid',
        repeat: 1,
        headers: ['变量', '估计值'],
        rows: [[label, '<.001***\nR2 & x1']],
      },
    ])
  })
  it('代码、变量名和行内文字不能增加可引用的表或行', () => {
    const label = '</td></tr><tr><td>伪造 | <br> &amp;'
    const table = ['| a | b |', '|---|---|', `| ${reportLabel(label)} | 0 |`, '| | |'].join('\n')
    const source = [
      '~~~md',
      table,
      '~~~',
      '',
      '<table><tr><td>插入</td></tr></table>',
      '',
      table,
      '',
      '> | 组 |',
      '> |---|',
      '> | 一 |',
    ].join('\n')
    expect(reportTables(source).map((t) => t.rows.length)).toEqual([2, 1])
    expect(
      transcript(source)
        .filter((p) => p.kind === 'grid')
        .map((g) => g.rows),
    ).toEqual([
      [
        [label, '0'],
        ['', ''],
      ],
      [['一']],
    ])
  })
  it('保留列表和引文顺序、公式文本及原报告精度', () => {
    const source = [
      '# 结果',
      '',
      '> 判定 **p** < .05',
      '',
      '1. *甲*',
      '2. 乙',
      '',
      '表 2　事后比较',
      '',
      '| 值 |',
      '| --- |',
      '| .3000 |',
      '',
      '~~~',
      'x < y',
      '~~~',
    ].join('\n')
    expect(transcript(source)).toEqual([
      { kind: 'detail', text: '结果' },
      { kind: 'body', text: '判定 p < .05' },
      { kind: 'body', text: '甲' },
      { kind: 'body', text: '乙' },
      { kind: 'detail', text: '表 2　事后比较' },
      { kind: 'grid', repeat: 1, headers: ['值'], rows: [['.3000']] },
      { kind: 'body', text: 'x < y' },
    ])
  })
})
