import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { chromium } from 'playwright'
import { formats } from './formats.js'
import { storage, login, openFile } from './nextcloud.js'
import { findEditor, writeMarker } from './editors.js'
import { CheckError } from './config.js'

// Count only numeric evidence. Do not expose text or the random marker.
export function fragments(text, marker) {
  let prefix=0, suffix=0
  for (let n=marker.length;n>=4;n--) {
    if (!prefix && text.includes(marker.slice(0,n))) prefix=n
    if (!suffix && text.includes(marker.slice(-n))) suffix=n
    if (prefix && suffix) break
  }
  return {prefix,suffix}
}

export async function verify(read, marker, timeout, format = 'docx', trace = {}, original) {
  const start = performance.now()
  const end = start + timeout
  Object.assign(trace,{attempts:0, downloads:0, changed:0, maxReadMs:0})
  do {
    const now = performance.now()
    const budget = Math.max(1,Math.min(15000,Math.ceil(end-now)))
    trace.attempts++
    let bytes
    try { bytes = await read(budget) }
    catch (error) {
      trace.outcome = error.name === 'TimeoutError'
        ? (budget < 15000 ? 'deadline_during_get' : 'get_timeout') : 'get_error'
      trace.lastBudgetMs = budget
      throw error
    } finally {
      trace.maxReadMs = Math.max(trace.maxReadMs,Math.round(performance.now()-now))
    }
    trace.downloads++
    if (original && !original.equals(bytes)) trace.changed++
    trace.outcome = 'unreadable'
    let fields
    try { fields = await formats[format].read(bytes, values => {
      const b1 = values.get('B1') || ''
      trace.cell = {length:b1.length, original:values.get('A1')==='OfficeCanary',
        elsewhere:[...values].some(([address,v])=>address!=='B1' && v?.includes(marker))}
    }) }
    catch { throw new CheckError('Downloaded file is not a readable ' + format.toUpperCase()) }
    const text = fields.join('\n')
    trace.fragment = fragments(format==='xlsx' ? fields[1] || '' : text, marker)
    trace.outcome = 'marker_absent'
    if (text.includes(marker)) {
      trace.outcome = 'content_mismatch'
      if (format === 'xlsx' && (fields[0] !== 'OfficeCanary' || fields[1] !== marker))
        throw new CheckError('Expected original text in A1 and marker in B1')
      if (!text.includes('OfficeCanary') || text.split(marker).length !== 2)
        throw new CheckError('Unexpected content: missing original text or duplicate marker')
      trace.outcome = 'verified'
      return
    }
    await sleep(Math.min(1000, Math.max(0, Math.ceil(end - performance.now()))))
  } while (performance.now() < end)
  if (trace.cell?.elsewhere) throw new CheckError('Marker found outside B1. Check active cell and keyboard focus')
  throw new CheckError('Marker absent in downloaded file before deadline. Check editor input, save callback and storage')
}

function reason(error) {
  if (error instanceof CheckError) return error.message
  if (error.name === 'TimeoutError') return 'Timeout waiting for service or UI'
  return 'Operation failed. Check connectivity, browser installation and UI compatibility'
}

export async function run(cfg, mode = 'live', onOpened) {
  const nonce = randomUUID().replaceAll('-', '')
  const name = 'officecanary-' + nonce + '.' + cfg.format
  const file = storage(cfg, name)
  const result = { schema: 1, format:cfg.format, scenario: 'nextcloud-' + cfg.format + '-save-v1', mode, target: cfg.target,
    release: cfg.release, editor: cfg.editor, at: new Date().toISOString(), steps: [], ok: false }
  const profile = process.env.OC_PROFILE_DIR && cfg.target==='acceptance' && cfg.editor==='onlyoffice'
    ? (await import('../integration/resources.js')).profile : null
  async function step(id, action) {
    const measure=profile && ['open','edit_close','verify'].includes(id) ? profile(cfg.format,id) : null
    const row = { id, ok: false }
    result.steps.push(row)
    const start = performance.now()
    try {
      const value = await action()
      row.ok = true
      return value
    } catch (error) {
      row.error = id === 'verify' && error.name === 'TimeoutError'
        ? (result.diagnostics.dav.outcome === 'deadline_during_get'
            ? 'Verification deadline reached during WebDAV GET' : 'WebDAV GET timed out')
        : reason(error)
      throw error
    } finally { row.ms = Math.round(performance.now() - start)
      if(measure && row.ok) measure(row.ms)
    }
  }

  let browser, original, counts
  try {
    browser = await step('browser', () => chromium.launch({channel: cfg.channel}))
    const context = await browser.newContext({acceptDownloads:false})
    context.setDefaultTimeout(30000)
    if (process.env.OC_HTTP_SUMMARY==='1' && cfg.editor==='onlyoffice' && cfg.target==='acceptance') {
      counts={open:{responses:0,br:0},edit_close:{responses:0,br:0},verify:{responses:0,br:0}}
      context.on('response', response=>{
        const bucket=counts[result.steps.at(-1)?.id]
        if (!bucket || !response.url().startsWith('http://127.0.0.1:8081/')) return
        bucket.responses++
        const encoding=response.headers()['content-encoding']||''
        if (encoding.toLowerCase().split(',').some(x=>x.trim()==='br')) bucket.br++
      })
    }
    const page = await context.newPage()
    await step('login', () => login(page, cfg))
    await step('upload', async () => file.upload(original = await formats[cfg.format].create()))
    const session = await step('open', async () => {
      await openFile(page, cfg, name)
      return findEditor(context, cfg.editor)
    })
    if (onOpened) await onOpened(session)
    const diagnostics = result.diagnostics = {input:{}, dav:{}}
    if (cfg.settleMs) {
      diagnostics.input.settleMs = cfg.settleMs
      await sleep(cfg.settleMs)
    }
    await step('edit_close', () => writeMarker(session, nonce, cfg.format, diagnostics.input))
    await step('verify', () => verify(ms => file.read(ms), nonce, cfg.saveMs, cfg.format, diagnostics.dav, original))
    result.ok = true
  } catch (error) {
    if (!result.steps.some(s => !s.ok)) result.steps.push({id:'session',ok:false,ms:0,error:reason(error)})
  } finally {
    // Separate observation after a failed deadline. Never turn a failure into a pass.
    const diag = result.diagnostics
    if (cfg.observeLate && ['deadline_during_get','marker_absent','get_timeout'].includes(diag?.dav.outcome)) {
      diag.followUp = {}
      await verify(ms => file.read(ms), nonce, 15000, cfg.format, diag.followUp, original).catch(() => {})
    }
    if (browser) await browser.close().catch(() => {})
    if (file.created) {
      try { await step('cleanup', () => file.cleanup()) }
      catch { result.ok = false; result.leftover = name }
    }
  }
  if (counts) console.log('Browser response counts',cfg.format,JSON.stringify(counts))
  return result
}
