const RED = 'C82D40'
const INK = '161C26'
const MUTED = '526174'

export function documentBrand(settings = {}) {
  const name = String(settings.name || '').trim()
  return {...settings,name:!name || /^motorhouse$/i.test(name) ? 'SANTA MOTORS' : name}
}

export function documentContact(brand) {
  return [brand.location,brand.email,brand.phone].filter(Boolean).join('  |  ')
}

export function drawPdf(document,{brand,logo,title,reference,generated,lines}) {
  const pageRight = document.page.width - 50
  if (logo) document.image(logo,50,35,{fit:[131,64]})
  // A subtle centred watermark keeps the document branded without reducing readability.
  if (logo) {
    document.save().opacity(0.055).image(logo, document.page.width / 2 - 105, document.page.height / 2 - 105, { fit: [210, 210], align: 'center', valign: 'center' }).restore()
  }
  const contactX = logo ? 207 : 50
  document.font('Helvetica-Bold').fontSize(19).fillColor('#'+INK).text(brand.name,contactX,40,{width:pageRight-contactX})
  const contact = documentContact(brand)
  if (contact) document.font('Helvetica').fontSize(9).fillColor('#'+MUTED).text(contact,{width:pageRight-contactX})
  document.moveTo(50,119).lineTo(pageRight,119).lineWidth(1.5).stroke('#'+RED)
  document.roundedRect(50,138,document.page.width-100,62,6).fillAndStroke('#F4F6F8','#DDE3E8')
  document.font('Helvetica-Bold').fontSize(22).fillColor('#'+INK).text(title,66,155,{width:300})
  document.font('Helvetica-Bold').fontSize(9).fillColor('#'+MUTED).text('DOCUMENT REFERENCE',390,151)
  document.font('Helvetica-Bold').fontSize(12).fillColor('#'+RED).text(reference,390,165)
  document.font('Helvetica').fontSize(8.5).fillColor('#'+MUTED).text('ISSUED '+generated,390,181)
  document.y = 225
  document.font('Helvetica-Bold').fontSize(9).fillColor('#'+MUTED).text('DOCUMENT DETAILS',50,document.y)
  document.moveTo(50,document.y+15).lineTo(pageRight,document.y+15).lineWidth(.6).stroke('#'+RED)
  document.y += 27
  for (let index=0; index<lines.length; index++) {
    const [label,value] = lines[index]
    const text = String(value ?? '-')
    const height = Math.max(30, document.heightOfString(text,{width:pageRight-210}) + 18)
    if (document.y + height > document.page.height-92) { document.addPage(); document.y=55 }
    if (index % 2 === 0) document.rect(50,document.y-5,pageRight-50,height).fill('#FAFBFC')
    document.font('Helvetica-Bold').fontSize(9.5).fillColor('#'+INK).text(label,64,document.y+4,{width:135})
    document.font('Helvetica').fontSize(10).fillColor('#'+MUTED).text(text,210,document.y+4,{width:pageRight-226})
    document.y += height
  }
  document.moveTo(50,document.y+8).lineTo(pageRight,document.y+8).lineWidth(.6).stroke('#DDE3E8')
  const pages = document.bufferedPageRange()
  for (let page=pages.start;page<pages.start+pages.count;page++) {
    document.switchToPage(page)
    const bottom = document.page.margins.bottom
    document.page.margins.bottom = 0
    document.font('Helvetica').fontSize(8).fillColor('#'+MUTED).text(brand.name+'  |  '+reference+'  |  Confidential business document',50,document.page.height-35,{lineBreak:false})
    document.text('Page '+(page+1)+' of '+pages.count,pageRight-65,document.page.height-35,{lineBreak:false})
    document.page.margins.bottom = bottom
  }
}

export async function buildWord(docx,{brand,logo,title,reference,generated,lines}) {
  const {Document,Footer,HeadingLevel,ImageRun,PageNumber,Packer,Paragraph,TextRun,BorderStyle}=docx
  const children=[]
  const body=(text,options={})=>new TextRun({text:String(text ?? '-'),color:INK,...options})
  if (logo) {
    children.push(new Paragraph({
      spacing:{after:160},
      children:[new ImageRun({...logo,altText:{name:brand.name,title:brand.name,description:brand.name}})],
    }))
  }
  children.push(
    new Paragraph({children:[body(brand.name,{bold:true,size:26})]}),
    new Paragraph({
      spacing:{after:300},
      border:{bottom:{style:BorderStyle.SINGLE,size:10,color:RED,space:9}},
      children:[body(documentContact(brand),{color:MUTED,size:18})],
    }),
    new Paragraph({heading:HeadingLevel.TITLE,children:[body(title,{bold:true,size:42})]}),
    new Paragraph({spacing:{after:320},children:[body(reference+'  |  '+generated,{color:MUTED,size:19})]}),
  )
  for (const [label,value] of lines) {
    children.push(new Paragraph({keepNext:true,spacing:{after:45},children:[body(label,{bold:true,size:20})]}))
    children.push(new Paragraph({
      spacing:{after:150},
      children:String(value ?? '-').split(/\r?\n/).map((line,index)=>body(line,{break:index ? 1 : 0,size:21})),
    }))
  }
  const footer=new Footer({children:[new Paragraph({
    children:[body(brand.name+'  |  '+reference+'  |  ',{color:MUTED,size:16}),new TextRun({children:[PageNumber.CURRENT],color:MUTED,size:16})],
  })]})
  return Packer.toBuffer(new Document({
    title,creator:brand.name,description:reference,
    styles:{default:{document:{run:{font:'Arial',size:21,color:INK}}}},
    sections:[{
      properties:{page:{size:{width:12240,height:15840},margin:{top:920,bottom:900,left:1000,right:1000}}},
      footers:{default:footer},children,
    }],
  }))
}

export const WORD_MIME='application/vnd.openxmlformats-officedocument.wordprocessingml.document'
