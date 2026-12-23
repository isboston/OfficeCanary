import test from 'node:test'
import assert from 'node:assert/strict'
import { config } from '../src/config.js'
import { fixture } from '../src/demo.js'
import { verify, run } from '../src/run.js'
import { compare, html, save } from '../src/report.js'
import { documentBytes, bodyText } from '../src/docx.js'
import { mkdtemp, readFile, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const env = { OC_USER:'demo',OC_PASSWORD:'SecretDoNotPrint',OC_EDITOR:'onlyoffice',
  OC_CHANNEL:process.env.OC_CHANNEL, OC_URL:'https://example.org/cloud/',OC_SAVE_SECONDS:'1' }

test('config validates before network access',()=>{
  assert.equal(config(env).url,'https://example.org/cloud')
  for(const invalid of [{OC_PASSWORD:''},{OC_URL:'http://example.org'},{OC_EDITOR:'other'},
    {OC_TARGET:'../test'},{OC_SAVE_SECONDS:'0'},{OC_URL:'https://user:pass@example.org'}])
    assert.throws(()=>config({...env,...invalid}))
})

test('verify content, wait for delayed save, reject duplicated marker and damaged files', async()=>{
  assert.equal(await bodyText(await documentBytes('a & b')),'a & b')
  let n=0
  await verify(()=>documentBytes(n++ ? 'OfficeCanary X' : 'OfficeCanary'),'X',3000)
  await assert.rejects(verify(()=>documentBytes('OfficeCanary XX'),'X',100),/duplicate/)
  await assert.rejects(verify(()=>Buffer.from('not a docx'),'X',100),/readable/)
})

test('upgrade comparison and live monitoring output', async()=>{
  const base={mode:'live',schema:1,scenario:'test',target:'qa',editor:'onlyoffice',at:new Date().toISOString(),
    release:'old',ok:true,steps:[{id:'verify',ok:true,ms:100}]}
  const now={...base,release:'new',ok:false,steps:[{id:'verify',ok:false,ms:120}]}
  assert.equal(compare(base,now).status,'regression')
  assert.equal(compare(now,base).status,'invalid baseline')
  assert.throws(()=>compare(base,{...now,mode:'demo'}))
  const root=await mkdtemp(join(tmpdir(),'officecanary-'))
  await save(now,root)
  assert.match(await readFile(join(root,'qa/onlyoffice/live/officecanary.prom'),'utf8'),/officecanary_success\{.*\} 0/)
  await save({...base,mode:'demo'},root)
  assert.equal((await readdir(join(root,'qa/onlyoffice/demo'))).length,2)
})

for (const [editor, fault] of [['onlyoffice'],['eurooffice'],['collabora'],['onlyoffice','lost'],['onlyoffice','replace']]) {
  test('browser fixture '+editor+' '+(fault || 'ok'),async t=>{
    const server=await fixture(editor,fault)
    t.after(server.close)
    const report=await run(config({...env, OC_URL:server.url, OC_EDITOR:editor}),'demo')
    assert.equal(report.ok,!fault,JSON.stringify(report))
    const {input,dav} = report.diagnostics
    assert.equal(input.events.printable,input.expected)
    assert.equal(input.events.save,1)
    assert.equal(dav.outcome,fault==='lost'?'marker_absent':'verified')
    assert.ok(dav.downloads>0)
    assert.match(html(report),/Editor frame keys/)
    assert.equal(server.exists(),fault==='replace')
    assert.equal(report.steps.find(s=>!s.ok)?.id, fault==='lost'?'verify':fault?'cleanup':undefined)
    assert.ok(!JSON.stringify(report).includes(env.OC_PASSWORD))
    assert.match(html(report),/SIMULATED/)
  })
}
