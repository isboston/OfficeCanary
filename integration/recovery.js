// Destructive assertions restricted to disposable synthetic files on the CI loopback lab.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { config } from '../src/config.js'
import { storage } from '../src/nextcloud.js'
import { documentBytes, mime } from '../src/docx.js'
import { run, verify } from '../src/run.js'

const cfg = config({...process.env, OC_FORMAT:'docx'})
assert.equal(cfg.url,'http://127.0.0.1:8080')
assert.equal(cfg.user,'canary')
assert.equal(cfg.target,'acceptance')
assert.ok(process.env.READER_PASSWORD)
const owner = {user:cfg.user,password:cfg.davPassword}
const reader = {user:'reader',password:process.env.READER_PASSWORD}
function request(account, path, method, body, headers={}) {
  const auth = Buffer.from(account.user+':'+account.password).toString('base64')
  return fetch(cfg.url + path, {method,body,redirect:'manual',signal:AbortSignal.timeout(15000),
    headers:{Authorization:'Basic '+auth,...headers}})
}
function dav(account, name, method, bytes) {
  return request(account,'/remote.php/dav/files/'+account.user+'/'+name,method,bytes,{'Content-Type':mime})
}

const name = 'officecanary-'+randomUUID().replaceAll('-','')+'.docx'
const original = await documentBytes('OfficeCanary untouched')
const sentinel = storage(cfg,name)
const delayedName = name.replace('officecanary-', 'officecanary-delay-')
const other = storage(cfg,delayedName)
try {
  await sentinel.upload(original)
  const share = await request(owner,'/ocs/v2.php/apps/files_sharing/api/v1/shares?format=json','POST',
    new URLSearchParams({path:'/'+name,shareType:'0',shareWith:reader.user,permissions:'1'}),
    {'OCS-APIRequest':'true',Accept:'application/json'})
  assert.equal(share.ok,true,'Cannot create read-only share')
  const {ocs} = await share.json()
  assert.equal(ocs.meta.status,'ok')
  const visible = await dav(reader,name,'GET')
  assert.equal(visible.status,200)
  assert.ok(Buffer.from(await visible.arrayBuffer()).equals(original))
  const denied = await dav(reader,name,'PUT',await documentBytes('unauthorized change'))
  assert.equal(denied.status,403,'Expected write denial on read-only share')
  assert.ok((await sentinel.read()).equals(original))
  console.log('PASS shared DOCX readable, PUT denied, owner bytes unchanged')

  await other.upload(original)
  const marker = randomUUID()
  let reads = 0
  await verify(async ms=>{
    const bytes = await other.read(ms)
    if (++reads === 2) {
      // The first two reads must see the stale version. Publish a real update
      // only after collecting the second response, independently of the editor.
      assert.ok(bytes.equals(original))
      const result = await dav(owner,delayedName,'PUT',await documentBytes('OfficeCanary '+marker))
      assert.ok(result.ok,'Delayed PUT failed')
    }
    return bytes
  },marker,30000)
  assert.ok(reads >= 3)
  console.log('PASS delayed WebDAV write after two stale reads')

  const interrupted = await run(cfg,'live', async session => {
    await session.page.context().close()
  })
  assert.equal(interrupted.ok,false)
  assert.equal(interrupted.steps.find(s=>!s.ok)?.id,'edit_close')
  assert.equal(interrupted.steps.at(-1).id,'cleanup')
  assert.ok(interrupted.steps.at(-1).ok)
  await sleep(3000)
  assert.ok((await sentinel.read()).equals(original))
  console.log('PASS interrupted browser session reported, cleanup succeeded, unrelated DOCX unchanged')
} finally {
  await Promise.all([other,sentinel].filter(file=>file.created).map(file=>file.cleanup()))
}
