import { setTimeout as sleep } from 'node:timers/promises'
import { CheckError } from './config.js'

// A Nextcloud connector may launch a popup, a same-tab viewer or nested frames.
const sdk = { surface: '#editor_sdk canvas', focus: '#editor_sdk' }
export const profiles = {
  onlyoffice: sdk,
  eurooffice: sdk,
  collabora: { surface: '#document-container canvas', focus: '#document-container' }
}

export async function findEditor(context, editor) {
  const profile = profiles[editor]
  const end = Date.now() + 60000
  do {
    for (const page of context.pages()) {
      for (const frame of page.frames()) {
        if (!await frame.locator(profile.surface + ':visible').first().isVisible().catch(() => false)) continue
        const focus = frame.locator(profile.focus + ':visible').first()
        if (!await focus.isVisible().catch(() => false)) continue
        if (await frame.locator('#loading-mask:visible, #loading-mask-v2:visible').count()) continue
        return { page, frame, focus, editor }
      }
    }
    await sleep(250)
  } while (Date.now() < end)
  throw new CheckError('Editor surface unavailable. Check viewer association, frames and editor profile')
}

export async function writeMarker(session, marker, format = 'docx', evidence = {}) {
  const {page, focus} = session
  await page.bringToFront()
  if (session.editor === 'collabora') {
    // Writer routes mouse events through an overlay above the drawing canvas.
    // The status bar is populated only after the document has been laid out.
    if (format === 'docx') await session.frame.locator('#StateWordCount').filter({hasText: /[1-9]/}).first()
      .waitFor({state:'attached', timeout:45000})
    // CODE can present onboarding in a child frame after Writer has rendered.
    const welcome = session.frame.locator('iframe.iframe-welcome-modal').first()
    if (await welcome.waitFor({state:'visible',timeout:2500}).then(()=>true,()=>false)) {
      const close = welcome.contentFrame().locator('#welcome-close')
      await close.evaluate(button => button.click(), undefined, {timeout:10000})
        .catch(async () => {
          // The handler may synchronously detach its own frame before evaluate returns.
          if (await welcome.isVisible()) throw new CheckError('Writer onboarding close button unavailable')
        })
      await welcome.waitFor({state:'hidden',timeout:10000})
        .catch(() => { throw new CheckError('Writer onboarding stayed open') })
    }
    const box = await focus.boundingBox()
    if (!box) throw new CheckError('Writer viewport unavailable')
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await page.keyboard.press('Escape')
  } else {
    await focus.click()
  }
  // Observe only trusted event counts in the editor frame. Never collect text.
  await session.frame.evaluate(() => {
    const counts = {printable:0, save:0}
    const count = e => {
      if (!e.isTrusted) return
      if (e.ctrlKey && e.code === 'KeyS') counts.save++
      if (!e.ctrlKey && e.key.length === 1) counts.printable++
    }
    window.addEventListener('keydown', count, true)
    window.__officeCanaryFinish = () => {
      window.removeEventListener('keydown', count, true)
      delete window.__officeCanaryFinish
      return counts
    }
  }).catch(() => {})
  evidence.expected = marker.length + Number(format === 'docx')
  const key = k => page.keyboard.press(k)
  if (format === 'xlsx') {
    await key('Control+Home')
    await key('ArrowRight')
    await page.keyboard.type(marker, {delay:25})
    await key('Enter')
  } else if (format === 'pptx') {
    await key('Escape')
    await key('Escape')
    await key('Tab')
    await page.keyboard.type(marker, {delay:25})
    await key('Escape')
  } else {
    await key('Control+End')
    await page.keyboard.type(' ' + marker, {delay:25})
  }
  await page.keyboard.press('Control+s')
  // Let the editor flush buffered keystrokes. The DAV read is the actual assertion.
  await sleep(2000)
  evidence.events = await session.frame.evaluate(() => window.__officeCanaryFinish()).catch(() => null)
  await page.close()
}
