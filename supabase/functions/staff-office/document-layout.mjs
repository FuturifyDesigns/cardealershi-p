const INK = '192432'
const RED = 'AD263B'
const MUTED = '506074'
const PAPER = 'F5F7FA'
const RULE = 'D7DEE7'
const WHITE = 'FFFFFF'
const WATERMARK_OPACITY = 0.085

const sectionStarts = {
  Customer: 'Customer details',
  Vehicle: 'Vehicle details',
  'Quoted price': 'Quotation summary',
  'Quote validity': 'Validity and terms',
  'Next step': 'Next steps',
  'Payment date': 'Payment details',
  'Agreed amount': 'Account summary',
  'Agreed sale price': 'Sale and payment terms',
  'Terms and conditions': 'Contract terms',
  'Scheduled due date': 'Payment schedule',
  'Buyer signature': 'Signatures',
  Supplier: 'Supplier details',
  'Order status': 'Order details',
  Notes: 'Notes and approval',
}

const primaryAmounts = new Set(['Quoted price', 'Received', 'Outstanding', 'Agreed sale price', 'Order value'])

export function documentBrand(settings = {}) {
  const name = String(settings.name || '').trim()
  return { ...settings, name: !name || /^motorhouse$/i.test(name) ? 'SANTA MOTORS' : name }
}

export function documentContact(brand) {
  return [brand.location, brand.email, brand.phone].filter(Boolean).join('  |  ')
}

function documentSections(lines) {
  const sections = []
  for (const [label, value] of lines) {
    const heading = sectionStarts[label]
      || (label.startsWith('Payment #') && 'Payment history')
      || (label.startsWith('Due ') && 'Payment schedule')
    if (!sections.length || (heading && heading !== sections.at(-1).heading)) {
      sections.push({ heading: heading || 'Document details', rows: [] })
    }
    sections.at(-1).rows.push([label === 'Reference' ? 'Payment reference' : label, String(value ?? '').trim() || '—'])
  }
  return sections
}

