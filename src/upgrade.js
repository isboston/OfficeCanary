import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { CheckError } from './config.js'
import { guard } from './guard.js'
import { render } from './guard-html.js'

export async function upgrade(input, output='reports/upgrade') {
  if (!input) throw new CheckError('Supply a directory of paired JSON batches')
  const entries=await readdir(input)
  const files=entries.filter(f=>/-(baseline|candidate)\.json$/.test(f))
  const batches=await Promise.all(files.map(async f=>JSON.parse(await readFile(join(input,f),'utf8'))))
  for (const file of entries.filter(f=>f.endsWith('-repeats.json'))) {
    const {meta,repeats}=JSON.parse(await readFile(join(input,file),'utf8'))
    const batch=batches.find(b=>b.meta.editor===meta.editor && b.meta.side===meta.side)
    if (!batch || batch.repeats || !Array.isArray(repeats) ||
        Object.keys(batch.meta).some(key=>batch.meta[key]!==meta[key]))
      throw new CheckError('Unexpected diagnostic batch')
    batch.repeats=repeats
  }
  const report=guard(batches,{
    percent:Number(process.env.OC_SLOW_PERCENT ?? 20),
    floorMs:Number(process.env.OC_SLOW_MS ?? 1000)
  })
  if (process.env.OC_REQUIRE_ALL==='1' && report.pairs.length!==3)
    throw new CheckError('Missing an editor pair')
  await mkdir(output,{recursive:true})
  await writeFile(join(output,'summary.json'),JSON.stringify(report,null,2))
  await writeFile(join(output,'index.html'),render(report))
  console.log(report.status.toUpperCase(),join(output,'index.html'))
  for (const pair of report.pairs) console.log(pair.editor,...pair.rows.map(r=>r.format+'='+r.status))
  return report.status==='pass' ? 0 : 1
}
