import {test} from 'node:test'
import assert from 'node:assert/strict'
import {guard,formats} from '../src/guard.js'
import {render} from '../src/guard-html.js'

function batch(side, times=[40000,10000,10000,10000]) {
  const meta={editor:'onlyoffice', image:side, side,version:side,commit:'test',
    nextcloud:'33',cloudImage:'nc',connector:'app',browser:'chromium',runner:'linux',
    node:'24',playwright:'1',runId:'1'}
  const samples=formats.flatMap(format=>times.map((ms,round)=>({
    schema:1,mode:'live',scenario:'nextcloud-'+format+'-save-v1',format,editor:meta.editor,
    target:'qa',release:side,round,ok:true,steps:['browser','login','upload','open','edit_close','verify','cleanup']
      .map(id=>({id,ok:true,ms:id==='open'?ms:0}))
  })))
  return {meta,samples}
}

test('ignore initial run and individual outliers, enforce both tolerances',()=>{
  const a=batch('baseline')
  const compare=(times,options)=>guard([a,batch('candidate',times)],options)
  assert.equal(compare([90000,10000,10000,90000]).status,'pass')
  assert.equal(compare([0,12000,12000,19000]).status,'pass')
  assert.equal(compare([0,13000,9000,15000]).status,'review')
  assert.equal(compare([0,13000,9000,15000],{floorMs:5000}).status,'pass')
  assert.equal(compare([0,13000,9000,15000],{percent:40}).status,'pass')
  assert.throws(()=>compare(undefined,{percent:-1}))
})
test('any failed check takes precedence over timing, including initial run',()=>{
  const a=batch('baseline'),b=batch('candidate')
  b.samples[0].ok=false
  assert.equal(guard([a,b]).status,'failed')
  a.samples[1].ok=false
  assert.equal(guard([a,b]).status,'invalid')
})
test('reject unmatched builds and incomplete, duplicated or simulated batches',()=>{
  const a=batch('baseline')
  assert.throws(()=>guard([a]))
  for(const change of [b=>b.meta.browser='other',b=>b.samples.pop(),b=>b.samples[1].round=0,
    b=>b.samples[0].mode='demo',b=>b.samples[1].steps.pop(),b=>b.meta.image='baseline']){
    const b=batch('candidate')
    change(b)
    assert.throws(()=>guard([a,b]))
  }
})
test('HTML escapes operator labels and includes both languages',()=>{
  const b=batch('candidate')
  b.meta.version='<script>alert(1)</script>'
  const html=render(guard([batch('baseline'),b]))
  assert.ok(!html.includes('<script>alert'))
  assert.match(html,/Русский/)
  assert.match(html,/24 \/ 24/)
})

test('diagnostic failures affect decisions without changing timing medians',()=>{
  const a=batch('baseline'), b=batch('candidate')
  b.repeats=[{...b.samples[0],ok:false,diagnostics:{dav:{outcome:'marker_absent'}}}]
  const report=guard([a,b])
  assert.equal(report.status,'failed')
  assert.equal(report.pairs[0].rows[0].after.median,10000)
  assert.match(render(report),/Метка не найдена/)
  a.repeats=[{...a.samples[0],ok:false}]
  assert.equal(guard([a,b]).status,'invalid')
  b.repeats[0].release='unrelated'
  assert.throws(()=>guard([a,b]))
})