export function drawPdf(document, { brand, logo, title, reference, generated, lines }) {
  const left = 46
  const width = document.page.width - left * 2
  const right = left + width
  const valueX = left + 161
  const valueWidth = right - valueX - 12

  function paintPage(continuation = false) {
    const { width: pageWidth, height } = document.page
    document.rect(0, 0, pageWidth, height).fill('#' + PAPER)
    document.rect(0, 0, pageWidth, 7).fill('#' + RED)
    if (logo) {
      document.save().opacity(WATERMARK_OPACITY)
        .image(logo, pageWidth / 2 - 173, height / 2 - 95, { fit: [346, 190], align: 'center', valign: 'center' })
        .restore()
    }
    if (continuation) {
      document.font('Helvetica-Bold').fontSize(13).fillColor('#' + INK)
        .text(title, left, 40, { lineBreak: false })
      document.font('Helvetica').fontSize(9).fillColor('#' + RED)
        .text(reference, right - document.widthOfString(reference), 42, { lineBreak: false })
      document.moveTo(left, 65).lineTo(right, 65).lineWidth(0.6).stroke('#' + RULE)
      document.page.margins.top = 84
      document.y = 84
    }
  }

  paintPage()
  if (logo) document.image(logo, left, 27, { fit: [133, 58], valign: 'center' })
  const brandX = logo ? left + 155 : left
  document.font('Helvetica-Bold').fontSize(16).fillColor('#' + INK)
    .text(brand.name, brandX, 31, { width: right - brandX })
  document.font('Helvetica').fontSize(9).fillColor('#' + MUTED)
    .text(documentContact(brand), brandX, document.y + 4, { width: right - brandX })

  const bannerY = Math.max(98, document.y + 16)
  document.roundedRect(left, bannerY, width, 72, 7).fill('#' + INK)
  document.rect(left + width * 0.66, bannerY + 15, 1, 42).fill('#' + MUTED)
  document.font('Helvetica-Bold').fontSize(22).fillColor('#' + WHITE)
    .text(title, left + 16, bannerY + 14, { width: width * 0.66 - 30, height: 52 })
  const refX = left + width * 0.66 + 15
  document.font('Helvetica-Bold').fontSize(8).fillColor('#E7B5BE')
    .text('DOCUMENT REFERENCE', refX, bannerY + 13, { lineBreak: false })
  document.fontSize(12).fillColor('#' + WHITE)
    .text(reference, refX, bannerY + 26, { width: right - refX - 10 })
  document.font('Helvetica').fontSize(9).fillColor('#' + WHITE)
    .text('Issued ' + generated, refX, bannerY + 48, { lineBreak: false })

  document.y = bannerY + 88
  let flowingText
  // Reapply the branding whenever a long note or payment history flows onto another page.
  document.on('pageAdded', paintContinuation)
  function paintContinuation() {
    paintPage(true)
    if (flowingText) document.font(flowingText.font).fontSize(flowingText.size).fillColor(flowingText.color)
  }
  function measureRow([label, value]) {
    const featured = primaryAmounts.has(label)
    const font = featured ? 'Helvetica-Bold' : 'Helvetica'
    const size = featured ? 15 : 10.5
    document.font(font).fontSize(size)
    const height = Math.max(26, document.heightOfString(value, { width: valueWidth }) + 12)
    return { featured, font, size, height }
  }

  for (const { heading, rows } of documentSections(lines)) {
    const pageBottom = document.page.maxY()
    const firstHeight = measureRow(rows[0]).height
    const firstRowSpace = firstHeight <= pageBottom - 106 ? firstHeight : 45
    if (document.y + 18 + firstRowSpace > pageBottom) document.addPage()
    const headingY = document.y
    document.font('Helvetica-Bold').fontSize(10).fillColor('#' + RED)
      .text(heading.toUpperCase(), left, headingY, { lineBreak: false })
    document.moveTo(left, headingY + 15).lineTo(right, headingY + 15).lineWidth(0.65).stroke('#' + RULE)
    document.y = headingY + 18

    for (const [label, value] of rows) {
      const { featured, font, size, height } = measureRow([label, value])
      if (document.y + Math.min(height, 45) > pageBottom ||
          (height <= pageBottom - 106 && document.y + height > pageBottom)) document.addPage()
      const y = document.y
      if (featured && y + height <= document.page.maxY()) {
        document.roundedRect(left, y, width, height, 4).fill('#E9EDF3')
        document.rect(left, y + 4, 2, height - 8).fill('#' + RED)
      }
      document.font('Helvetica-Bold').fontSize(9.5).fillColor('#' + MUTED)
        .text(label, left + 10, y + 7, { width: 139 })
      const page = document.page
      const color = '#' + (featured ? RED : INK)
      flowingText = { font, size, color }
      document.font(font).fontSize(size).fillColor(color)
        .text(value, valueX, y + 6, { width: valueWidth })
      flowingText = undefined
      document.y = document.page === page ? Math.max(document.y + 5, y + height) : document.y + 6
    }
    document.y += 10
  }
  document.removeListener('pageAdded', paintContinuation)

  const { start, count } = document.bufferedPageRange()
  for (let index = start; index < start + count; index++) {
    document.switchToPage(index)
    const y = document.page.height - 38
    const bottom = document.page.margins.bottom
    document.page.margins.bottom = 0
    document.moveTo(left, y - 8).lineTo(right, y - 8).lineWidth(0.65).stroke('#' + RULE)
    document.font('Helvetica').fontSize(8).fillColor('#' + MUTED)
      .text(brand.name + '  |  ' + reference, left, y, { lineBreak: false })
    const pageLabel = 'Page ' + (index - start + 1) + ' of ' + count
    document.text(pageLabel, right - document.widthOfString(pageLabel), y, { lineBreak: false })
    document.page.margins.bottom = bottom
  }
}

