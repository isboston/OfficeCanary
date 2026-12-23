import { CheckError } from './config.js'

export const editors = ['onlyoffice','eurooffice','collabora']
export const formats = ['docx','xlsx','pptx']
const stages = ['browser','login','upload','open','edit_close','verify','cleanup']
const sides = ['baseline','candidate']
const requireValue = (ok, message) => { if (!ok) throw new CheckError(message) }

function measure(sample) {
  requireValue(sample.mode === 'live' && sample.schema === 1 &&
    sample.scenario === 'nextcloud-'+sample.format+'-save-v1' &&
    typeof sample.ok === 'boolean' && Array.isArray(sample.steps),'Invalid live sample')
  if (!sample.ok) return { diagnostics:sample.diagnostics, failed:sample.steps.find(s=>!s.ok)?.id || 'unknown' }
  requireValue(sample.steps.length === stages.length && sample.steps.every((step,i)=>
    step.id===stages[i] && step.ok===true && Number.isSafeInteger(step.ms) && step.ms>=0),
    'Incomplete or invalid successful sample')
  const [open,edit,verify]=sample.steps.slice(3,6).map(s=>s.ms)
  return {diagnostics:sample.diagnostics,open,edit,verify,ms:open+edit+verify}
}

function summarize(batch, format) {
  const values = batch.samples.filter(s=>s.format===format).sort((a,b)=>a.round-b.round)
  requireValue(values.length===4 && values.every((s,i)=>s.round===i),
    'Need one initial and three repeated runs per format')
  const [first,...warm]=values.map(measure)
  const failed = [first,...warm].find(s=>s.failed)?.failed
  const median = warm.some(s=>s.failed) ? null : warm.map(s=>s.ms).sort((a,b)=>a-b)[1]
  return {first,warm,median,failed}
}

export function guard(batches, {percent=20, floorMs=1000}={}) {
  requireValue([percent,floorMs].every(v=>Number.isFinite(v) && v>=0),'Invalid timing threshold')
  requireValue(Array.isArray(batches) && batches.length>0,'No measurements supplied')
  const groups = new Map()
  for (const {meta,samples,repeats=[]} of batches) {
    requireValue(editors.includes(meta?.editor) && sides.includes(meta.side),'Invalid editor or side')
    const group = groups.get(meta.editor) || {}
    requireValue(!group[meta.side],'Duplicate measurement batch')
    for (const key of ['image','cloudImage','version','nextcloud','connector','browser','node','playwright','runner','commit'])
      requireValue(typeof meta[key]==='string' && meta[key].length>0,'Missing build field: '+key)
    requireValue(Array.isArray(samples) && samples.length===12 &&
      samples.every(s=>s.editor===meta.editor && s.target && s.target===samples[0].target &&
        s.release && s.release===samples[0].release && formats.includes(s.format)),
      'Inconsistent or incomplete batch')
    requireValue(Array.isArray(repeats) && repeats.every(s=>s.editor===meta.editor &&
      s.target===samples[0].target && s.release===samples[0].release && formats.includes(s.format)),
      'Inconsistent diagnostic repeats')
    group[meta.side]={meta,samples,repeats}
    groups.set(meta.editor,group)
  }
  const pairs=[]
  for (const editor of editors.filter(e=>groups.has(e))) {
    const {baseline:a,candidate:b}=groups.get(editor)
    requireValue(a && b,'Missing comparison side: '+editor)
    for (const key of ['cloudImage','nextcloud','connector','browser','node','playwright','runner','commit'])
      requireValue(a.meta[key]===b.meta[key],'Environment mismatch: '+key)
    requireValue(a.samples[0].target===b.samples[0].target,'Different targets')
    requireValue(a.meta.image!==b.meta.image && a.samples[0].release!==b.samples[0].release,
      'Expected two different editor builds')
    if (pairs.length && pairs[0].baseline.nextcloud !== a.meta.nextcloud)
      throw new CheckError('Report mixes Nextcloud versions')
    const rows = formats.map(format=>{
      const before=summarize(a,format), after=summarize(b,format)
      const delta = before.median && after.median != null ? (after.median/before.median-1)*100 : null
      const limit = Math.max(before.median*(1+percent/100),before.median+floorMs)
      const slow = after.warm.filter(s=>s.ms>limit).length>=2
      const extra = batch => batch.repeats.filter(s=>s.format===format).map(measure)
      before.extra=extra(a)
      after.extra=extra(b)
      const status = before.failed || before.extra.some(s=>s.failed) ? 'invalid' : after.failed || after.extra.some(s=>s.failed) ? 'failed' : slow ? 'review' : 'pass'
      return {format,before,after,delta,status}
    })
    pairs.push({editor,baseline:a.meta,candidate:b.meta,rows})
  }
  const rows=pairs.flatMap(p=>p.rows)
  const status = ['failed','invalid','review','pass'].find(code=>rows.some(r=>r.status===code))
  return {schema:1,percent,floorMs,pairs,status}
}
