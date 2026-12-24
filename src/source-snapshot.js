import {createHash} from 'node:crypto'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'

const entries = new Map()
const hash = text => createHash('sha256').update(text).digest('hex')
const key = url => hash(url)

export async function source(url, fetcher) {
  const replay=process.env.OC_SOURCE_REPLAY
  if(replay){
    const manifest=JSON.parse(await readFile(join(replay,'manifest.json'),'utf8'))
    const entry=manifest.sources.find(x=>x.url===url)
    if(!entry) throw Error('Source missing from replay: '+url)
    if(!entry.available)return null
    const body=await readFile(join(replay,entry.file),'utf8')
    if(hash(body)!==entry.sha256)throw Error('Source hash mismatch: '+url)
    return body
  }
  const result=await fetcher()
  if(result!==null){
    const dir=process.env.OC_SOURCE_CAPTURE
    const file=key(url)+'.txt'
    if(dir){await mkdir(dir,{recursive:true});await writeFile(join(dir,file),result)}
    entries.set(url,{url,available:true,file,sha256:hash(result)})
  } else entries.set(url,{url,available:false})
  return result
}

export async function writeSourceManifest(){
  const dir=process.env.OC_SOURCE_CAPTURE
  if(!dir)return
  await mkdir(dir,{recursive:true})
  await writeFile(join(dir,'manifest.json'),JSON.stringify({capturedAt:new Date().toISOString(),sources:[...entries.values()].sort((a,b)=>a.url.localeCompare(b.url))},null,2))
}
