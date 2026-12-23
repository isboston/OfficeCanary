const labels = {
  verified:['Marker verified','Метка подтверждена'],
  marker_absent:['Marker absent','Метка не найдена'],
  deadline_during_get:['Deadline during GET','Общий срок истёк во время GET'],
  get_timeout:['GET timed out','Тайм-аут отдельного GET'],
  get_error:['GET failed','Ошибка GET'],
  unreadable:['Unreadable document','Не удалось прочесть документ'],
  content_mismatch:['Unexpected content','Неожиданное содержимое']
}
const count = n => Number.isSafeInteger(n) && n >= 0 ? n : '—'

export function evidence(d, t = en => en) {
  if (!d) return ''
  function read(r) {
    if (!r?.outcome) return ''
    const label = Object.hasOwn(labels,r.outcome) ? t(...labels[r.outcome]) : '—'
    return `<div><b>${label}</b> · GET ${count(r.downloads)}/${count(r.attempts)}
      · ${t('Different from upload','Отличаются от исходника')} ${count(r.changed)}
      ${r.cell ? `· B1 ${count(r.cell.length)} · ${t('Marker in another cell','Метка в другой ячейке')} ${r.cell.elsewhere?'✓':'—'}` : ''}
      ${r.fragment && r.outcome!=='verified' ? `· ${t('Prefix / suffix (≥4)','Начало / конец (≥4)')} ${count(r.fragment.prefix)}/${count(r.fragment.suffix)}` : ''}
      · ${t('Longest GET','Самый долгий GET')} ${count(r.maxReadMs)} ms</div>`
  }
  const input = d.input
  return `<div style="font-size:13px;text-align:left;line-height:1.6;overflow-wrap:anywhere">
    ${input?.settleMs ? `<div>${t('Before input','Пауза до ввода')} ${count(input.settleMs)} ms</div>` : ''}
    ${input?.events ? `<div>${t('Editor frame keys','Клавиши во фрейме редактора')} ${count(input.events.printable)}/${count(input.expected)} · Ctrl+S × ${count(input.events.save)}</div>` : ''}
    ${read(d.dav)}
    ${d.requests ? `<div>Nextcloud · DAV GET × ${count(d.requests.davGet)} · ${t('Connector POST','POST коннектора')} × ${count(d.requests.connectorPost)} · HTTP 4xx/5xx × ${count(d.requests.httpErrors)}</div>` : ''}
    ${d.followUp ? t('After deadline (+15 s)','После срока (+15 с)') + read(d.followUp) : ''}
    </div>`
}
