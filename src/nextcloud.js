import { CheckError } from './config.js'
import { formats } from './formats.js'

// The scenario owns one unpredictable filename. Never delete by wildcard.
export function storage(cfg, name) {
  const endpoint = cfg.url + '/remote.php/dav/files/' + encodeURIComponent(cfg.user) + '/' + name
  const auth = 'Basic ' + Buffer.from(cfg.user + ':' + cfg.davPassword).toString('base64')
  let created = false, id
  async function request(method, headers = {}, body, timeout = 15000) {
    const response = await fetch(endpoint, { method, redirect: 'manual', body,
      headers: { Authorization: auth, ...headers }, signal: AbortSignal.timeout(timeout) })
    if (!response.ok) throw new CheckError('WebDAV ' + method + ' HTTP ' + response.status)
    return response
  }
  async function inspect() {
    const response = await request('PROPFIND', { Depth: '0', 'Content-Type': 'application/xml' },
      '<d:propfind xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns"><d:prop><oc:fileid/><d:getetag/></d:prop></d:propfind>')
    const xml = await response.text()
    const fileId = xml.match(/<[^<> ]*:fileid>(\d+)</)?.[1]
    const tag = xml.match(/<[^<> ]*:getetag>([^<]+)</)?.[1]?.replaceAll('&quot;', '"')
    if (!fileId || !tag || !/^"[^"]+"$/.test(tag)) throw new CheckError('Missing DAV file ID or strong ETag')
    return {fileId, tag}
  }
  return {
    get created() { return created },
    async upload(bytes) {
      const response = await request('PUT', { 'If-None-Match': '*', 'Content-Type': formats[cfg.format].mime }, bytes)
      if (response.status !== 201) throw new CheckError('Expected a new DAV resource (201)')
      created = true
      id = (await inspect()).fileId
    },
    async read(timeout) {
      const res = await request('GET', {'Cache-Control':'no-cache'}, undefined, timeout)
      return Buffer.from(await res.arrayBuffer())
    },
    async cleanup() {
      const current = await inspect()
      if (!id || id !== current.fileId) throw new CheckError('File identity uncertain, manual cleanup required')
      await request('DELETE', {'If-Match':current.tag})
    }
  }
}

export async function login(page, cfg) {
  await page.goto(cfg.url + '/index.php/login', { waitUntil:'domcontentloaded' })
  await page.locator('#user').fill(cfg.user)
  await page.locator('#password').fill(cfg.password)
  await page.locator('button[type=submit]').first().click()
  await page.waitForURL(url => !url.pathname.includes('/login'), {waitUntil:'domcontentloaded'})
}

export async function openFile(page, cfg, name) {
  await page.goto(cfg.url + '/index.php/apps/files/files?dir=/', {waitUntil:'domcontentloaded'})
  const row = page.locator(`[data-cy-files-list-row-name="${name}"], tr[data-file="${name}"]`).first()
  await row.locator('.files-list__row-name-link, .files-list__row-name, a.name').first().click()
}
