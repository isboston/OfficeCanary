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

function nextCheck(d,t) {
  const r=d.dav
  if (!r?.outcome || r.outcome==='verified') return ''
  if (d.followUp?.outcome==='verified')
    return t('Late write observed. Compare callback and storage timestamps.',
      'Запись подтверждена с опозданием. Сверьте время обратного запроса и записи в хранилище.')
  if (r.cell?.elsewhere)
    return t('Marker outside B1. Check active cell and keyboard focus.',
      'Метка вне B1. Проверьте активную ячейку и фокус ввода.')
  if (r.outcome==='content_mismatch' || r.outcome==='unreadable')
    return t('Check file format and original content.','Проверьте формат и исходное содержимое.')
  if (r.fragment?.prefix || r.fragment?.suffix)
    return t('Partial marker. Check input readiness and flush before close.',
      'Часть метки найдена. Проверьте готовность к вводу и отправку изменений перед закрытием.')
  if (!r.downloads || r.outcome==='get_error' || r.outcome==='get_timeout')
    return t('Inspect DAV availability and HTTP status.','Проверьте доступность DAV и статус HTTP.')
  if (r.changed || d.followUp?.changed)
    return t('File changed. Check the edit location and saved text.',
      'Файл изменился. Проверьте место ввода и сохранённый текст.')
  return t('Only original bytes observed. Check edit acceptance and the save callback.',
    'Получен только исходный файл. Проверьте, принял ли редактор правку и вызвал ли сохранение.')
}

export function evidence(d, t = en => en) {
  if (!d) return ''
  function read(r) {
    if (!r?.outcome) return ''
    const label = r.outcome==='marker_absent' && r.cell?.elsewhere
      ? t('Marker outside B1','Метка вне B1')
      : Object.hasOwn(labels,r.outcome) ? t(...labels[r.outcome]) : '—'
    return `<div><b>${label}</b> · GET ${count(r.downloads)}/${count(r.attempts)}
      · ${t('Different from upload','Отличаются от исходника')} ${count(r.changed)}
      ${r.cell ? `· B1 ${count(r.cell.length)} · ${t('Marker in another cell','Метка в другой ячейке')} ${r.cell.elsewhere?'✓':'—'}` : ''}
      ${r.fragment && r.outcome!=='verified' ? `· ${t('Prefix / suffix (≥4)','Начало / конец (≥4)')} ${count(r.fragment.prefix)}/${count(r.fragment.suffix)}` : ''}
      ${r.lastBudgetMs ? `· ${t('Last GET budget','Лимит последнего GET')} ${count(r.lastBudgetMs)} ms` : ''}
      · ${t('Longest GET','Самый долгий GET')} ${count(r.maxReadMs)} ms</div>`
  }
  const input = d.input
  return `<div style="font-size:13px;text-align:left;line-height:1.6;overflow-wrap:anywhere">
    ${input?.settleMs ? `<div>${t('Before input','Пауза до ввода')} ${count(input.settleMs)} ms</div>` : ''}
    ${input?.events ? `<div>${t('Editor frame keys','Клавиши во фрейме редактора')} ${count(input.events.printable)}/${count(input.expected)} · Ctrl+S × ${count(input.events.save)}</div>` : ''}
    ${read(d.dav)}
    ${d.requests ? `<div>Nextcloud · DAV GET × ${count(d.requests.davGet)} · ${t('Connector POST','POST коннектора')} × ${count(d.requests.connectorPost)} · HTTP 4xx/5xx × ${count(d.requests.httpErrors)}</div>` : ''}
    ${d.followUp ? t('After deadline (+15 s)','После срока (+15 с)') + read(d.followUp) : ''}
    <strong style="display:block;font-size:13px">${nextCheck(d,t)}</strong>
    </div>`
}
