// Only for the brand-new, isolated acceptance user with an empty Files root.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { config } from '../src/config.js'

const cfg = config(process.env)
const root = cfg.url + '/remote.php/dav/files/' + cfg.user + '/'
async function list(password) {
  const basic = Buffer.from(cfg.user + ':' + password).toString('base64')
  return fetch(root, {
    method: 'PROPFIND',
    headers: { Authorization: 'Basic ' + basic, Depth: '1' },
    redirect: 'manual',
    signal: AbortSignal.timeout(15000)
  })
}

const files = await list(cfg.davPassword)
assert.equal(files.status, 207, 'Cannot list the test account')
const contents = await files.text()
assert.ok(!/officecanary-(?:delay-)?[a-f0-9]{32}\.(docx|xlsx|pptx)/i.test(contents), 'Probe left a test file in storage')
console.log('PASS independent DAV cleanup check')
const rejected = await list(randomUUID())
assert.equal(rejected.status, 401, 'DAV did not reject incorrect credentials with 401')
console.log('PASS invalid DAV password rejected')
