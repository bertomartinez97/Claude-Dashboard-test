// Lee los dos CSV (worksites y semanal) y los convierte en la estructura que usa el dashboard.
// Lo usan tanto la página como las comprobaciones, para que ambas interpreten los datos igual.
(function (root) {
  const COLUMNAS = {
    worksites: { worksite_id: 'text', worksite: 'text', cliente: 'text', sector: 'text', region: 'text', manager: 'text' },
    semanal: { semana: 'date', worksite_id: 'text', solicitados: 'int', asignados_inicio: 'int', altas: 'int', bajas: 'int', asignados_final: 'int',
      horas: 'int', tarifa: 'num', salario: 'num', aplican: 'int', pasan_background: 'int', empiezan: 'int' },
  };

  function parseCsv(text) {
    const out = []; let row = [], cell = '', q = false;
    const s = text.replace(/^\ufeff/, '');
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += c; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell.replace(/\r$/, '')); out.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell.replace(/\r$/, '')); out.push(row); }
    return out;
  }

  // Acepta decimales con punto o con coma (depende del idioma del Sheet).
  // Lo que no se entiende se devuelve como NaN o null: las comprobaciones lo señalan.
  const leer = {
    text: (v) => v.trim(),
    num: (v) => (/^-?\d+([.,]\d+)?$/.test(v.trim()) ? Number(v.trim().replace(',', '.')) : NaN),
    int: (v) => (/^-?\d+$/.test(v.trim()) ? Number(v.trim()) : NaN),
    date: (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.trim()); if (!m) return null; const d = new Date(Date.UTC(+m[1], m[2] - 1, +m[3])); return d.toISOString().slice(0, 10) === v.trim() ? v.trim() : null; },
  };

  // Devuelve filas como objetos, con _fila = número de fila en el Sheet
  function leerTabla(nombre, text) {
    const [cab = [], ...filas] = parseCsv(text), tipos = COLUMNAS[nombre], pos = cab.map((c) => c.trim().toLowerCase());
    const faltan = Object.keys(tipos).filter((c) => !pos.includes(c));
    if (faltan.length) throw new Error(`Pestaña "${nombre}": falta la columna ${faltan.join(', ')}.`);
    return filas.map((f, i) => [f, i + 2]).filter(([f]) => f.some((v) => v.trim()))
      .map(([f, n]) => ({ _fila: n, ...Object.fromEntries(Object.entries(tipos).map(([c, t]) => [c, leer[t](f[pos.indexOf(c)] ?? '')])) }));
  }

  // Estructura del dashboard: las 52 últimas semanas
  function construir(sitios, semanal) {
    const semanas = [...new Set(semanal.map((r) => r.semana))].sort().slice(-52);
    const worksites = sitios.map((s, i) => ({ id: i, name: s.worksite, client: s.cliente, sector: s.sector, region: s.region, manager: s.manager }));
    const pos = new Map(sitios.map((s, i) => [s.worksite_id, i])), sem = new Map(semanas.map((s, i) => [s, i]));
    const rows = semanal.filter((r) => sem.has(r.semana)).map((r) => ({
      week: sem.get(r.semana), ws: pos.get(r.worksite_id), requested: r.solicitados, start: r.asignados_inicio, hires: r.altas, exits: r.bajas, end: r.asignados_final,
      hours: r.horas, bill: r.tarifa, wage: r.salario, applied: r.aplican, passed: r.pasan_background, started: r.empiezan,
    }));
    const unicos = (k, extra) => [...new Map(worksites.map((w) => [w[k], { name: w[k], [extra]: w[extra] }])).values()];
    const [y, m, d] = semanas[0].split('-').map(Number);
    return { WEEKS: semanas.length, worksites, rows, managers: unicos('manager', 'region'), clients: unicos('client', 'sector'),
      regions: [...new Set(worksites.map((w) => w.region))], weekStart: (t) => new Date(y, m - 1, d + 7 * t) };
  }
  root.DATOS = { COLUMNAS, parseCsv, leerTabla, construir };
})(globalThis);
