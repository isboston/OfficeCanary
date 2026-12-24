import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const editors = ['onlyoffice', 'collabora', 'eurooffice']
const statuses = ['affected', 'not_affected', 'unknown']
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))

export function validate(data) {
  if (!data || typeof data !== 'object' || typeof data.demo !== 'boolean' || !Array.isArray(data.products) || data.products.length !== 3) throw Error('Provide demo and exactly three products')
  const seen = new Set()
  for (const p of data.products) {
    if (!editors.includes(p.id) || seen.has(p.id)) throw Error('Each editor must appear exactly once')
    seen.add(p.id)
    if (typeof p.version !== 'string' || !p.version.trim() || !Array.isArray(p.findings)) throw Error('Each product needs a version and findings array')
    const ids = new Set()
    for (const f of p.findings) {
      if (!f || typeof f.id !== 'string' || !/^CVE-\d{4}-\d{4,}$/.test(f.id) || ids.has(f.id)) throw Error('Invalid or duplicate CVE ID in ' + p.id)
      ids.add(f.id)
      if (!statuses.includes(f.status) || typeof f.note !== 'string' || !f.note.trim() || !Array.isArray(f.sources) || !f.sources.length) throw Error('Each finding needs a status, explanation and sources')
      for (const s of f.sources) {
        let url
        try { url = new URL(s) } catch { throw Error('Invalid source URL') }
        if (url.protocol !== 'https:' || url.username || url.password) throw Error('Sources must be HTTPS URLs without credentials')
      }
    }
  }
  return data
}

export function render(data) {
  validate(data)
  const cards = data.products.map(p => {
    const counts = Object.fromEntries(statuses.map(s => [s, p.findings.filter(f => f.status === s).length]))
    const rows = p.findings.map(f => `<tr><td>${escape(f.id)}</td><td>${escape(f.status)}</td><td>${escape(f.note)}</td><td>${f.sources.map(s => `<a href="${escape(s)}" rel="noreferrer">Source</a>`).join(' · ')}</td></tr>`).join('')
    return `<section><h2>${escape(p.id)} <small>${escape(p.version)}</small></h2><p>Возможное совпадение: ${counts.affected} · Не применимо: ${counts.not_affected} · Неизвестно: ${counts.unknown}</p>${rows ? `<table><thead><tr><th>CVE</th><th>Статус</th><th>Обоснование</th><th>Источники</th></tr></thead><tbody>${rows}</tbody></table>` : '<p>Записей нет. Это не означает отсутствие уязвимостей.</p>'}</section>`
  }).join('')
  return `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>OfficeCanary · CVE</title><style>body{font:16px system-ui;max-width:1100px;margin:2rem auto;padding:0 1rem;color:#172033}section{border:1px solid #ccd4df;border-radius:8px;margin:1rem 0;padding:1rem;overflow:auto}table{border-collapse:collapse;width:100%}th,td{text-align:left;vertical-align:top;border-bottom:1px solid #ddd;padding:.6rem}small{font-weight:normal}a{color:#174da0}.notice{background:#fff3cd;padding:1rem}</style><h1>Сравнение CVE</h1><p class="notice">${data.demo ? 'ДЕМО: все записи вымышлены и не являются результатом исследования. ' : ''}${data.generatedAt ? `Автоматический поиск NVD по ключевым словам, ${escape(data.generatedAt)}. Результаты требуют ручной проверки. Поиск может пропустить записи. Используется API NVD; NVD не проверяет и не поддерживает этот продукт. ` : 'Данные введены вручную, полнота не проверялась. Версии указаны оператором. '}Число записей не является рейтингом безопасности; отсутствие записей не означает отсутствие уязвимостей.</p>${cards}<p>Статусы: affected — найдено совпадение CPE и версии в NVD либо запись добавлена оператором; not_affected — оператор установил неприменимость; unknown — данных недостаточно. Автоматическое совпадение не учитывает патчи поставщика и конфигурацию. Проверяйте источники вручную.</p></html>`
}

export async function main(args) {
  if (args.length !== 2) throw Error('Usage: node src/cve.js INPUT.json OUTPUT.html')
  if (resolve(args[0]) === resolve(args[1])) throw Error('Input and output paths must differ')
  const data = JSON.parse(await readFile(args[0], 'utf8'))
  const html = render(data)
  await mkdir(dirname(resolve(args[1])), { recursive: true })
  await writeFile(args[1], html, 'utf8')
  console.log(`CVE report: ${args[1]}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 2 })
