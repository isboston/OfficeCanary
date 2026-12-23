import { readFile } from 'node:fs/promises'
import JSZip from 'jszip'
import { SaxesParser } from 'saxes'
import { documentBytes, bodyText, mime } from './docx.js'

const root = 'http://schemas.openxmlformats.org/'
const sheet = root + 'spreadsheetml/2006/main'
const drawing = root + 'drawingml/2006/main'
const rel = root + 'officeDocument/2006/relationships'
const type = 'application/vnd.openxmlformats-officedocument.'
const xlsx = type + 'spreadsheetml.sheet'

async function workbook() {
  const zip = new JSZip()
  zip.file('[Content_Types].xml', `<Types xmlns="${root}package/2006/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/>
    <Override PartName="/xl/workbook.xml" ContentType="${xlsx}.main+xml"/>
    <Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type}spreadsheetml.worksheet+xml"/></Types>`)
  const link = (kind, path) => `<Relationships xmlns="${root}package/2006/relationships">
    <Relationship Id="rId1" Type="${rel}/${kind}" Target="${path}"/></Relationships>`
  zip.file('_rels/.rels',link('officeDocument','xl/workbook.xml'))
  zip.file('xl/workbook.xml',`<workbook xmlns="${sheet}" xmlns:r="${rel}"><sheets>
    <sheet name="Canary" sheetId="1" r:id="rId1"/></sheets></workbook>`)
  zip.file('xl/_rels/workbook.xml.rels',link('worksheet','worksheets/sheet1.xml'))
  zip.file('xl/worksheets/sheet1.xml',`<worksheet xmlns="${sheet}"><sheetData>
    <row r="1"><c r="A1" t="inlineStr"><is><t>OfficeCanary</t></is></c></row></sheetData></worksheet>`)
  return zip.generateAsync({type:'nodebuffer'})
}

function parse(xml, ns, start, end) {
  const p = new SaxesParser({xmlns:true})
  let text = ''
  p.on('opentag', tag => {
    text = ''
    if (tag.uri === ns) start(tag.local, tag.attributes)
  })
  p.on('text', value => { text += value })
  p.on('closetag', tag => {
    if (tag.uri === ns) end(tag.local, text)
    text = ''
  })
  p.write(xml).close()
}

async function cells(bytes, inspect) {
  const zip = await JSZip.loadAsync(bytes)
  const strings = []
  let value, address, kind
  const shared = zip.file('xl/sharedStrings.xml')
  if (shared) parse(await shared.async('string'), sheet, tag => {
    if (tag === 'si') value = ''
  }, (tag, text) => {
    if (tag === 't') value += text
    if (tag === 'si') strings.push(value)
  })
  const values = new Map()
  parse(await zip.file('xl/worksheets/sheet1.xml').async('string'),sheet,(tag,attrs)=>{
    if (tag === 'c') {
      address = attrs.r?.value
      kind = attrs.t?.value
      value = ''
    }
  }, (tag,text)=>{
    if (tag === 't' && kind === 'inlineStr') value += text
    if (tag === 'v') value = kind === 's' ? strings[Number(text)] : text
    if (tag === 'c') values.set(address, value)
  })
  if (inspect) inspect(values)
  return [values.get('A1'),values.get('B1')]
}

async function slide(bytes) {
  const zip = await JSZip.loadAsync(bytes)
  const paragraphs = []
  let line = ''
  parse(await zip.file('ppt/slides/slide1.xml').async('string'), drawing, tag => {
    if (tag === 'p') line = ''
  }, (tag,text)=>{
    if (tag === 't') line += text
    if (tag === 'p') paragraphs.push(line)
  })
  return paragraphs
}

export const formats = {
  docx: { mime, create:documentBytes, read: async bytes=>[await bodyText(bytes)] },
  xlsx: { mime:xlsx, create:workbook, read:cells },
  pptx: { mime:type+'presentationml.presentation', read:slide,
    create:()=>readFile(new URL('./template.pptx',import.meta.url)) }
}
