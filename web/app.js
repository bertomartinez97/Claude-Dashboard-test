{
  const { rows, worksites, weekStart, WEEKS } = DATA;
  const { metrics, groupBy, alerts, RULES } = METRICS;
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
  const fresh = () => ({ period: 13, region: '', manager: '', client: '', sector: '', q: '', onb: 'region', sort: {} });
  const st = fresh();

  // ---------- formato ----------
  const nf = (d) => new Intl.NumberFormat('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always' });
  const n0 = nf(0), n1 = nf(1), n2 = nf(2);
  const F = {
    int: (v) => (v == null ? '–' : n0.format(v)),
    pct: (v) => (v == null ? '–' : n1.format(v * 100) + ' %'),
    usd: (v) => (v == null ? '–' : Math.abs(v) >= 999500 ? n1.format(v / 1e6) + ' M$' : Math.abs(v) >= 1000 ? n0.format(v / 1e3) + ' k$' : n0.format(v) + ' $'),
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
  const bySite = (rs) => groupBy(rs, (r) => r.ws).map((g) => ({ ...worksites[g.name], ...g, name: worksites[g.name].name, id: g.name, alert: alerts(g) }));
  const byWeek = (rs) => groupBy(rs, (r) => r.week).sort((a, b) => a.name - b.name).map((g) => ({ ...g, week: g.name, name: day(weekStart(g.name)) }));
  const range = () => { const e = weekStart(WEEKS); e.setDate(e.getDate() - 1); return `${day(weekStart(WEEKS - st.period), 1)} a ${day(e, 1)}`; };
  const siteCount = () => worksites.filter((w) => inScope(w)).length;
  const sub = () => `<p class="sub">${range()} · ${siteCount()} ${siteCount() === 1 ? 'worksite' : 'worksites'}</p>`;

  // ---------- filtros ----------
  function drawFilters() {
    const sel = Object.entries(DIMS).map(([d, label]) => {
      const opts = [...new Set(worksites.filter((w) => inScope(w, d)).map((w) => w[d]))].sort((a, b) => a.localeCompare(b, 'es'));
      return `<label>${label}<select id="f-${d}" data-dim="${d}" class="${st[d] ? 'on' : ''}"><option value="">Todos</option>${opts.map((o) => `<option${o === st[d] ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
    }).join('');
    $('#filters').innerHTML = `<div class="group">Periodo (semanas)<div class="seg">${[4, 13, 26, 52].map((p) => `<button id="p-${p}" data-period="${p}" aria-pressed="${p === st.period}">${p}</button>`).join('')}</div></div>${sel}
      <button class="btn" id="clear"${Object.keys(DIMS).some((d) => st[d]) ? '' : ' disabled'}>Limpiar</button>`;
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
  const reason = (r) => r.alert.hits.length
    ? r.alert.hits.map((a) => `${a.label} (${a.key === 'volume' ? signed(a.value, F.pct) : F.pct(a.value)})`).join(', ')
    : `Dentro de umbral; lo más ajustado: ${r.alert.worst.near.toLowerCase()} (${r.alert.worst.key === 'volume' ? signed(r.alert.worst.value, F.pct) : F.pct(r.alert.worst.value)})`;
  const alertCol = (label) => col('score', label, 'text', { value: (r) => r.alert.worst.score, csv: reason,
    html: (r) => `<span class="tag ${r.alert.hits.length ? 'bad' : ''}">${r.alert.hits.length ? '▲ ' : ''}${esc(reason(r))}</span>` });

  const val = (c, r) => (c.value ? c.value(r) : r[c.key]);
  function setTable(id, cols, data, opt = {}) {
    const s = st.sort[id] || opt.sort || { key: cols[0].key, dir: 1 };
    const c = cols.find((x) => x.key === s.key) || cols[0];
    const sorted = [...data].sort((a, b) => { const x = val(c, a), y = val(c, b); return s.dir * (typeof x === 'string' ? x.localeCompare(y, 'es') : (x ?? -1e9) - (y ?? -1e9)); });
    table = { id, cols, data: sorted, total: opt.total };
    const cell = (c, r) => `<td class="${c.fmt === 'text' ? 't' : ''}">${c.html ? c.html(r) : esc(F[c.fmt](r[c.key]))}</td>`;
    $('#table').innerHTML = !sorted.length ? '<p class="empty">Ningún resultado con esta búsqueda.</p>' : `<div class="scroll" tabindex="0" role="region" aria-label="Tabla"><table><thead><tr>${cols.map((x) =>
      `<th scope="col" class="${x.fmt === 'text' ? 't' : ''}"${x.key === s.key ? ` aria-sort="${s.dir > 0 ? 'ascending' : 'descending'}"` : ''}><button data-sort="${x.key}">${x.label}${x.key === s.key ? (s.dir > 0 ? ' ↑' : ' ↓') : ''}</button></th>`).join('')}</tr></thead>
      <tbody>${sorted.map((r) => `<tr${r.alert ? ` class="go" data-go="${r.id}"` : ''}>${cols.map((x) => cell(x, r)).join('')}</tr>`).join('')}</tbody>
      ${opt.total ? `<tfoot><tr>${cols.map((x, i) => `<td class="${x.fmt === 'text' ? 't' : ''}">${i ? (x.fmt === 'text' ? '' : F[x.fmt](opt.total[x.key])) : 'Total'}</td>`).join('')}</tr></tfoot>` : ''}</table></div>`;
    table.redraw = () => setTable(id, cols, data, opt);
    table.sort = s;
  }
  const csvButton = '<button class="btn" id="csv"><svg class="ic" viewBox="0 0 24 24"><path d="M12 4v11M7 11l5 5 5-5M4 20h16"/></svg><span>Exportar CSV</span></button>';
  const tableBlock = (title, extra = '', p = '') => `<section><div class="head"><div><h2>${title}</h2>${p ? `<p>${p}</p>` : ''}</div>${extra}${csvButton}</div><div id="table"></div></section>`;

  function csvText() {
    // Formato de Excel en español: separador ; y coma decimal
    const q = (v) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    const out = (c, r) => { const v = c.csv ? c.csv(r) : r[c.key]; return typeof v === 'number' ? String(Math.round(v * 1e4) / 1e4).replace('.', ',') : q(String(v ?? '')); };
    const lines = [table.cols.map((c) => q(c.label)), ...table.data.map((r) => table.cols.map((c) => out(c, r)))];
    if (table.total) lines.push(table.cols.map((c, i) => (i ? (c.fmt === 'text' ? '' : out(c, table.total)) : 'Total')));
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
  const ACCENT = '#2b50d8', GREY = '#8b92a0';
  let charts = [];
  const lineChart = (title, weeks, series, fmt, h = 220, note = '') => {
    charts.push({ weeks, series, fmt, h, title });
    const many = series.length > 1;
    return `<div>${title ? `<h3>${title}</h3>` : ''}${note ? `<p class="sub" style="margin:0 0 6px;font-size:14px">${note}</p>` : ''}${many ? `<div class="legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${s.label}</span>`).join('')}</div>` : ''}<div class="chart" data-chart="${charts.length - 1}"></div></div>`;
  };
  const niceMax = (v) => { const p = 10 ** Math.floor(Math.log10(v || 1)); return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].find((k) => k * p >= v * 1.02) * p; };
  function paint(el) {
    const { weeks, series, fmt, h, title } = charts[el.dataset.chart];
    const W = el.clientWidth, L = 58, R = 10, T = 10, B = 26, n = weeks.length;
    if (!W) return;
    const max = niceMax(Math.max(...weeks.flatMap((w) => series.map((s) => w[s.key] ?? 0))));
    const x = (i) => L + (n < 2 ? 0.5 : i / (n - 1)) * (W - L - R), y = (v) => T + (1 - v / max) * (h - T - B);
    const step = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((W - L) / 74))));
    const tick = (v) => (fmt === 'usd' ? F.usd(v) : fmt === 'pct' ? (max < 0.05 ? n1 : n0).format(v * 100) + ' %' : F.int(v));
    const path = (k) => weeks.map((w, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(w[k] ?? 0).toFixed(1)}`).join('');
    el.innerHTML = `<svg height="${h}" tabindex="0" role="img" aria-label="${title || 'Evolución semanal'}: de ${F[fmt](weeks[0][series[0].key])} a ${F[fmt](weeks[n - 1][series[0].key])}. Flechas para recorrer las semanas.">
      ${[0, 0.5, 1].map((k) => `<line x1="${L}" x2="${W - R}" y1="${y(max * k)}" y2="${y(max * k)}" stroke="#e3e5ea"/><text x="${L - 8}" y="${y(max * k) + 4}" text-anchor="end">${tick(max * k)}</text>`).join('')}
      ${weeks.map((w, i) => (i % step === 0 && (i === 0 || x(i) < W - 24) ? `<text x="${x(i)}" y="${h - 6}" text-anchor="${i ? 'middle' : 'start'}">${w.name}</text>` : '')).join('')}
      ${series.length === 1 && n > 1 ? `<path d="${path(series[0].key)}L${x(n - 1)} ${y(0)}L${x(0)} ${y(0)}Z" fill="${series[0].color}" opacity=".09"/>` : ''}
      ${series.map((s) => `<path d="${path(s.key)}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round"/>`).join('')}
      <g class="hv" visibility="hidden"><line y1="${T}" y2="${h - B}" stroke="#15181e"/>${series.map((s) => `<circle r="4.5" fill="${s.color}" stroke="#fff" stroke-width="2"/>`).join('')}</g></svg>`;
    const svg = el.firstChild, hv = svg.querySelector('.hv');
    let cur = n - 1;
    const show = (i) => {
      cur = Math.max(0, Math.min(n - 1, i));
      const w = weeks[cur], box = svg.getBoundingClientRect();
      hv.setAttribute('visibility', 'visible');
      hv.firstChild.setAttribute('x1', x(cur)); hv.firstChild.setAttribute('x2', x(cur));
      hv.querySelectorAll('circle').forEach((c, k) => { c.setAttribute('cx', x(cur)); c.setAttribute('cy', y(w[series[k].key] ?? 0)); });
      const tip = $('#tip');
      tip.innerHTML = `Semana del ${w.name}${series.map((s) => `<div><i style="background:${s.color};outline:1px solid #ffffff55"></i><b>${F[fmt](w[s.key])}</b> ${s.label}</div>`).join('')}`;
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

  const hbars = (title, list, key, fmt, wide = '') => {
    const max = Math.max(...list.map((r) => r[key] ?? 0)) || 1;
    return `<div><h3>${title}</h3>${list.map((r) => `<div class="hb ${wide}"><span>${esc(r.name)}</span><div><i style="width:${((r[key] ?? 0) / max) * 100}%"></i></div><b>${F[fmt](r[key])}</b></div>`).join('')}</div>`;
  };

  // ---------- KPIs ----------
  const KPIS = [['revenue', 'Revenue', 'usd', 'rel'], ['margin', 'Margen bruto', 'pct', 'pp'], ['assigned', 'Asignados', 'int', 'rel'], ['fill', 'Fill rate', 'pct', 'pp'], ['attrition', 'Attrition semanal', 'pct', 'pp'], ['conversion', 'Conv. onboarding', 'pct', 'pp']];
  function kpis(only) {
    const now = metrics(slice(0, only)), prev = st.period < 52 ? metrics(slice(1, only)) : null;
    return `<div class="kpis">${KPIS.map(([k, label, f, mode]) => {
      let d = '';
      if (prev && prev[k] != null && now[k] != null) {
        const v = mode === 'pp' ? (now[k] - prev[k]) * 100 : (now[k] / prev[k] - 1) * 100;
        const r = Math.round(v * 10) / 10;
        d = `<span>${r > 0 ? '▲' : r < 0 ? '▼' : '='} ${signed(r, (x) => n1.format(x))} ${mode === 'pp' ? 'pp' : '%'}</span>`;
      }
      return `<div class="kpi" data-kpi="${k}"><span>${label}</span><b>${F[f](now[k])}</b>${d}</div>`;
    }).join('')}</div>${prev ? `<p class="sub" style="margin:8px 0 0;font-size:13px">Variación frente a las ${st.period} semanas anteriores. Asignados, al cierre de la última semana.</p>` : '<p class="sub" style="margin:8px 0 0;font-size:13px">Con 52 semanas no hay periodo anterior con el que comparar. Asignados, al cierre de la última semana.</p>'}`;
  }

  // ---------- páginas ----------
  const DESC = { key: 'revenue', dir: -1 };
  const ALL = [C.sites, C.demand, C.assigned, C.hires, C.exits, C.hours, C.revenue, C.cost, C.margin, C.fill, C.attrition, C.conversion];
  const limits = `Umbrales: fill rate por debajo de ${n0.format(RULES[0].limit * 100)} %, attrition semanal por encima de ${n0.format(RULES[1].limit * 100)} %, margen por debajo de ${n0.format(RULES[2].limit * 100)} % o más de un ${n0.format(-RULES[3].limit * 100)} % de asignados perdidos en el periodo.`;
  const V = {
    resumen(el) {
      const rs = slice();
      el.innerHTML = `<h1>Resumen</h1>${sub()}${kpis()}
        <section>${lineChart('Revenue semanal', byWeek(rs), [{ key: 'revenue', label: 'Revenue', color: ACCENT }], 'usd', 260)}</section>
        ${tableBlock('Requiere atención', '', limits)}`;
      const top = bySite(rs).sort((a, b) => b.alert.worst.score - a.alert.worst.score).slice(0, 5);
      setTable('atencion', [siteCol, alertCol('Motivo'), col('region', 'Región', 'text'), col('manager', 'Manager', 'text'), C.assigned, C.revenue], top, { sort: { key: 'score', dir: -1 } });
    },
    regiones(el) {
      const rs = slice(), g = by(rs, 'region').sort((a, b) => DATA.regions.indexOf(a.name) - DATA.regions.indexOf(b.name));
      el.innerHTML = `<h1>Regiones</h1>${sub()}<div class="multi">${[['revenue', 'Revenue', 'usd'], ['margin', 'Margen bruto', 'pct'], ['assigned', 'Trabajadores asignados', 'int'], ['fill', 'Fill rate', 'pct'], ['attrition', 'Attrition semanal', 'pct'], ['conversion', 'Conversión onboarding', 'pct']].map(([k, l, f]) => hbars(l, g, k, f)).join('')}</div>${tableBlock('Todas las métricas')}`;
      setTable('regiones', [col('name', 'Región', 'text'), ...ALL], g, { sort: DESC, total: metrics(rs) });
    },
    worksites(el) {
      el.innerHTML = `<h1>Worksites</h1>${sub()}${tableBlock('Todos los worksites', '<input class="search" id="q" type="search" placeholder="Buscar worksite, cliente o manager" aria-label="Buscar worksite, cliente o manager">')}`;
      $('#q').value = st.q;
      const all = bySite(slice());
      const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const fill = () => setTable('worksites', [siteCol, col('client', 'Cliente', 'text'), col('region', 'Región', 'text'), col('manager', 'Manager', 'text'), col('sector', 'Sector', 'text'), C.demand, C.assigned, C.revenue, C.margin, C.fill, C.attrition, C.conversion],
        all.filter((r) => norm([r.name, r.client, r.manager].join(' ')).includes(norm(st.q.trim()))), { sort: DESC });
      $('#q').oninput = (e) => { st.q = e.target.value; fill(); };
      fill();
    },
    ficha(el, id) {
      const w = worksites[id], rs = slice(0, id), wk = byWeek(rs), a = alerts(metrics(rs)), tag = a.hits.length
        ? a.hits.map((h) => `<span class="tag bad">▲ ${h.label}</span>`).join(' ') : '<span class="tag ok">✓ Dentro de umbrales</span>';
      el.innerHTML = `<a class="back" href="#worksites">← Worksites</a><h1>${esc(w.name)}</h1><p class="sub">${esc(w.client)} · ${w.sector} · ${w.region} · ${esc(w.manager)} &nbsp;${tag}<br>${range()}</p>${kpis(id)}
        <section class="two">${lineChart('Trabajadores asignados y solicitados', wk, [{ key: 'assigned', label: 'Asignados', color: ACCENT }, { key: 'demand', label: 'Solicitados', color: GREY }], 'int')}
        ${lineChart('Altas y bajas', wk, [{ key: 'hires', label: 'Altas', color: ACCENT }, { key: 'exits', label: 'Bajas', color: GREY }], 'int')}
        ${lineChart('Revenue', wk, [{ key: 'revenue', label: 'Revenue', color: ACCENT }], 'usd')}${lineChart('Margen bruto', wk, [{ key: 'margin', label: 'Margen bruto', color: ACCENT }], 'pct')}</section>${tableBlock('Detalle semanal')}`;
      setTable('worksite', [col('name', 'Semana del', 'text', { value: (r) => r.week, csv: (r) => day(weekStart(r.week), 1) }), C.demand, C.assigned, C.hires, C.exits, C.hours, C.revenue, C.margin, C.fill, C.attrition, C.conversion], wk, { sort: { key: 'name', dir: -1 } });
    },
    managers(el) {
      const rs = slice(), g = by(rs, 'manager').map((m) => ({ ...m, region: DATA.managers.find((x) => x.name === m.name).region })).sort((a, b) => b.revenue - a.revenue);
      el.innerHTML = `<h1>Managers</h1>${sub()}<div class="two">${hbars('Ranking por revenue', g, 'revenue', 'usd', 'wide')}${hbars('Trabajadores a cargo', [...g].sort((a, b) => b.assigned - a.assigned), 'assigned', 'int', 'wide')}</div>${tableBlock('Ranking completo', '', 'Pulsa una columna para ordenar por esa métrica.')}`;
      setTable('managers', [col('name', 'Manager', 'text'), col('region', 'Región', 'text'), C.sites, C.assigned, C.revenue, C.margin, C.fill, C.attrition, C.conversion], g, { sort: DESC, total: metrics(rs) });
    },
    clientes(el) {
      const rs = slice(), t = metrics(rs), g = by(rs, 'client').map((c) => ({ ...c, share: c.revenue / t.revenue, sector: DATA.clients.find((x) => x.name === c.name).sector }));
      const top = Math.max(...g.map((c) => c.share)), three = [...g].sort((a, b) => b.share - a.share).slice(0, 3).reduce((a, c) => a + c.share, 0);
      el.innerHTML = `<h1>Clientes</h1>${sub()}${tableBlock('Revenue, margen y peso sobre el total', '', g.length > 3 ? `Los tres mayores suman el ${F.pct(three)} del revenue.` : '')}`;
      setTable('clientes', [col('name', 'Cliente', 'text'), col('sector', 'Sector', 'text'), C.sites, C.assigned, C.revenue, C.margin,
        col('share', 'Peso', 'pct', { html: (r) => `${F.pct(r.share)}<span class="bar"><i style="width:${(r.share / top) * 100}%"></i></span>` })], g, { sort: DESC, total: { ...t, share: 1 } });
    },
    onboarding(el) {
      const rs = slice(), m = metrics(rs), wk = byWeek(rs), RAMP = ['#8ea6f0', '#4f6fe3', '#1f3db0'];
      const steps = [['applied', 'Aplican', ''], ['passed', 'Pasan background', `${F.pct(m.passRate)} de los que aplican`], ['started', 'Empiezan', `${F.pct(m.startRate)} de los que pasan`]];
      el.innerHTML = `<h1>Onboarding</h1>${sub()}<div class="funnel">${steps.map(([k, l, n], i) => `<div><p>${l}<b>${F.int(m[k])}</b><small>${n || '&nbsp;'}</small></p><div class="f" style="width:${(m[k] / (m.applied || 1)) * 100}%;background:${RAMP[i]}"></div></div>`).join('')}</div>
        <p style="margin:16px 0 0">Conversión total: <b>${F.pct(m.conversion)}</b> de los que aplican llega a empezar.</p>
        <section>${lineChart('Candidatos por semana', wk, steps.map(([key, label], i) => ({ key, label, color: RAMP[i] })), 'int', 240)}</section>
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
    drawFilters();
    V[name]($('#page'), id);
    document.querySelectorAll('[data-chart]').forEach((c) => { c.dataset.w = c.clientWidth; paint(c); resize.observe(c); });
    if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
  }
  // Si se filtra desde una ficha y ese worksite queda fuera, se vuelve al listado
  const refilter = () => { const [n, id] = route(); if (n === 'ficha' && !inScope(worksites[id])) location.hash = 'worksites'; else render(); };

  document.addEventListener('change', (e) => { const d = e.target.dataset?.dim; if (d) { st[d] = e.target.value; refilter(); } });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button'), tr = e.target.closest('tr[data-go]');
    if (b?.dataset.period) { st.period = +b.dataset.period; render(); }
    else if (b?.dataset.onb) { st.onb = b.dataset.onb; render(); }
    else if (b?.id === 'clear') { for (const d in DIMS) st[d] = ''; render(); }
    else if (b?.id === 'csv') exportCsv(b);
    else if (b?.dataset.sort) {
      const k = b.dataset.sort, s = table.sort, text = table.cols.find((c) => c.key === k).fmt === 'text' && k !== 'score';
      st.sort[table.id] = { key: k, dir: s.key === k ? -s.dir : text ? 1 : -1 };
      const left = $('#table .scroll').scrollLeft;
      table.redraw(); $('#table .scroll').scrollLeft = left; $(`[data-sort="${k}"]`)?.focus({ preventScroll: true });
    } else if (tr && !e.target.closest('a')) location.hash = 'worksite-' + tr.dataset.go;
  });
  addEventListener('hashchange', () => { render(); scrollTo(0, 0); });

  render();
}
