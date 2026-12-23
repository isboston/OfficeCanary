import { evidence } from './evidence.js'
import { mkdir, writeFile, rename } from 'node:fs/promises'
import { CheckError } from './config.js'

export function compare(before, after) {
  for (const run of [before, after]) {
    if (run?.schema !== 1 || !['live','demo'].includes(run.mode) || typeof run.ok !== 'boolean'
        || !Array.isArray(run.steps) || !run.steps.length || !run.target || !run.editor || !run.scenario)
      throw new CheckError('Expected two OfficeCanary v1 reports')
  }
  for (const key of ['schema','scenario','mode','target','editor']) {
    if (before[key] !== after[key]) throw new CheckError('Incompatible reports: ' + key)
  }
  return {
    status: !before.ok ? 'invalid baseline' : !after.ok ? 'regression' : 'both passed',
    from: before.release, to: after.release,
    steps: after.steps.map(row => {
      const base = before.steps.find(s => s.id === row.id)
      return { id:row.id, ok:row.ok, deltaMs: base?.ok && row.ok ? row.ms - base.ms : null }
    })
  }
}

const esc = x => String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
export function html(report) {
  const {mode, editor, release, target, at, steps, ok} = report
  const peak = Math.max(1,...steps.map(s=>s.ms))
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>OfficeCanary · ${esc(target)}</title>
<style>body{font:16px/1.6 system-ui;background:#f4f7f9;color:#162c40;max-width:780px;margin:5vh auto;padding:20px}
header,article{display:flex;align-items:center;justify-content:space-between;gap:12px}
main{background:white;border:1px solid #dce5eb;border-radius:18px;padding:5%}
article{border-top:1px solid #e6ecf1;padding:13px 0;font-variant-numeric:tabular-nums}
strong{font-size:20px}small{color:#496076}h1{line-height:1.15}b{color:#00725b}em{color:#a33020;font-style:normal}
i{height:6px;background:#329b8e;border-radius:4px;display:block}section{flex:1}span{min-width:98px}p{overflow-wrap:anywhere}</style>
<header><strong>OfficeCanary</strong><small>${esc(at)}</small></header>
<p>${mode === 'demo' ? '<em>SIMULATED · No real office server tested</em>' : 'LIVE · Nextcloud'}</p>
<main><small>${[target,editor,release].map(esc).join(' / ')}</small>
<h1>${ok ? '<b>' + esc((report.format || 'docx').toUpperCase()) + ' save verified</b>' : '<em>Check failed</em>'}</h1>
${steps.map(s=>`<article><span>${esc(s.id)}</span><section><i style="width:${100*s.ms/peak}%"></i></section>
${s.ms} ms ${s.ok ? '<b>PASS</b>' : '<em>FAIL</em>'}</article>${s.error ? '<p>'+esc(s.error)+'</p>' : ''}`).join('')}
${evidence(report.diagnostics)}
${report.leftover ? '<p>Inspect manually: '+esc(report.leftover)+'</p>' : ''}</main>
<p><small>Scenario · ${esc(report.scenario)} · Timings include browser and storage waits.</small></p></html>`
}

export async function save(report, root = 'reports') {
  const dir = root + '/' + report.target + '/' + report.editor + '/' + report.mode
  await mkdir(dir, { recursive:true })
  const format = report.format || 'docx'
  const base = dir + '/' + format + '-' + report.at.replaceAll(':','-')
  const json = JSON.stringify(report, null, 2)
  await writeFile(base + '.json', json)
  await writeFile(base + '.html', html(report))
  if (report.mode === 'live') {
    const labels = `target="${report.target}",editor="${report.editor}",format="${format}"`
    const metrics = [
      `officecanary_success{${labels}} ${Number(report.ok)}`,
      `officecanary_last_run_timestamp_seconds{${labels}} ${Math.floor(Date.parse(report.at)/1000)}`,
      ...report.steps.map(s=>`officecanary_step_duration_seconds{${labels},step="${s.id}"} ${s.ms/1000}`)
    ]
    await writeFile(base+'.tmp', metrics.join('\n')+'\n')
    await rename(base+'.tmp', dir+(format === 'docx' ? '/officecanary.prom' : '/officecanary-'+format+'.prom'))
  }
  return base
}

