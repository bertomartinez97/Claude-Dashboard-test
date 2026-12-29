{
  const { rows, worksites, weekStart, WEEKS } = DATA;
  const { metrics, groupBy, siteAlerts, billGap, peopleToFill, lastWeek, LIMIT, VOLUME_WEEKS } = METRICS;
  const $ = (s) => document.querySelector(s);
  const DIMS = { region: 'Región', manager: 'Manager', client: 'Cliente', sector: 'Sector' };
  const PAGES = [
    ['resumen', 'Resumen', '<path d="M3 11l9-7 9 7v9H3z"/><path d="M9 20v-6h6v6"/>'],
    ['regiones', 'Regiones', '<path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>'],
    ['worksites', 'Worksites', '<path d="M3 21V10l6 4v-4l6 4V4h6v17z"/>'],
    ['managers', 'Managers', '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>'],
    ['clientes', 'Clientes', '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4h6v3M3 13h18"/>'],
    ['onboarding', 'Onboarding', '<path d="M3 4h18l-7 9v7l-4-2v-5z"/>'],
  ];
  const fresh = () => ({ period: 13, region: '', manager: '', client: '', sector: '', q: '', onb: 'region', open: false, sort: {} });
  const st = fresh();

  // ---------- formato ----------
  const nf = (d) => new Intl.NumberFormat('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always' });
  const n0 = nf(0), n1 = nf(1), n2 = nf(2);
  const F = {
    int: (v) => (v == null ? '–' : n0.format(v)),
    pct: (v) => (v == null ? '–' : n1.format(v * 100) + '\u00a0%'),
    usd: (v) => (v == null ? '–' : Math.abs(v) >= 999500 ? n1.format(v / 1e6) + '\u00a0M$' : Math.abs(v) >= 1000 ? n0.format(v / 1e3) + '\u00a0k$' : n0.format(v) + '\u00a0$'),
    rate: (v) => (v == null ? '–' : n2.format(v) + '\u00a0$'),
    week: (v) => (v >= 1000 ? n1.format(v / 1e3) + '\u00a0k$/sem.' : n0.format(v) + '\u00a0$/sem.'),
    text: (v) => v,
  };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const day = (d, y) => d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', ...(y && { year: 'numeric' }) });
  const signed = (v, f) => (v > 0 ? '+' : v < 0 ? '−' : '') + f(Math.abs(v));

  // ---------- selección ----------
  const inScope = (w, skip) => Object.keys(DIMS).every((d) => d === skip || !st[d] || w[d] === st[d]);
  const slice = (back = 0, only) => rows.filter((r) => r.week >= WEEKS - st.period * (back + 1) && r.week < WEEKS - st.period * back
    && (only == null ? inScope(worksites[r.ws]) : r.ws === only));
  const by = (rs, dim) => groupBy(rs, (r) => worksites[r.ws][dim]);
  // Alertas: siempre por worksite y sobre todas sus semanas. Los filtros solo quitan worksites, no cambian la alerta.
  const siteRows = worksites.map((w) => rows.filter((r) => r.ws === w.id));
  const memo = new Map();
  const alertOf = (id) => { const k = `${id}-${st.period}`; if (!memo.has(k)) memo.set(k, siteAlerts(siteRows[id], WEEKS, st.period)); return memo.get(k); };
  const alertSites = () => worksites.filter((w) => inScope(w) && alertOf(w.id).hits.length);
  const bySite = (rs) => groupBy(rs, (r) => r.ws).map((g) => ({ ...worksites[g.name], ...g, name: worksites[g.name].name, id: g.name, alert: alertOf(g.name) }));
  const byWeek = (rs) => groupBy(rs, (r) => r.week).sort((a, b) => a.name - b.name).map((g) => ({ ...g, week: g.name, name: day(weekStart(g.name)) }));
  const range = () => { const e = weekStart(WEEKS); e.setDate(e.getDate() - 1); return `${day(weekStart(WEEKS - st.period), 1)} a ${day(e, 1)}`; };
  const siteCount = () => worksites.filter((w) => inScope(w)).length;
  const sub = () => `<p class="sub">${range()} · ${siteCount()} ${siteCount() === 1 ? 'worksite' : 'worksites'}</p>`;

  // ---------- filtros ----------
  function drawFilters(onlyPeriod) {
    const active = Object.keys(DIMS).filter((d) => st[d]).length;
    const sel = Object.entries(DIMS).map(([d, label]) => {
      const opts = [...new Set(worksites.filter((w) => inScope(w, d)).map((w) => w[d]))].sort((a, b) => a.localeCompare(b, 'es'));
      return `<label>${label}<select id="f-${d}" data-dim="${d}" class="${st[d] ? 'on' : ''}"><option value="">Todos</option>${opts.map((o) => `<option${o === st[d] ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
    }).join('');
    $('#filters').innerHTML = `<div class="group">Periodo (semanas)<div class="seg">${[4, 13, 26, 52].map((p) => `<button id="p-${p}" data-period="${p}" aria-pressed="${p === st.period}">${p}</button>`).join('')}</div></div>${onlyPeriod ? '' : `<button class="btn toggle" id="toggle" aria-expanded="${st.open}">Filtros${active ? ` (${active})` : ''}</button>${sel}
      <button class="btn" id="clear"${active ? '' : ' disabled'}>Limpiar</button>`}`;
    $('#filters').classList.toggle('open', st.open);
  }

  // ---------- tablas ----------
  let table = null; // la tabla visible: es la que se exporta
  const col = (key, label, fmt = 'int', extra) => ({ key, label, fmt, ...extra });
  const C = {
    sites: col('sites', 'Worksites'), assigned: col('assigned', 'Asignados'), demand: col('demand', 'Solicitados'), hires: col('hires', 'Altas'), exits: col('exits', 'Bajas'),
    hours: col('hours', 'Horas'), revenue: col('revenue', 'Revenue', 'usd'), cost: col('cost', 'Coste laboral', 'usd'), margin: col('margin', 'Margen', 'pct'),
    fill: col('fill', 'Fill rate', 'pct'), attrition: col('attrition', 'Attrition', 'pct'), conversion: col('conversion', 'Conversión', 'pct'),
    applied: col('applied', 'Aplican'), passed: col('passed', 'Pasan background'), started: col('started', 'Empiezan'), passRate: col('passRate', 'Aplica a background', 'pct'), startRate: col('startRate', 'Background a empieza', 'pct'),
  };
  const siteCol = col('name', 'Worksite', 'text', { html: (r) => `<a href="#worksite-${r.id}">${esc(r.name)}</a>` });
  const hitText = (h) => `${h.label} (${h.key === 'volume' ? signed(h.value, F.pct) : F.pct(h.value)})`;
  const tag = (h) => `<span class="tag bad">● ${hitText(h)}</span>`;

  // Diagnóstico: hechos comparados con el resto del mismo sector, en el mismo periodo y sin aplicar filtros
  function why(id, h) {
    const w = worksites[id], m = h.m, peers = rows.filter((r) => r.week >= WEEKS - st.period && r.ws !== id && worksites[r.ws].sector === w.sector);
    const p = peers.length ? metrics(peers) : null, inSector = `el resto de ${w.sector}`;
    if (h.key === 'margin') return `Tarifa de ${F.rate(m.bill)}/h, ${n2.format(m.billRatio)} veces el salario (${F.rate(m.wage)}/h)${p ? `; en ${inSector}, ${n2.format(p.billRatio)} veces` : ''}. Con ese salario, para llegar al ${n0.format(LIMIT.margin * 100)}\u00a0% harían falta +${F.rate(billGap(m))}/h de tarifa.`;
    if (h.key === 'fill') {
      const need = peopleToFill(m);
      return `Faltan ${F.int(m.unfilled)} de ${F.int(m.demand)} personas${need ? `; para volver al ${n0.format(LIMIT.fill * 100)}\u00a0%, ${F.int(need)}` : ''}. En ${st.period} semanas los pedidos pasan de ${F.int(m.firstDemand)} a ${F.int(m.demand)} y los asignados, de ${F.int(m.firstAssigned)} a ${F.int(m.assigned)}.`;
    }
    if (h.key === 'attrition') return `${F.int(m.exits)} bajas y ${F.int(m.hires)} altas en ${st.period} semanas. Attrition del ${F.pct(m.attrition)}${p ? `, frente al ${F.pct(p.attrition)} en ${inSector}` : ''}. Los datos no recogen el motivo de las bajas.`;
    const ch = m.demandChange, fill = `el fill rate es del ${n0.format(m.fill * 100)}\u00a0%`;
    return m.fill >= LIMIT.fill && ch < 0
      ? `Los pedidos del cliente bajan un ${n0.format(-ch * 100)}\u00a0% en ${VOLUME_WEEKS} semanas (de ${F.int(m.firstDemand)} a ${F.int(m.demand)}) y ${fill}: cae la demanda, no la captación.`
      : `Los pedidos varían un ${signed(ch * 100, (x) => n0.format(x))}\u00a0% en ${VOLUME_WEEKS} semanas y ${fill}: falta cubrir puestos.`;
  }
  const since = (h) => (h.weeksOut == null ? '' : `Fuera de umbral ${h.weeksOut} de las últimas ${WEEKS} semanas.`);
  const stake = (a) => (a.money != null ? F.week(a.money) : a.excess != null ? `${n1.format(a.excess)} bajas/sem. de más` : '–');
  const reasonCol = col('reason', 'Motivo', 'text', { value: (r) => r.alert.hits[0].label, csv: (r) => r.alert.hits.map(hitText).join(', '),
    html: (r) => r.alert.hits.map((h) => `${tag(h)}<p class="why">${esc(why(r.id, h))} ${since(h)}</p>`).join('') });
  const stakeCol = col('rank', 'Para volver al umbral', 'num', { value: (r) => r.alert.rank, csv: (r) => stake(r.alert), html: (r) => `<b class="stake">${stake(r.alert)}</b>` });
  const csvCol = (key, label, csv) => col(key, label, 'text', { csvOnly: true, csv });
  // Celda en rojo y con marca cuando el worksite incumple ese umbral
  const mark = (c, key) => ({ ...c, html: (r) => { const h = r.alert.hits.find((x) => x.key === key), t = F[c.fmt](r[c.key]); return h ? `<span class="out" title="${hitText(h)}">● ${t}<span class="sr"> ${hitText(h)}</span></span>` : t; } });
  // Worksites en alerta de un manager o cliente
  const alertsCol = (dim) => { const list = (r) => alertSites().filter((w) => w[dim] === r.name); return col('alerts', 'En alerta', 'text', { value: (r) => String(9 - list(r).length), csv: (r) => list(r).map((w) => w.name).join(', '),
    html: (r) => list(r).map((w) => `<a class="bad" href="#worksite-${w.id}">● ${esc(w.name)}</a>`).join('<br>') || '–' }); };

  const val = (c, r) => (c.value ? c.value(r) : r[c.key]);
  function setTable(id, all, data, opt = {}) {
    const cols = all.filter((x) => !x.csvOnly);
    const s = st.sort[id] || opt.sort || { key: cols[0].key, dir: 1 };
    const c = cols.find((x) => x.key === s.key) || cols[0];
    const sorted = [...data].sort((a, b) => { const x = val(c, a), y = val(c, b); return s.dir * (typeof x === 'string' ? x.localeCompare(y, 'es') : (x ?? -1e9) - (y ?? -1e9)); });
    table = { id, cols, all, data: sorted, total: opt.total };
    const cell = (c, r) => `<td class="${c.fmt === 'text' ? 't' : ''}" data-l="${c.label}">${c.html ? c.html(r) : esc(F[c.fmt](r[c.key]))}</td>`;
    $('#table').innerHTML = !sorted.length ? `<p class="empty">${opt.empty || 'Ningún resultado con esta búsqueda.'}</p>` : `<div class="scroll" tabindex="0" role="region" aria-label="Tabla"><table${opt.stack ? ' class="stack"' : ''}><thead><tr>${cols.map((x) =>
      `<th scope="col" class="${x.fmt === 'text' ? 't' : ''}"${x.key === s.key ? ` aria-sort="${s.dir > 0 ? 'ascending' : 'descending'}"` : ''}><button data-sort="${x.key}">${x.label}${x.key === s.key ? (s.dir > 0 ? ' ↑' : ' ↓') : ''}</button></th>`).join('')}</tr></thead>
      <tbody>${sorted.map((r) => `<tr${r.alert ? ` class="go" data-go="${r.id}"` : ''}>${cols.map((x) => cell(x, r)).join('')}</tr>`).join('')}</tbody>
      ${opt.total ? `<tfoot><tr>${cols.map((x, i) => `<td class="${x.fmt === 'text' ? 't' : ''}">${i ? (x.fmt === 'text' ? '' : F[x.fmt](opt.total[x.key])) : 'Total'}</td>`).join('')}</tr></tfoot>` : ''}</table></div>`;
    table.redraw = () => setTable(id, all, data, opt);
    table.sort = s;
  }
  const csvButton = '<button class="btn" id="csv"><svg class="ic" viewBox="0 0 24 24"><path d="M12 4v11M7 11l5 5 5-5M4 20h16"/></svg><span>Exportar CSV</span></button>';
  const tableBlock = (title, extra = '', p = '') => `<section class="card"><div class="head"><div><h2>${title}</h2>${p ? `<p>${p}</p>` : ''}</div>${extra}${csvButton}</div><div id="table"></div></section>`;

  function csvText() {
    // Formato de Excel en español: separador ; y coma decimal
    const q = (v) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    const out = (c, r) => { const v = c.csv ? c.csv(r) : r[c.key]; return typeof v === 'number' ? String(Math.round(v * 1e4) / 1e4).replace('.', ',') : q(String(v ?? '')); };
    const cols = table.all;
    const lines = [cols.map((c) => q(c.label)), ...table.data.map((r) => cols.map((c) => out(c, r)))];
    if (table.total) lines.push(cols.map((c, i) => (i ? (c.fmt === 'text' ? '' : out(c, table.total)) : 'Total')));
    return '\ufeff' + lines.map((l) => l.join(';')).join('\r\n');
  }
  function exportCsv(btn) {
    const label = btn.querySelector('span'), data = csvText(), filename = `staffing-ops-${table.id}-${st.period}sem.csv`;
    const say = (t) => { label.textContent = t; setTimeout(() => { label.textContent = 'Exportar CSV'; }, 2500); };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type: 'text/csv;charset=utf-8' })); a.download = filename;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); say('Exportado');
  }

  // ---------- gráficos ----------
  const ACCENT = '#4353e6', GREY = '#8a90a6', RAMP = ['#98a3f5', '#5f6eec', '#2f3cc0'];
  let charts = [];
  const lineChart = (title, weeks, series, fmt, { h = 220, dark = false, limit } = {}) => {
    charts.push({ weeks, series, fmt, h, title, dark, limit });
    const many = series.length > 1;
    return `<div class="${dark ? 'dark' : 'card'}">${title && !dark ? `<h3>${title}</h3>` : ''}${many ? `<div class="legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${s.label}</span>`).join('')}</div>` : ''}<div class="chart" data-chart="${charts.length - 1}"></div></div>`;
  };
  const niceMax = (v) => { const p = 10 ** Math.floor(Math.log10(v || 1)); return [1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12].find((k) => k * p >= v * 1.02) * p; };
  function paint(el) {
    const { weeks, series, fmt, h, title, dark, limit } = charts[el.dataset.chart];
    const W = el.clientWidth, L = 58, R = 14, T = 24, B = 26, n = weeks.length;
    if (!W) return;
    let max = niceMax(Math.max(...weeks.flatMap((w) => series.map((s) => w[s.key] ?? 0)), limit ?? 0));
    if (fmt === 'pct') max = Math.min(1, max);
    if (fmt === 'int') max = Math.max(2, Math.ceil(max / 2) * 2); // así la marca central es un número entero
    const x = (i) => L + (n < 2 ? 0.5 : i / (n - 1)) * (W - L - R), y = (v) => T + (1 - v / max) * (h - T - B);
    const step = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((W - L) / 74))));
    const tick = (v) => (fmt === 'usd' ? F.usd(v) : fmt === 'pct' ? (Math.abs(v * 100 - Math.round(v * 100)) > 0.01 ? n1 : n0).format(v * 100) + ' %' : F.int(v));
    const path = (k) => weeks.map((w, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(w[k] ?? 0).toFixed(1)}`).join('');
    // Valor de la última semana junto a cada línea, separando las etiquetas que se pisan
    const ends = series.map((s) => ({ v: weeks[n - 1][s.key] })).filter((e) => e.v != null).sort((a, b) => b.v - a.v);
    ends.forEach((e, i) => { e.at = y(e.v) - 9; if (i && e.at - ends[i - 1].at < 16) e.at = Math.max(y(e.v) + 18, ends[i - 1].at + 16); });
    el.innerHTML = `<svg height="${h}" tabindex="0" role="img" aria-label="${title || 'Evolución semanal'}: de ${F[fmt](weeks[0][series[0].key])} a ${F[fmt](weeks[n - 1][series[0].key])}. Flechas para recorrer las semanas.">
      ${[0, 0.5, 1].map((k) => `<line x1="${L}" x2="${W - R}" y1="${y(max * k)}" y2="${y(max * k)}" stroke="${dark ? '#ffffff33' : '#e6e8f0'}"/><text x="${L - 8}" y="${y(max * k) + 4}" text-anchor="end">${tick(max * k)}</text>`).join('')}
      ${weeks.map((w, i) => (i === n - 1 || (i % step === 0 && x(n - 1) - x(i) > 80) ? `<text x="${x(i)}" y="${h - 6}" text-anchor="${n < 2 ? 'middle' : i === n - 1 ? 'end' : i ? 'middle' : 'start'}">${w.name}</text>` : '')).join('')}
      ${limit != null ? `<line x1="${L}" x2="${W - R}" y1="${y(limit)}" y2="${y(limit)}" stroke="#5b6079" stroke-width="1.5" stroke-dasharray="5 4"/><text class="halo" x="${L + 6}" y="${y(limit) + (y(limit) < T + 14 ? 16 : -6)}">Umbral ${n0.format(limit * 100)} %</text>` : ''}
      ${series.length === 1 && n > 1 ? `<path d="${path(series[0].key)}L${x(n - 1)} ${y(0)}L${x(0)} ${y(0)}Z" fill="${series[0].color}" opacity="${dark ? .16 : .1}"/>` : ''}
      ${series.map((s) => `<path d="${path(s.key)}" fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`).join('')}
      ${ends.map((e) => `<text class="halo end" x="${x(n - 1)}" y="${e.at}" text-anchor="end">${F[fmt](e.v)}</text>`).join('')}
      <g class="hv" visibility="hidden"><line y1="${T}" y2="${h - B}" stroke="${dark ? '#fff' : '#14172b'}"/>${series.map((s) => `<circle r="4.5" fill="${s.color}" stroke="${dark ? ACCENT : '#fff'}" stroke-width="2"/>`).join('')}</g></svg>`;
    const svg = el.firstChild, hv = svg.querySelector('.hv');
    let cur = n - 1;
    const show = (i) => {
      cur = Math.max(0, Math.min(n - 1, i));
      const w = weeks[cur], box = svg.getBoundingClientRect();
      hv.setAttribute('visibility', 'visible');
      hv.firstChild.setAttribute('x1', x(cur)); hv.firstChild.setAttribute('x2', x(cur));
      hv.querySelectorAll('circle').forEach((c, k) => { c.setAttribute('cx', x(cur)); c.setAttribute('cy', y(w[series[k].key] ?? 0)); });
      const tip = $('#tip');
      tip.innerHTML = `Semana del ${w.name}${series.map((s) => `<div><i style="background:${s.color}"></i><b>${F[fmt](w[s.key])}</b> ${s.label}</div>`).join('')}`;
      tip.hidden = false;
      const px = box.left + x(cur), tw = tip.offsetWidth;
      tip.style.left = Math.max(8, px + 14 + tw > innerWidth - 8 ? px - tw - 14 : px + 14) + 'px';
      tip.style.top = Math.max(8, box.top + 8) + 'px';
    };
    const hide = () => { hv.setAttribute('visibility', 'hidden'); $('#tip').hidden = true; };
    svg.onpointermove = svg.onpointerdown = (e) => show(Math.round(((e.clientX - svg.getBoundingClientRect().left - L) / (W - L - R)) * (n - 1)));
    svg.onpointerleave = svg.onblur = hide;
    svg.onkeydown = (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); show(hv.getAttribute('visibility') === 'hidden' ? cur : cur + d); } if (e.key === 'Escape') hide(); };
  }
  const resize = new ResizeObserver((es) => es.forEach((e) => { if (e.target.isConnected && e.target.dataset.w != e.target.clientWidth) { e.target.dataset.w = e.target.clientWidth; paint(e.target); } }));

  // ref: valor del total, para comparar cada barra con él
  const hbars = (title, list, key, fmt, { wide = '', ref, face } = {}) => {
    const max = Math.max(...list.map((r) => r[key] ?? 0), ref ?? 0) || 1;
    return `<div class="card"><h3>${title}${ref != null ? `<small>Total ${F[fmt](ref)}</small>` : ''}</h3>${list.map((r) => `<div class="hb ${wide}"><span>${face ? avatar(r.name) : ''}${esc(r.name)}</span><div>${ref != null ? `<u style="left:${(ref / max) * 100}%"></u>` : ''}<i style="width:${((r[key] ?? 0) / max) * 100}%"></i></div><b>${F[fmt](r[key])}</b></div>`).join('')}</div>`;
  };
  const avatar = (n) => `<span class="av" aria-hidden="true">${esc(n.split(' ').map((x) => x[0]).join(''))}</span>`;
  // Minigráfico de tendencia: solo la forma. La altura cubre al menos un 25 % del valor medio,
  // para que una métrica estable se vea plana. Los valores están en la ficha y en las tablas.
  const spark = (values, color = ACCENT, w = 112, h = 32) => {
    const v = values.map((x) => x ?? 0), media = v.reduce((a, x) => a + x, 0) / v.length, centro = (Math.min(...v) + Math.max(...v)) / 2,
      alto = Math.max(Math.max(...v) - Math.min(...v), Math.abs(media) * 0.25) || 1, lo = centro - alto / 2, hi = centro + alto / 2, y = (x) => 3 + (1 - (x - lo) / (hi - lo)) * (h - 6), x = (i) => 3 + (i / Math.max(1, v.length - 1)) * (w - 6);
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><path d="${v.map((k, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(k).toFixed(1)}`).join('')}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${x(v.length - 1)}" cy="${y(v.at(-1))}" r="3" fill="${color}"/></svg>`;
  };

  // ---------- KPIs ----------
  const KPIS = [['revenue', 'Revenue', 'usd', 'rel'], ['margin', 'Margen bruto', 'pct', 'pp'], ['assigned', 'Asignados, última semana', 'int', 'rel'], ['fill', 'Fill rate', 'pct', 'pp'], ['attrition', 'Attrition semanal', 'pct', 'pp'], ['conversion', 'Conv. onboarding', 'pct', 'pp']];
  const DEF = { margin: '(revenue − coste laboral) / revenue', fill: 'asignados / solicitados', attrition: 'bajas / asignados al inicio, por semana', conversion: 'empiezan / aplican' };
  function kpis(only) {
    const rs = slice(0, only), now = metrics(rs), prev = st.period < 52 ? metrics(slice(1, only)) : null, wk = byWeek(rs);
    const delta = (k, mode) => {
      if (!prev || prev[k] == null || now[k] == null) return '';
      const d = mode === 'pp' ? now[k] - prev[k] : now[k] / prev[k] - 1, r = (Math.sign(d) * Math.round(Math.abs(d) * 1000)) / 10;
      return `<span class="delta">${r > 0 ? '↑' : r < 0 ? '↓' : '='} ${signed(r, (x) => n1.format(x))} ${mode === 'pp' ? 'pp' : '%'}</span>`;
    };
    const [rev, ...rest] = KPIS;
    return `<div class="hero"><div data-kpi="revenue"><span>${rev[1]}</span><b>${F.usd(now.revenue)}</b>${delta('revenue', 'rel')}
        <p>Horas × tarifa. ${prev ? `Variación frente a las ${st.period} semanas anteriores.` : 'Con 52 semanas no hay periodo anterior con el que comparar.'}</p></div>
        ${lineChart('Revenue semanal', wk, [{ key: 'revenue', label: 'Revenue', color: '#fff' }], 'usd', { h: 150, dark: true })}</div>
      <div class="kpis">${rest.map(([k, label, f, mode]) => `<div class="card kpi" data-kpi="${k}"><span>${label}</span><b>${F[f](now[k])}</b><div>${delta(k, mode)}${spark(wk.map((w) => w[k]))}</div><small>${k === 'assigned' ? (prev ? `al cierre; variación frente a hace ${st.period} semanas` : 'al cierre de la última semana') : DEF[k]}</small></div>`).join('')}</div>`;
  }

  // ---------- páginas ----------
  const DESC = { key: 'revenue', dir: -1 };
  const ALL = [C.sites, C.demand, C.assigned, C.hires, C.exits, C.hours, C.revenue, C.cost, C.margin, C.fill, C.attrition, C.conversion];
  const limits = `Umbrales: fill rate < ${n0.format(LIMIT.fill * 100)} %, attrition > ${n0.format(LIMIT.attrition * 100)} %, margen < ${n0.format(LIMIT.margin * 100)} % o caída de asignados > ${n0.format(-LIMIT.volume * 100)} % en ${VOLUME_WEEKS} sem.`;
  const NOTE = 'Para volver al umbral: margen bruto semanal que se recuperaría. Es una estimación, no una previsión. La rotación no se puede poner en dinero con estos datos; ir detrás no significa que sea menos grave.';
  const withClient = { ...siteCol, html: (r) => `${siteCol.html(r)}<small>${esc(r.client)}</small>` };
  const LAST = { unfilled: 'Personas sin cubrir', applied: 'Aplican', hires: 'Altas', exits: 'Bajas' };
  const weekStrip = () => {
    const e = weekStart(WEEKS); e.setDate(e.getDate() - 1);
    return `<section class="card last"><div><h2>Última semana</h2><p>${day(weekStart(WEEKS - 1))} a ${day(e)}, frente a la media de las 4 anteriores. No depende del periodo elegido.</p></div>${lastWeek(rows.filter((r) => inScope(worksites[r.ws])), WEEKS).map((x) =>
      `<div data-last="${x.key}"><span>${LAST[x.key]}</span><b>${F.int(x.value)}</b><small>${x.change == null ? '–' : `${signed(x.change, F.pct)} (media ${F.int(x.avg)})`}</small></div>`).join('')}</section>`;
  };
  const V = {
    resumen(el) {
      const hit = bySite(slice()).filter((r) => r.alert.hits.length);
      el.innerHTML = `<h1>Resumen</h1>${sub()}${tableBlock('Requiere atención', '', `${hit.length} de ${siteCount()} worksites fuera de umbral. ${limits}`)}${weekStrip()}<section>${kpis()}</section>`;
      setTable('atencion', [withClient, csvCol('client', 'Cliente'), reasonCol, csvCol('why', 'Diagnóstico', (r) => r.alert.hits.map((h) => why(r.id, h)).join(' ')), stakeCol,
        csvCol('money', 'Margen bruto por semana para volver al umbral ($)', (r) => r.alert.money ?? ''), csvCol('weeks', `Semanas fuera de umbral (de ${WEEKS})`, (r) => r.alert.hits.map((h) => h.weeksOut ?? '–').join(', ')), col('manager', 'Manager', 'text'), C.revenue],
      hit, { sort: { key: 'rank', dir: -1 }, stack: true, empty: 'Ningún worksite fuera de umbral con estos filtros.' });
      if (hit.length) $('#table').insertAdjacentHTML('beforeend', `<p class="foot">${NOTE}</p>`);
    },
    regiones(el) {
      const rs = slice(), t = metrics(rs), g = by(rs, 'region').sort((a, b) => DATA.regions.indexOf(a.name) - DATA.regions.indexOf(b.name));
      el.innerHTML = `<h1>Regiones</h1>${sub()}<div class="multi">${[['revenue', 'Revenue', 'usd'], ['margin', 'Margen bruto', 'pct'], ['assigned', 'Trabajadores asignados', 'int'], ['fill', 'Fill rate', 'pct'], ['attrition', 'Attrition semanal', 'pct'], ['conversion', 'Conversión onboarding', 'pct']].map(([k, l, f]) => hbars(l, g, k, f, { ref: f === 'pct' ? t[k] : null })).join('')}</div>${tableBlock('Todas las métricas')}`;
      setTable('regiones', [col('name', 'Región', 'text'), ...ALL], g, { sort: DESC, total: t });
    },
    worksites(el) {
      el.innerHTML = `<h1>Worksites</h1>${sub()}${tableBlock('Todos los worksites', '<input class="search" id="q" type="search" placeholder="Buscar worksite, cliente o manager" aria-label="Buscar worksite, cliente o manager">')}`;
      $('#q').value = st.q;
      const all = bySite(slice());
      const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const fill = () => setTable('worksites', [withClient, csvCol('client', 'Cliente'), col('region', 'Región', 'text'), col('manager', 'Manager', 'text'), col('sector', 'Sector', 'text'), C.demand, mark(C.assigned, 'volume'), C.revenue, mark(C.margin, 'margin'), mark(C.fill, 'fill'), mark(C.attrition, 'attrition'), C.conversion],
        all.filter((r) => norm([r.name, r.client, r.manager].join(' ')).includes(norm(st.q.trim()))), { sort: DESC });
      $('#q').oninput = (e) => { st.q = e.target.value; fill(); };
      fill();
    },
    ficha(el, id) {
      const w = worksites[id], wk = byWeek(slice(0, id)), a = alertOf(id);
      el.innerHTML = `<a class="back" href="#worksites">← Worksites</a><h1>${esc(w.name)}</h1><p class="sub">${esc(w.client)} · ${w.sector} · ${w.region} · ${esc(w.manager)}<br>${range()}</p>
        ${a.hits.length ? `<div class="card diag"><div>${a.hits.map((h) => `${tag(h)}<p>${esc(why(id, h))} ${since(h)}</p>`).join('')}</div><div><span>Para volver al umbral</span><b class="stake">${stake(a)}</b></div></div>` : '<p class="sub"><span class="tag ok">✓ Dentro de umbrales</span></p>'}${kpis(id)}
        <section class="two">${lineChart('Trabajadores asignados y solicitados', wk, [{ key: 'assigned', label: 'Asignados', color: ACCENT }, { key: 'demand', label: 'Solicitados', color: GREY }], 'int')}
        ${lineChart('Altas y bajas', wk, [{ key: 'hires', label: 'Altas', color: ACCENT }, { key: 'exits', label: 'Bajas', color: GREY }], 'int')}
        ${lineChart('Fill rate', wk, [{ key: 'fill', label: 'Fill rate', color: ACCENT }], 'pct', { limit: LIMIT.fill })}${lineChart('Margen bruto', wk, [{ key: 'margin', label: 'Margen bruto', color: ACCENT }], 'pct', { limit: LIMIT.margin })}</section>${tableBlock('Detalle semanal')}`;
      setTable('worksite', [col('name', 'Semana del', 'text', { value: (r) => r.week, csv: (r) => day(weekStart(r.week), 1) }), C.demand, C.assigned, C.hires, C.exits, C.hours, C.revenue, C.margin, C.fill, C.attrition, C.conversion], wk, { sort: { key: 'name', dir: -1 } });
    },
    managers(el) {
      const rs = slice(), g = by(rs, 'manager').map((m) => ({ ...m, region: DATA.managers.find((x) => x.name === m.name).region })).sort((a, b) => b.revenue - a.revenue);
      el.innerHTML = `<h1>Managers</h1>${sub()}<div class="two">${hbars('Ranking por revenue', g, 'revenue', 'usd', { wide: 'wide', face: true })}${hbars('Personas sin cubrir, última semana', [...g].sort((a, b) => b.unfilled - a.unfilled), 'unfilled', 'int', { wide: 'wide', face: true })}</div>${tableBlock('Ranking completo', '', 'Pulsa una columna para ordenar por esa métrica.')}`;
      setTable('managers', [col('name', 'Manager', 'text'), col('region', 'Región', 'text'), C.sites, C.assigned, C.revenue, C.margin, C.fill, C.attrition, C.conversion, alertsCol('manager')], g, { sort: DESC, total: metrics(rs) });
    },
    clientes(el) {
      const rs = slice(), t = metrics(rs), g = by(rs, 'client').map((c) => ({ ...c, share: c.revenue / t.revenue, sector: DATA.clients.find((x) => x.name === c.name).sector }));
      const top = Math.max(...g.map((c) => c.share)), three = [...g].sort((a, b) => b.share - a.share).slice(0, 3).reduce((a, c) => a + c.share, 0);
      el.innerHTML = `<h1>Clientes</h1>${sub()}${g.length > 3 ? `<div class="card"><h3>Concentración<small>Los tres mayores suman el ${F.pct(three)} del revenue</small></h3><div class="strip">${[...g].sort((a, b) => b.share - a.share).slice(0, 3).map((c, i) => `<div style="flex:${c.share}"><i style="background:${RAMP[2 - i]}"></i><b>${F.pct(c.share)}</b>${esc(c.name)}</div>`).join('')}<div style="flex:${1 - three}"><i style="background:#e1e4ef"></i><b>${F.pct(1 - three)}</b>Los otros ${g.length - 3}</div></div></div>` : ''}${tableBlock('Revenue, margen y peso sobre el total')}`;
      setTable('clientes', [col('name', 'Cliente', 'text'), col('sector', 'Sector', 'text'), C.sites, C.assigned, C.revenue, C.margin, C.fill, C.attrition,
        col('share', 'Peso', 'pct', { html: (r) => `${F.pct(r.share)}<span class="bar"><i style="width:${(r.share / top) * 100}%"></i></span>` }), alertsCol('client')], g, { sort: DESC, total: { ...t, share: 1 } });
    },
    onboarding(el) {
      const rs = slice(), m = metrics(rs), wk = byWeek(rs);
      const steps = [['applied', 'Aplican', ''], ['passed', 'Pasan background', `${F.pct(m.passRate)} de los que aplican`], ['started', 'Empiezan', `${F.pct(m.startRate)} de los que pasan`]];
      el.innerHTML = `<h1>Onboarding</h1>${sub()}<div class="card"><div class="funnel">${steps.map(([k, l, n], i) => `<div><p>${l}<b>${F.int(m[k])}</b><small>${n || '&nbsp;'}</small></p><div class="f" style="width:${(m[k] / (m.applied || 1)) * 100}%;background:${RAMP[i]}"></div></div>`).join('')}</div>
        <p style="margin:16px 0 0">Conversión total: <b>${F.pct(m.conversion)}</b> de los que aplican llega a empezar.</p></div>
        <section>${lineChart('Candidatos por semana', wk, steps.map(([key, label], i) => ({ key, label, color: RAMP[i] })), 'int', { h: 240 })}</section>
        ${tableBlock('Embudo en detalle', `<div class="seg" style="margin-left:auto"><button id="onb-region" data-onb="region" aria-pressed="${st.onb === 'region'}">Por región</button><button id="onb-week" data-onb="week" aria-pressed="${st.onb === 'week'}">Por semana</button></div>`)}`;
      const cols = [C.applied, C.passed, C.started, C.passRate, C.startRate, C.conversion];
      if (st.onb === 'region') setTable('onboarding-region', [col('name', 'Región', 'text'), ...cols], by(rs, 'region'), { sort: { key: 'conversion', dir: -1 }, total: m });
      else setTable('onboarding-semana', [col('name', 'Semana del', 'text', { value: (r) => r.week, csv: (r) => day(weekStart(r.week), 1) }), ...cols], wk, { sort: { key: 'name', dir: -1 }, total: m });
    },
  };

  // ---------- navegación ----------
  const route = () => { const h = location.hash.slice(1), m = /^worksite-(\d+)$/.exec(h); return m && worksites[+m[1]] ? ['ficha', +m[1]] : [PAGES.some((p) => p[0] === h) ? h : 'resumen']; };
  function render() {
    const [name, id] = route(), on = name === 'ficha' ? 'worksites' : name;
    const focus = document.activeElement?.id;
    resize.disconnect(); charts = []; $('#tip').hidden = true;
    $('#nav').innerHTML = PAGES.map(([h, l, ic]) => `<a href="#${h}"${h === on ? ' aria-current="page"' : ''}><svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ic}</svg>${l}</a>`).join('');
    const cur = $('#nav [aria-current]'), nav = $('#nav'); nav.scrollLeft = cur.offsetLeft - nav.offsetLeft - 16;
    drawFilters(name === 'ficha');
    V[name]($('#page'), id);
    document.querySelectorAll('[data-chart]').forEach((c) => { c.dataset.w = c.clientWidth; paint(c); resize.observe(c); });
    if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
  }
  document.addEventListener('change', (e) => { const d = e.target.dataset?.dim; if (d) { st[d] = e.target.value; render(); } });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button'), tr = e.target.closest('tr[data-go]');
    if (b?.dataset.period) { st.period = +b.dataset.period; render(); }
    else if (b?.dataset.onb) { st.onb = b.dataset.onb; render(); }
    else if (b?.id === 'clear') { for (const d in DIMS) st[d] = ''; render(); }
    else if (b?.id === 'toggle') { st.open = !st.open; render(); }
    else if (b?.id === 'csv') exportCsv(b);
    else if (b?.dataset.sort) {
      const k = b.dataset.sort, s = table.sort, text = table.cols.find((c) => c.key === k).fmt === 'text';
      st.sort[table.id] = { key: k, dir: s.key === k ? -s.dir : text ? 1 : -1 };
      const left = $('#table .scroll').scrollLeft;
      const foot = $('#table .foot'); table.redraw(); if (foot) $('#table').append(foot); $('#table .scroll').scrollLeft = left; $(`[data-sort="${k}"]`)?.focus({ preventScroll: true });
    } else if (tr && !e.target.closest('a')) location.hash = 'worksite-' + tr.dataset.go;
  });
  addEventListener('hashchange', () => { render(); scrollTo(0, 0); });

  render();
}
