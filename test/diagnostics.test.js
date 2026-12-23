import test from 'node:test'
import assert from 'node:assert/strict'
import {summarizeRequests} from '../integration/requests.js'
import {evidence} from '../src/evidence.js'
import {verify, run} from '../src/run.js'
import {fixture} from '../src/demo.js'
import {config} from '../src/config.js'

test('count connector traffic without copying URLs or secrets',()=>{
  const log = [
    '"POST /index.php/apps/onlyoffice/track?doc=secret HTTP/1.1" 500 56',
    '"POST /index.php/apps/richdocuments/wopi/files/13/contents?access_token=secret HTTP/1.1" 200 42',
    '"GET /remote.php/dav/files/canary/officecanary-example.docx HTTP/1.1" 200 32',
    '"POST /login HTTP/1.1" 403 12'
  ].join('\n')
  assert.deepEqual(summarizeRequests(log,'onlyoffice'),{davGet:1,connectorPost:1,httpErrors:1})
  assert.deepEqual(summarizeRequests(log,'collabora'),{davGet:1,connectorPost:1,httpErrors:0})
  assert.doesNotMatch(evidence({dav:{outcome:'<script>',attempts:'<script>'}}),/script/)
})

test('distinguish a limited final GET, a full GET timeout and a transport error',async()=>{
  for (const [ms,name,outcome] of [[300,'TimeoutError','deadline_during_get'],
    [30000,'TimeoutError','get_timeout'],[30000,'Error','get_error']]) {
    const trace = {}
    await assert.rejects(verify(async()=>{throw Object.assign(new Error('private'),{name})},'x',ms,'docx',trace))
    assert.equal(trace.outcome,outcome)
    assert.equal(trace.downloads,0)
    assert.doesNotMatch(JSON.stringify(trace),/private/)
  }
})

test('late write is observed without reversing a failed check',async t=>{
  const server = await fixture('onlyoffice','late')
  t.after(server.close)
  const cfg = config({OC_URL:server.url,OC_USER:'demo',OC_PASSWORD:'demo',
    OC_CHANNEL:process.env.OC_CHANNEL,OC_EDITOR:'onlyoffice'})
  const report = await run({...cfg,saveMs:250,observeLate:true},'demo')
  assert.equal(report.ok,false)
  assert.equal(report.diagnostics.dav.changed,0)
  assert.equal(report.diagnostics.followUp.outcome,'verified')
  assert.equal(report.diagnostics.followUp.changed,1)
  assert.equal(server.exists(),false)
})
