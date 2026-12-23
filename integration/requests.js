import { spawnSync } from 'node:child_process'

// Only in disposable CI stacks. Never return an access log, path or query.
export function summarizeRequests(log, editor) {
  const counts = {davGet:0, connectorPost:0, httpErrors:0}
  for (const line of log.split('\n')) {
    const match = line.match(/"(GET|POST|PUT) ([^ ?]+)(?:\?[^ "]+)? HTTP\/[\d.]+" (\d{3}) /)
    if (!match) continue
    const [,method,path,status] = match
    if (method === 'GET' && path.includes('/remote.php/dav/files/canary/officecanary-')) {
      counts.davGet++
    } else if (method === 'POST' && (editor === 'collabora'
      ? /\/richdocuments\/wopi\/files\/[^/]+\/contents\/?$/.test(path)
      : path.includes('/apps/'+editor+'/track'))) {
      counts.connectorPost++
    } else continue
    if (Number(status) >= 400) counts.httpErrors++
  }
  return counts
}

export function requestsSince(at, editor) {
  const proc = spawnSync('docker',['logs','--since',at,'cloud'],{
    encoding:'utf8',timeout:5000,maxBuffer:4*1024*1024
  })
  if (proc.status !== 0) return null
  return summarizeRequests(proc.stdout,editor)
}
