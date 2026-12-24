import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {ubuntu} from '../../../src/cve-review.js'

const sample=JSON.parse(await readFile(new URL('./evidence.json',import.meta.url),'utf8'))
assert.equal(sample.package.Name, sample.syft.name)
assert.equal(sample.package.ID, `${sample.syft.name}@${sample.syft.version}`)
const result=ubuntu('CVE-2026-150246', sample.syft.source, sample.syft.sourceVersion || sample.syft.version, new Map([['CVE-2026-150246',sample.osv]]))
assert.equal(result?.open,true)
assert.equal(result.fixed,'1:4.13+dfsg1-4ubuntu3.4')
console.log(JSON.stringify({image:sample.image,package:sample.syft.name,...result},null,2))
