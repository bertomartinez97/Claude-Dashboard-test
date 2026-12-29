// Todas las métricas del dashboard se calculan aquí, desde la tabla base.
// Regla: al agregar se suman numeradores y denominadores; nunca se promedian porcentajes.
(function (root) {
  const BURDEN = 1.15;
  const div = (a, b) => (b ? a / b : null);

  function metrics(rows) {
    const k = { requested: 0, start: 0, hires: 0, exits: 0, end: 0, hours: 0, revenue: 0, cost: 0, applied: 0, passed: 0, started: 0 };
    let first = Infinity, last = -1;
    const sites = new Set();
    for (const r of rows) {
      for (const f of ['requested', 'start', 'hires', 'exits', 'end', 'hours', 'applied', 'passed', 'started']) k[f] += r[f];
      k.revenue += r.hours * r.bill;
      k.cost += r.hours * r.wage * BURDEN;
      first = Math.min(first, r.week); last = Math.max(last, r.week); sites.add(r.ws);
    }
    let opening = 0, assigned = 0, demand = 0; // fotos: inicio de la primera semana y final de la última
    for (const r of rows) {
      if (r.week === first) opening += r.start;
      if (r.week === last) { assigned += r.end; demand += r.requested; }
    }
    return {
      ...k, sites: sites.size, assigned, demand,
      margin: div(k.revenue - k.cost, k.revenue),
      fill: div(k.end, k.requested),
      attrition: div(k.exits, k.start),
      conversion: div(k.started, k.applied),
      passRate: div(k.passed, k.applied),
      startRate: div(k.started, k.passed),
      volume: opening ? assigned / opening - 1 : null,
    };
  }

  function groupBy(rows, key) {
    const m = new Map();
    for (const r of rows) { const g = key(r); m.has(g) ? m.get(g).push(r) : m.set(g, [r]); }
    return [...m].map(([name, rs]) => ({ name, ...metrics(rs) }));
  }

  // Umbrales de alerta. scale sirve para ordenar problemas de distinto tipo por gravedad.
  const RULES = [
    { key: 'fill', label: 'Fill rate bajo', near: 'Fill rate', limit: 0.85, dir: -1, scale: 0.1 },
    { key: 'attrition', label: 'Rotación alta', near: 'Attrition', limit: 0.07, dir: 1, scale: 0.03 },
    { key: 'margin', label: 'Margen bajo', near: 'Margen', limit: 0.12, dir: -1, scale: 0.08 },
    { key: 'volume', label: 'Pierde volumen', near: 'Volumen', limit: -0.08, dir: -1, scale: 0.12 },
  ];
  function alerts(m) {
    const all = RULES.filter((r) => m[r.key] != null)
      .map((r) => ({ ...r, value: m[r.key], score: (r.dir * (m[r.key] - r.limit)) / r.scale })).sort((a, b) => b.score - a.score);
    return { worst: all[0], hits: all.filter((a) => a.score > 0) };
  }
  root.METRICS = { metrics, groupBy, alerts, RULES };
})(globalThis);
