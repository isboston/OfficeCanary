import JSZip from 'jszip'
import { SaxesParser } from 'saxes'

const WORD = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
export const mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

export async function documentBytes(text = 'OfficeCanary') {
  const zip = new JSZip()
  zip.file('[Content_Types].xml', `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/>
    <Override PartName="/word/document.xml" ContentType="${mime}.main+xml"/></Types>`)
  zip.file('_rels/.rels', `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
    <Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>`)
  const escaped = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  zip.file('word/document.xml', `<w:document xmlns:w="${WORD}"><w:body>
    <w:p><w:r><w:t>${escaped}</w:t></w:r></w:p><w:sectPr/></w:body></w:document>`)
  return zip.generateAsync({ type: 'nodebuffer' })
}

// Word can split a single typed token over multiple runs.
export async function bodyText(bytes) {
  const zip = await JSZip.loadAsync(bytes)
  const xml = await zip.file('word/document.xml').async('string')
  const parser = new SaxesParser({ xmlns: true })
  let active = false, text = ''
  parser.on('opentag', tag => { active = tag.uri === WORD && tag.local === 't' })
  parser.on('text', value => { if (active) text += value })
  parser.on('closetag', () => { active = false })
  parser.write(xml).close()
  return text
}
