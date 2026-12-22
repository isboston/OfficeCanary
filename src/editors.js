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

export async function writeMarker(session, marker) {
  const {page, focus} = session
  await page.bringToFront()
  if (session.editor === 'collabora') {
    // Writer routes mouse events through an overlay above the drawing canvas.
    // The status bar is populated only after the document has been laid out.
    await session.frame.locator('#StateWordCount').filter({hasText: /[1-9]/}).first()
      .waitFor({state:'attached', timeout:45000})
    // The target of a real click may be a sibling event layer over the canvas.
    // Use the viewport coordinates, letting Chromium deliver pointer events.
    const box = await focus.boundingBox()
    if (!box) throw new CheckError('Writer document area is not visible')
    const x = box.x + box.width / 2, y = box.y + box.height / 2
    await page.mouse.click(x, y)
    if (process.env.GITHUB_ACTIONS && process.env.OC_TARGET === 'acceptance') {
      for (const frame of page.frames()) {
        const state = await frame.evaluate(() => {
          const atCenter = document.elementFromPoint(innerWidth/2, innerHeight/2)
          const tag = el => el && [el.tagName, el.id, el.className?.toString().slice(0,80)]
          return { top:tag(atCenter), active:tag(document.activeElement),
            dialogs:[...document.querySelectorAll('[role=dialog], dialog[open]')].filter(e=>e.offsetWidth).map(tag) }
        }).catch(()=>null)
        if (state) console.log('Acceptance UI', JSON.stringify(state))
      }
    }
  } else {
    await focus.click()
  }
  await page.keyboard.press('Control+End')
  await page.keyboard.type(' ' + marker, {delay: 25})
  await page.keyboard.press('Control+s')
  // Let the editor flush buffered keystrokes. The DAV read is the actual assertion.
  await sleep(2000)
  await page.close()
}
