import { strToU8, zipSync } from 'fflate'

const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const spreadsheet = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const relationships = 'http://schemas.openxmlformats.org/package/2006/relationships'
const monetary = new Set(['revenue', 'purchase_price', 'expenses', 'profit', 'acquisition', 'vehicleExpenses', 'overhead', 'net'])
const xml = value => String(value ?? '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
}[character]))
const label = key => key.replace(/([a-z])([A-Z])/g, '$1 $2').replaceAll('_', ' ')

function cell(value, address, style = 0) {
  if (typeof value === 'number' && Number.isFinite(value)) return '<c r="' + address + '" s="' + style + '"><v>' + value + '</v></c>'
  return '<c r="' + address + '" s="' + style + '" t="inlineStr"><is><t xml:space="preserve">' + xml(value) + '</t></is></c>'
}
function sheet(rows) {
  const keys = Object.keys(rows[0] || {})
  const column = index => String.fromCharCode(65 + index)
  const headers = keys.map((key, index) => cell(label(key), column(index) + '1', 1)).join('')
  const values = rows.map((row, index) => {
    const line = index + 2
    return '<row r="' + line + '">' + keys.map((key, i) => monetary.has(key)
      ? cell(row[key] / 100, column(i) + line, 2) : cell(row[key], column(i) + line)).join('') + '</row>'
  }).join('')
  return head + '<worksheet xmlns="' + spreadsheet + '"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="20" width="22" customWidth="1"/></cols><sheetData><row r="1">' + headers + '</row>' + values + '</sheetData></worksheet>'
}
export function workbook(data) {
  const sheets = Object.entries({
    Summary: [data.totals], Sales: data.rows, Monthly: data.monthly, Stock: data.stock,
    'Stock movement': data.movement, Enquiries: data.engagement, 'Customer interactions': data.interactionActivity,
  })
  const names = sheets.map(([name], index) => '<sheet name="' + xml(name) + '" sheetId="' + (index + 1) + '" r:id="rId' + (index + 1) + '"/>').join('')
  const rels = sheets.map((_, index) => '<Relationship Id="rId' + (index + 1) + '" Type="' + office + '/worksheet" Target="worksheets/sheet' + (index + 1) + '.xml"/>').join('')
  const types = sheets.map((_, index) => '<Override PartName="/xl/worksheets/sheet' + (index + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')
  const files = {
    '[Content_Types].xml': head + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + types + '</Types>',
    '_rels/.rels': head + '<Relationships xmlns="' + relationships + '"><Relationship Id="rId1" Type="' + office + '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': head + '<workbook xmlns="' + spreadsheet + '" xmlns:r="' + office + '"><sheets>' + names + '</sheets></workbook>',
    'xl/_rels/workbook.xml.rels': head + '<Relationships xmlns="' + relationships + '">' + rels + '<Relationship Id="styles" Type="' + office + '/styles" Target="styles.xml"/></Relationships>',
    'xl/styles.xml': head + '<styleSheet xmlns="' + spreadsheet + '"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF17231E"/><bgColor indexed="64"/></fgColor></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
  }
  sheets.forEach(([, rows], index) => { files['xl/worksheets/sheet' + (index + 1) + '.xml'] = sheet(rows) })
  return zipSync(Object.fromEntries(Object.entries(files).map(([path, source]) => [path, strToU8(source)])))
}