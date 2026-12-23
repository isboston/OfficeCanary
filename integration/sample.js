import { requestsSince } from './requests.js'
import { readFile, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { chromium } from 'playwright'
import { run } from '../src/run.js'
import { config } from '../src/config.js'

const {OC_EDITOR:editor, OC_SIDE:side, OC_IMAGE:image, OC_CLOUD_IMAGE:cloudImage} = process.env
const versions = await readFile('reports/versions.txt','utf8')
const browser = await chromium.launch()
const chromiumVersion = browser.version()
await browser.close()
const app = editor === 'collabora' ? 'richdocuments' : editor
const meta = {
  image, cloudImage, editor, side,
  version:versions.match(/(?:version |Development Edition )([0-9.]+)(?: is successfully connected|\s*$)/m)?.[1]
    ?? image.split('@')[0].split(':').pop(),
  nextcloud:versions.match(/versionstring: (\S+)/)[1],
  connector:app+' '+versions.match(new RegExp('- '+app+': (\\S+)'))[1],
  browser:chromiumVersion, node:process.version, runId:process.env.GITHUB_RUN_ID,
  commit:process.env.GITHUB_SHA, runner:process.env.RUNNER_OS+' '+process.env.RUNNER_ARCH,
  playwright:execFileSync('npx',['playwright','--version'],{encoding:'utf8'}).trim()
}
const samples = []
for (let round=0; round<=3; round++) {
  for (const format of ['docx','xlsx','pptx']) {
    const cfg = config({...process.env,OC_FORMAT:format,OC_SAVE_SECONDS:'40'})
    const result = await observe(cfg)
    samples.push({...result,round})
    console.log(editor, side, round, format, result.ok ? 'PASS' : result.steps.find(s=>!s.ok))
    await writeFile('reports/'+editor+'-'+side+'.json',JSON.stringify({meta,samples},null,2))
    if (!result.ok) process.exitCode=1
  }
}

// Keep diagnostic reruns out of the paired timing comparison.
const focus = editor === 'collabora' && side === 'candidate' ? 'xlsx'
  : editor === 'onlyoffice' && side === 'baseline' ? 'docx' : null
if (focus) {
  const repeats = []
  for (let attempt=1; attempt<=6; attempt++) {
    const cfg = config({...process.env,OC_FORMAT:focus,OC_SAVE_SECONDS:'40'})
    // Alternate immediate and delayed starts only in the separate series.
    const result = await observe({...cfg,settleMs:attempt%2===0 ? 2000 : 0})
    repeats.push(result)
    console.log('Diagnostic repeat',attempt,focus,result.ok,result.diagnostics)
    await writeFile('reports/'+editor+'-'+side+'-repeats.json',JSON.stringify({meta,repeats},null,2))
    if (!result.ok) process.exitCode=1
  }
}

async function observe(cfg) {
  const result = await run({...cfg,observeLate:true})
  if (result.diagnostics) result.diagnostics.requests = requestsSince(result.at,editor)
  return result
}
