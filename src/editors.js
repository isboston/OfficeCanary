import { setTimeout as sleep } from 'node:timers/promises'
import { CheckError } from './config.js'

// A Nextcloud connector may launch a popup, a same-tab viewer or nested frames.
const sdk = { surface: '#editor_sdk canvas', focus: '#editor_sdk' }
export const profiles = {
  onlyoffice: sdk,
  eurooffice: sdk,
  collabora: { surface: '#document-container canvas', focus: '#document-container canvas' }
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
        return { page, frame, focus }
      }
    }
    await sleep(250)
  } while (Date.now() < end)
  throw new CheckError('Editor surface unavailable. Check viewer association, frames and editor profile')
}

export async function writeMarker(session, marker) {
  const {page, focus} = session
  await page.bringToFront()
  await focus.click()
  await page.keyboard.press('Control+End')
  await page.keyboard.type(' ' + marker, {delay: 25})
  await page.keyboard.press('Control+s')
  // Let the editor flush buffered keystrokes. The DAV read is the actual assertion.
  await sleep(2000)
  await page.close()
}

