import test from 'node:test'
import assert from 'node:assert/strict'
import {advisoryReferences} from '../src/cve-review.js'

test('advisories preserve affected components and reject unrelated or withdrawn records',()=>{
  const item={cve_id:'CVE-2025-12345',html_url:'https://github.com/vendor/repo/security/advisories/GHSA-test',published_at:'2025-01-01',vulnerabilities:[{package:{ecosystem:'npm',name:'example'},vulnerable_version_range:'< 2',first_patched_version:{identifier:'2'}}]}
  const records=advisoryReferences([item,{...item,withdrawn_at:'2025-01-02'},{...item,html_url:'https://github.com.evil.test/vendor/repo/security/advisories/x'}],'vendor/repo')
  assert.equal(records.length,1)
  assert.deepEqual(records[0].ref.affected[0],{ecosystem:'npm',package:'example',vulnerable:'< 2',patched:'2'})
  assert.match(records[0].ref.assessment,/manual/)
  assert.throws(()=>advisoryReferences({},'vendor/repo'),/Invalid/)
})