function wordWatermark(docx, logo) {
  const image = new docx.ImageRun({
    ...logo,
    transformation: { width: 460, height: Math.round(460 * logo.transformation.height / logo.transformation.width) },
    floating: {
      behindDocument: true,
      horizontalPosition: { relative: 'page', align: 'center' },
      verticalPosition: { relative: 'page', align: 'center' },
    },
  })
  // ImageRun has positioning support but no opacity option. Add the DrawingML alpha effect to its image.
  const findElement = (element, key) => {
    if (element?.rootKey === key) return element
    return Array.isArray(element?.root) ? element.root.map(child => findElement(child, key)).find(Boolean) : undefined
  }
  const blip = findElement(image, 'a:blip')
  blip?.addChildElement(new docx.BuilderElement({
    name: 'a:alphaModFix',
    attributes: { amount: { key: 'amt', value: Math.round(WATERMARK_OPACITY * 100000) } },
  }))
  return image
}

export async function buildWord(docx, { brand, logo, title, reference, generated, lines }) {
  const { Document, Header, Footer, ImageRun, PageNumber, Packer, Paragraph, TextRun, BorderStyle, Table,
    TableCell, TableRow, WidthType, ShadingType, TableLayoutType } = docx
  const body = (text, options = {}) => new TextRun({ text: String(text), color: INK, ...options })
  const border = { style: BorderStyle.SINGLE, size: 7, color: RULE, space: 5 }
  const noBorder = { style: BorderStyle.NONE }
  const shading = fill => ({ type: ShadingType.CLEAR, fill })
  const children = []
  if (logo) children.push(new Paragraph({ children: [new ImageRun(logo)], keepNext: true }))
  children.push(
    new Paragraph({ keepNext: true, children: [body(brand.name, { bold: true, size: 28 })] }),
    new Paragraph({ keepNext: true, spacing: { after: 260 }, border: { bottom: { ...border, color: RED } },
      children: [body(documentContact(brand), { color: MUTED, size: 18 })] }),
    new Paragraph({ keepNext: true, indent: { left: 180 }, shading: shading(INK), spacing: { before: 125, after: 85 },
      children: [body(title, { bold: true, size: 39, color: WHITE })] }),
    new Paragraph({ keepNext: true, indent: { left: 180 }, shading: shading(PAPER), spacing: { before: 90, after: 145 },
      children: [body('DOCUMENT REFERENCE  ', { bold: true, color: MUTED, size: 16 }),
        body(reference, { bold: true, color: RED, size: 21 }), body('    |    Issued ' + generated, { color: MUTED, size: 18 })] }),
  )
  for (const { heading, rows } of documentSections(lines)) {
    children.push(new Paragraph({ keepNext: true, spacing: { before: 180, after: 95 }, border: { bottom: border },
      children: [body(heading.toUpperCase(), { bold: true, size: 19, color: RED })] }))
    children.push(new Table({
      layout: TableLayoutType.FIXED,
      width: { size: 10106, type: WidthType.DXA },
      columnWidths: [3100, 7006],
      margins: { top: 70, bottom: 70, left: 175, right: 175 },
      borders: { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder, insideHorizontal: noBorder, insideVertical: noBorder },
      rows: rows.map(([label, value]) => {
        const featured = primaryAmounts.has(label)
        return new TableRow({ children: [
          new TableCell({ shading: featured ? shading('E9EDF3') : undefined, children: [
            new Paragraph({ children: [body(label, { bold: true, color: MUTED, size: 19 })] }),
          ] }),
          new TableCell({ shading: featured ? shading('E9EDF3') : undefined, children: [
            new Paragraph({ children: value.split(/\r?\n/).map((line, index) =>
              body(line, { break: index ? 1 : 0, bold: featured, color: featured ? RED : INK, size: featured ? 28 : 21 })) }),
          ] }),
        ] })
      }),
    }))
  }
  const footer = new Footer({ children: [new Paragraph({
    border: { top: border },
    children: [body(brand.name + '  |  ' + reference + '  |  Page ', { color: MUTED, size: 16 }),
      new TextRun({ children: [PageNumber.CURRENT], color: MUTED, size: 16 })],
  })] })
  return Packer.toBuffer(new Document({
    title, creator: brand.name, description: reference,
    styles: { default: { document: { run: { font: 'Arial', size: 21, color: INK } } } },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 720, bottom: 830, left: 900, right: 900 } } },
      headers: logo ? { default: new Header({ children: [new Paragraph({ children: [wordWatermark(docx, logo)] })] }) } : undefined,
      footers: { default: footer }, children,
    }],
  }))
}

export const WORD_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
