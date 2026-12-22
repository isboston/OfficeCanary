import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { chromium } from 'playwright'
import { formats } from './formats.js'
import { storage, login, openFile } from './nextcloud.js'
import { findEditor, writeMarker } from './editors.js'
import { CheckError } from './config.js'

export async function verify(read, marker, timeout, format = 'docx') {
  const end = Date.now() + timeout
  do {
    const bytes = await read(Math.max(1, Math.min(15000, end - Date.now())))
    let fields
    try { fields = await formats[format].read(bytes) }
    catch { throw new CheckError('Downloaded file is not a readable ' + format.toUpperCase()) }
    const text = fields.join('\n')
    if (text.includes(marker)) {
      if (format === 'xlsx' && (fields[0] !== 'OfficeCanary' || fields[1] !== marker))
        throw new CheckError('Expected original text in A1 and marker in B1')
      if (!text.includes('OfficeCanary') || text.split(marker).length !== 2)
        throw new CheckError('Unexpected content: missing original text or duplicate marker')
      return
    }
    await sleep(Math.min(1000, Math.max(0, end - Date.now())))
  } while (Date.now() < end)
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
  async function step(id, action) {
    const row = { id, ok: false }
    result.steps.push(row)
    const start = performance.now()
    try {
      const value = await action()
      row.ok = true
      return value
    } catch (error) {
      row.error = reason(error)
      throw error
    } finally { row.ms = Math.round(performance.now() - start) }
  }

  let browser
  try {
    browser = await step('browser', () => chromium.launch({channel: cfg.channel}))
    const context = await browser.newContext({acceptDownloads:false})
    context.setDefaultTimeout(30000)
    const page = await context.newPage()
    await step('login', () => login(page, cfg))
    await step('upload', async () => file.upload(await formats[cfg.format].create()))
    const session = await step('open', async () => {
      await openFile(page, cfg, name)
      return findEditor(context, cfg.editor)
    })
    if (onOpened) await onOpened(session)
    await step('edit_close', () => writeMarker(session, nonce, cfg.format))
    await step('verify', () => verify(ms => file.read(ms), nonce, cfg.saveMs, cfg.format))
    result.ok = true
  } catch (error) {
    if (!result.steps.some(s => !s.ok)) result.steps.push({id:'session',ok:false,ms:0,error:reason(error)})
  } finally {
    if (browser) await browser.close().catch(() => {})
    if (file.created) {
      try { await step('cleanup', () => file.cleanup()) }
      catch { result.ok = false; result.leftover = name }
    }
  }
  return result
}
