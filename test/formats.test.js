import { test } from 'node:test'
import assert from 'node:assert/strict'
import JSZip from 'jszip'
import { formats } from '../src/formats.js'
import { verify } from '../src/run.js'
import { config } from '../src/config.js'
import { compare } from '../src/report.js'

const bytes = zip => zip.generateAsync({type:'nodebuffer'})

test('only allow three format profiles and reject cross-format comparisons',()=>{
  const env={OC_URL:'https://cloud.example.org',OC_USER:'test',OC_PASSWORD:'test',OC_EDITOR:'collabora'}
  assert.equal(config(env).format,'docx')
  assert.throws(()=>config({...env,OC_FORMAT:'../../other'}))
  const base={schema:1,scenario:'nextcloud-xlsx-save-v1',mode:'live',ok:true,target:'qa',editor:'collabora',steps:[{}]}
  assert.throws(()=>compare(base,{...base,scenario:'nextcloud-pptx-save-v1'}),/scenario/)
})

test('XLSX verifies cell addresses and resolves referenced rich shared strings only',async()=>{
  const zip=await JSZip.loadAsync(await formats.xlsx.create())
  const path='xl/worksheets/sheet1.xml'
  const xml=await zip.file(path).async('string')
  zip.file('xl/sharedStrings.xml','<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>unused</t></si><si><r><t>mark</t></r><r><t>er</t></r></si></sst>')
  zip.file(path,xml.replace('</row>','<c r="B1" t="s"><v>1</v></c></row>'))
  await verify(()=>bytes(zip),'marker',1000,'xlsx')
  zip.file(path,xml.replace('</row>','<c r="B1" t="inlineStr"><is><t>marker</t></is></c></row>'))
  await verify(()=>bytes(zip),'marker',1000,'xlsx')
  zip.file(path,xml.replace('</row>','<c r="C1" t="s"><v>1</v></c></row>'))
  const trace={}
  await assert.rejects(verify(()=>bytes(zip),'marker',50,'xlsx',trace),/outside B1/)
  assert.equal(trace.cell.elsewhere,true)
  assert.equal(trace.cell.length,0)
  zip.file(path,xml.replace('</row>','<c r="B1" t="inlineStr"><is><t>partial</t></is></c></row>'))
  const partial={}
  await assert.rejects(verify(()=>bytes(zip),'somepartial',50,'xlsx',partial),/absent/)
  assert.deepEqual(partial.fragment,{prefix:0,suffix:7})
  assert.equal(partial.cell.elsewhere,false)
  assert.doesNotMatch(JSON.stringify(partial),/partial/)
})

test('PPTX verifies slide text across runs and ignores notes',async()=>{
  const zip=await JSZip.loadAsync(await formats.pptx.create())
  const path='ppt/slides/slide1.xml'
  const xml=await zip.file(path).async('string')
  zip.file('ppt/notesSlides/notesSlide1.xml',xml.replace('Edit here','marker'))
  await assert.rejects(verify(()=>bytes(zip),'marker',50,'pptx'),/absent/)
  zip.file(path,xml.replace('Edit here','mark</a:t></a:r><a:r><a:t>er'))
  await verify(()=>bytes(zip),'marker',1000,'pptx')
  zip.file(path,xml.replace('Edit here','markermarker'))
  await assert.rejects(verify(()=>bytes(zip),'marker',1000,'pptx'),/duplicate/)
})
