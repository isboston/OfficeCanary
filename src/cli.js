import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { config, CheckError } from './config.js'
import { run } from './run.js'
import { compare, save } from './report.js'
import { fixture } from './demo.js'

async function main([command, a, b]) {
  if (command === 'guard') {
    const {upgrade}=await import('./upgrade.js')
    return upgrade(a,b)
  }
  if (command === 'compare') {
    if (!a || !b) throw new CheckError('compare requires two report JSON paths')
    const load = async path => JSON.parse(await readFile(path,'utf8'))
    const diff = compare(await load(a), await load(b))
    console.log(JSON.stringify(diff,null,2))
    return diff.status === 'both passed' ? 0 : 1
  }
  if (!['check','demo','validate'].includes(command)) {
    console.log('Usage: node src/cli.js demo [lost|replace] | validate | check | compare BEFORE.json AFTER.json | guard INPUT_DIR [OUTPUT_DIR]')
    return command && command !== '--help' ? 2 : 0
  }
  if (existsSync('.env')) process.loadEnvFile()
  const isDemo = command === 'demo'
  const env = process.env
  let mock
  try {
    if (isDemo) {
      if (a && !['lost','replace'].includes(a)) throw new CheckError('Unknown demo fault')
      mock = await fixture('onlyoffice',a)
    }
    const cfg = config(mock ? {OC_URL:mock.url, OC_USER:'demo', OC_PASSWORD:'demo',
      OC_EDITOR:'onlyoffice',OC_CHANNEL:env.OC_CHANNEL,OC_TARGET:'fixture',
      OC_RELEASE:a || 'normal',OC_SAVE_SECONDS:'2'} : env)
    if (command === 'validate') { console.log('Configuration valid. No connection attempted.'); return 0 }
    const report = await run(cfg,isDemo?'demo':'live')
    const path = await save(report)
    console.log(report.mode, report.target, report.editor, report.format, report.ok ? 'PASS' : 'FAIL')
    for (const s of report.steps) console.log(s.ok?'PASS':'FAIL', s.id, s.ms+' ms', s.error || '')
    if (report.leftover) console.error('Inspect manually:',report.leftover)
    console.log(path+'.html',path+'.json')
    return report.ok ? 0 : 1
  } finally { mock?.close() }
}
main(process.argv.slice(2)).then(code=>{process.exitCode=code}).catch(error=>{
  console.error(error instanceof CheckError ? error.message : 'Cannot read configuration, input or write report. Check paths and permissions.')
  process.exitCode=2
})
