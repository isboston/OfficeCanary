import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {source,writeSourceManifest} from '../src/source-snapshot.js'

test('source snapshots replay exactly and reject modified input',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'officecanary-sources-'))
  try{
    process.env.OC_SOURCE_CAPTURE=dir
    assert.equal(await source('https://example.org/record',async()=>'{"value":1}'),'{"value":1}')
    await source('https://example.org/missing',async()=>null)
    await writeSourceManifest()
    delete process.env.OC_SOURCE_CAPTURE
    process.env.OC_SOURCE_REPLAY=dir
    assert.equal(await source('https://example.org/record',()=>{throw Error('network accessed')}),'{"value":1}')
    assert.equal(await source('https://example.org/missing',()=>{throw Error('network accessed')}),null)
    const manifest=JSON.parse(await readFile(join(dir,'manifest.json'),'utf8'))
    await writeFile(join(dir,manifest.sources.find(x=>x.available).file),'changed')
    await assert.rejects(source('https://example.org/record',()=>null),/hash mismatch/)
    await assert.rejects(source('https://example.org/absent',()=>null),/missing from replay/)
  }finally{delete process.env.OC_SOURCE_CAPTURE;delete process.env.OC_SOURCE_REPLAY;await rm(dir,{recursive:true,force:true})}
})
