import { createServer } from 'node:http'
import { once } from 'node:events'
import { documentBytes } from './docx.js'

// Loopback-only browser fixture. No real credentials, server or office engine.
export async function fixture(editor, fault) {
  let pending, file, name, changed = false
  const server = createServer(async (req,res) => {
    const path = req.url
    const reply = (value='', code=200, type='text/html') => {
      res.writeHead(code, {'Content-Type':type})
      res.end(value)
    }
    if (path.startsWith('/remote.php/dav/files/demo/')) {
      if (req.method === 'PUT') {
        if (req.headers['if-none-match'] !== '*' || file) return reply('',412)
        name = path.split('/').pop()
        const parts = []
        for await (const part of req) parts.push(part)
        file = Buffer.concat(parts)
        return reply('',201)
      }
      if (!file || !path.endsWith('/'+name)) return reply('',404)
      if (req.method === 'PROPFIND') return reply(`<d:multistatus xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns"><oc:fileid>${changed && fault==='replace'?43:42}</oc:fileid><d:getetag>"demo"</d:getetag></d:multistatus>`,207,'application/xml')
      if (req.method === 'GET') {
        const current = file
        if (pending) { file = pending; pending = undefined }
        return reply(current,200,'application/octet-stream')
      }
      if (req.method === 'DELETE' && req.headers['if-match'] === '"demo"') {
        file = undefined
        return reply('',204)
      }
      return reply('',405)
    }
    if (path === '/index.php/login') return reply('<form action="/home"><input id="user"><input id="password" type="password"><button type="submit">Login</button></form>')
    if (path.startsWith('/home')) return reply('Welcome')
    if (path.startsWith('/index.php/apps/files/')) return reply(`<div data-cy-files-list-row-name="${name}">
      <a class="files-list__row-name-link" href="/viewer">${name}</a></div>`)
    if (path === '/viewer') return reply('<iframe src="/editor" width="700" height="500"></iframe>')
    if (path === '/editor') return reply(`<main id="document-container"><div contenteditable id="${editor==='collabora'?'map':'editor_sdk'}">OfficeCanary<canvas width="40" height="20"></canvas></div></main><span id="StateWordCount">1 word</span>
            ${editor==='collabora' ? '<iframe class="iframe-welcome-modal" style="position:fixed;inset:0;width:100%;height:100%" src="/welcome"></iframe>' : ''}
      <script>document.onkeydown = e => {
        if (e.ctrlKey && e.key==='s') {
          e.preventDefault()
          fetch('/flush',{method:'POST',body:document.querySelector('div').textContent})
        }
      }</script>`)
    if (path === '/welcome') return reply('<button id="welcome-close" onclick="frameElement.remove()">Close</button>')
    if (path === '/flush') {
      let text = ''
      for await (const chunk of req) text += chunk
      if (fault === 'late') pending = await documentBytes(text)
      else if (fault !== 'lost') file = await documentBytes(text)
      changed = true
      return reply()
    }
    reply('',404)
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  return {
    url:'http://127.0.0.1:'+server.address().port,
    exists:()=>!!file,
    close:()=>{server.close();server.closeAllConnections()}
  }
}
