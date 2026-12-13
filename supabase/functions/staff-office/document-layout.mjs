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
  if (logo) document.image(logo,50,35,{fit:[131,64]})
  const contactX = logo ? 207 : 50
  document.font('Helvetica-Bold').fontSize(19).fillColor('#'+INK).text(brand.name,contactX,43,{width:document.page.width-contactX-50})
  const contact = documentContact(brand)
  if (contact) document.font('Helvetica').fontSize(9).fillColor('#'+MUTED).text(contact,{width:document.page.width-contactX-50})
  document.moveTo(50,119).lineTo(document.page.width-50,119).lineWidth(1.5).stroke('#'+RED)
  document.font('Helvetica-Bold').fontSize(23).fillColor('#'+INK).text(title,50,144)
  document.font('Helvetica').fontSize(10).fillColor('#'+MUTED).text(reference+'  |  '+generated).moveDown(1.25)
  for (const [label,value] of lines) {
    if (document.y > document.page.height-100) document.addPage()
    document.font('Helvetica-Bold').fontSize(10).fillColor('#'+INK).text(label)
    document.font('Helvetica').fontSize(10.5).fillColor('#'+MUTED).text(String(value ?? '-')).moveDown(.62)
  }
  const pages = document.bufferedPageRange()
  for (let page=pages.start;page<pages.start+pages.count;page++) {
    document.switchToPage(page)
    const bottom = document.page.margins.bottom
    document.page.margins.bottom = 0
    document.font('Helvetica').fontSize(8).fillColor('#'+MUTED).text(brand.name+'  |  '+reference+'  |  '+(page+1),50,document.page.height-35,{lineBreak:false})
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
