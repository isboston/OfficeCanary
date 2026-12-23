import { evidence } from './evidence.js'
import { readFileSync } from 'node:fs'
const css=readFileSync(new URL('./guard.css',import.meta.url),'utf8')
const names={onlyoffice:'ONLYOFFICE Docs',eurooffice:'Euro-Office',collabora:'Collabora CODE'}
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const t=(en,ru)=>`<span lang="en">${en}</span><span lang="ru">${ru}</span>`
const duration=ms=>ms==null?'—':(ms/1000).toFixed(2)
const diff=d=>d==null?'—':(d>0?'+':'')+d.toFixed(1)+'%'
const verdict={pass:t('Passed','Пройдено'),review:t('Review timing','Проверить время'),
  invalid:t('Invalid baseline','Сбой базы'),failed:t('Check failed','Сбой проверки')}
function details(side,label){
  return `<div><strong>${label}</strong><table><thead><tr><th>#</th><th>${t('Open','Открытие')}</th><th>${t('Edit','Правка')}</th><th>${t('Verify','Проверка')}</th><th>Σ</th></tr></thead><tbody>
    ${[side.first,...side.warm].map((v,i)=>`<tr><td>${i||t('First','Старт')}</td>${v.failed?`<td colspan="4">${esc(v.failed)} ✕</td>`:[v.open,v.edit,v.verify,v.ms].map(ms=>`<td>${duration(ms)}</td>`).join('')}</tr>${v.diagnostics?`<tr><td colspan="5"><details><summary>${t('Diagnostics','Диагностика')}</summary>${evidence(v.diagnostics,t)}</details></td></tr>`:''}`).join('')}
    </tbody></table>
    ${side.extra?.length ? `<details><summary>${t('Extra checks outside median','Вне медианы')} · ${side.extra.filter(s=>!s.failed).length}/${side.extra.length}</summary>
    ${side.extra.map((v,i)=>`<p>#${i+1} · ${v.failed?esc(v.failed)+' ✕':duration(v.ms)+' s ✓'}</p>${evidence(v.diagnostics,t)}`).join('')}</details>` : ''}
    </div>`
}
const base=t('Baseline','База'),next=t('Candidate','Обновление')
function card(pair){
  const max=Math.max(1,...pair.rows.flatMap(r=>[r.before.median,r.after.median]))
  const meta=pair.baseline
  return `<article id="${pair.editor}"><header><h2>${names[pair.editor]}</h2><code>${esc(meta.version)} → ${esc(pair.candidate.version)}</code></header>
    <div class="grid labels"><span>${t('Format','Формат')}</span><span>${base}</span><span>${next}</span><span>Δ</span><span>${t('Decision','Результат')}</span></div>
    ${pair.rows.map(({before,after,format,delta,status})=>`<details class="row" data-status="${status}">
    <summary class="grid"><strong class="file ${format}">${format.toUpperCase()}</strong>
    ${[before,after].map((s,i)=>`<div class="timing"><small>${i?next:base}</small>${duration(s.median)} s<i class="bar b${i}" style="width:${100*s.median/max}%"></i></div>`).join('')}
    <strong class="delta ${status}">${diff(delta)}</strong><b class="pill ${status}">${verdict[status]}</b><span class="arrow">⌄</span></summary>
    <section class="breakdown">${details(before,base)}${details(after,next)}</section></details>`).join('')}
    <details class="meta"><summary>${t('Builds and environment','Сборки и окружение')} · ${esc(meta.connector)}</summary>
    ${[meta,pair.candidate].map(m=>`<p>${esc(m.side)} · ${esc(m.image)}</p>`).join('')}
    <p>${esc(meta.cloudImage)} · Chromium ${esc(meta.browser)} · ${esc(meta.playwright)} · Node ${esc(meta.node)} · ${esc(meta.runner)}</p>
    <p>Git ${esc(meta.commit)} · Actions #${esc(meta.runId)}</p></details></article>`
}
export function render(report){
  const rows=report.pairs.flatMap(p=>p.rows)
  const passed=rows.filter(r=>r.status==='pass').length
  const checks=rows.flatMap(r=>[r.before,r.after]).flatMap(s=>[s.first,...s.warm])
  const extra=rows.flatMap(r=>[...r.before.extra,...r.after.extra])
  const ok=checks.filter(s=>!s.failed).length
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>OfficeCanary · Upgrade Guard</title><style>${css}</style></head><body><aside><nav><div class="brand"><svg viewBox="0 0 40 40" fill="#ffda58"><path d="M2 10l14 5C20 1 34 6 34 14l6 3-7 2C26 36 16 32 9 29l-7 2 7-10z"/><circle cx="28" cy="13" r="2" fill="#10293e"/></svg>OfficeCanary</div><button id="lang">Русский</button></nav>
<div class="hero"><h1>Upgrade Guard</h1><p>Nextcloud ${esc(report.pairs[0].baseline.nextcloud)} · ${t('Open → edit → verify saved file','Открыть → изменить → проверить сохранённый файл')} · ${t('Median of 3 repeats','Медиана 3 повторов')}</p></div></aside>
<main><section class="metrics"><div>${t('Verified saves','Записей проверено')}<strong>${ok} / ${checks.length}</strong></div><div>${t('Passed scenarios','Сценариев пройдено')}<strong>${passed} / ${rows.length}</strong></div><div>${t('Needs review','Требуют внимания')}<strong>${rows.length-passed}</strong></div></section>
${extra.length?`<p>${t('Additional diagnostic checks passed (excluded from medians)','Дополнительные проверки пройдены (вне медиан)')} · ${extra.filter(s=>!s.failed).length} / ${extra.length}</p>`:''}
<div class="toolbar"><span>${t('Select a format row for individual measurements.','Нажмите на строку формата для просмотра замеров.')}</span>
<div><button id="filter" aria-pressed="false">${t('Issues only','Только проблемы')}</button><button onclick="print()">PDF</button></div></div>
<p id="empty" hidden>${t('No issues flagged.','Замечаний нет.')}</p>
${report.pairs.map(card).join('')}
<footer><strong>${t('How to read the result','Методика проверки')}</strong>
<p>${t('Times in seconds include editing and storage waits. The first run per format is excluded. Each repeat uses a new browser and document on the same stack.','Время в секундах включает ввод и ожидание записи. Первый запуск формата исключён. Каждый повтор использует новый браузер и документ на том же стенде.')}</p>
<p>${t('Review when at least two repeats exceed the baseline median by both','Проверить время, если минимум два повтора превышают медиану базы одновременно на')} ${report.percent}% ${t('and','и')} ${report.floorMs} ms. ${t('Separate machines vary. Recheck slow cases before deciding. A failed baseline cannot establish a regression.','Машины различаются. Повторите медленные сценарии перед решением. Сбой базы не доказывает регрессию.')}</p></footer></main>
<script>
const lang=document.getElementById('lang'),filter=document.getElementById('filter')
lang.onclick=()=>{const ru=document.documentElement.lang==='en';document.documentElement.lang=ru?'ru':'en';lang.textContent=ru?'English':'Русский'}
if(navigator.language.startsWith('ru'))lang.click()
filter.onclick=()=>{const on=filter.getAttribute('aria-pressed')!=='true';filter.setAttribute('aria-pressed',String(on))
for(const a of document.querySelectorAll('article')){for(const row of a.querySelectorAll('.row'))row.hidden=on&&row.dataset.status==='pass';a.hidden=!a.querySelector('.row:not([hidden])')}
document.getElementById('empty').hidden=!!document.querySelector('article:not([hidden])')}
</script></body></html>`
}
