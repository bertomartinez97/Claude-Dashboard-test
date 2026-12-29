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
    let firstDemand = 0, firstAssigned = 0; // foto al final de la primera semana
    for (const r of rows) {
      if (r.week === first) { opening += r.start; firstDemand += r.requested; firstAssigned += r.end; }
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
      opening, unfilled: demand - assigned, firstDemand, firstAssigned, demandChange: firstDemand ? demand / firstDemand - 1 : null,
      bill: div(k.revenue, k.hours), wage: div(k.cost, k.hours * BURDEN), // medias ponderadas por horas
      billRatio: div(k.revenue * BURDEN, k.cost), // tarifa / salario
    };
  }

  function groupBy(rows, key) {
    const m = new Map();
    for (const r of rows) { const g = key(r); m.has(g) ? m.get(g).push(r) : m.set(g, [r]); }
    return [...m].map(([name, rs]) => ({ name, ...metrics(rs) }));
  }

  // Umbrales de alerta
  const RULES = [
    { key: 'fill', label: 'Fill rate bajo', limit: 0.85, dir: -1 },
    { key: 'attrition', label: 'Rotación alta', limit: 0.07, dir: 1 },
    { key: 'margin', label: 'Margen bajo', limit: 0.12, dir: -1 },
    { key: 'volume', label: 'Pierde volumen', limit: -0.08, dir: -1 },
  ];
  const LIMIT = Object.fromEntries(RULES.map((r) => [r.key, r.limit]));
  const breaks = (rule, v) => v != null && rule.dir * (v - rule.limit) > 0;
  const VOLUME_WEEKS = 13; // el volumen se mide siempre en 13 semanas: es un acumulado, no una tasa

  // Margen bruto semanal que se recuperaría al volver justo al umbral. Es una estimación, no una previsión.
  // La rotación no tiene dato de coste: se mide en bajas de más por semana.
  function gap(key, m, weeks) {
    const gross = m.revenue - m.cost;
    if (key === 'margin') return { money: (billGap(m) * m.hours) / weeks }; // cuadra con la subida de tarifa que muestra el diagnóstico
    if (key === 'attrition') return { money: null, excess: (m.exits - LIMIT.attrition * m.start) / weeks };
    if (gross <= 0 || !m.end) return { money: null };
    if (key === 'fill') return { money: ((LIMIT.fill * m.requested - m.end) * gross) / m.end / weeks };
    return { money: (((1 + LIMIT.volume) * m.opening - m.assigned) * gross) / m.end };
  }

  // Alertas de un worksite. siteRows: todas sus semanas; weeks: semanas del periodo elegido.
  function siteAlerts(siteRows, total, weeks) {
    const last = (n) => metrics(siteRows.filter((r) => r.week >= total - n));
    const now = last(weeks), vol = last(VOLUME_WEEKS), byWeek = groupBy(siteRows, (r) => r.week);
    const hits = RULES.map((rule) => {
      const m = rule.key === 'volume' ? vol : now;
      if (!breaks(rule, m[rule.key])) return null;
      return { ...rule, value: m[rule.key], m, ...gap(rule.key, m, weeks), weeksOut: rule.key === 'volume' ? null : byWeek.filter((w) => breaks(rule, w[rule.key])).length };
    }).filter(Boolean);
    const known = hits.filter((h) => h.money != null).map((h) => h.money);
    const money = known.length ? Math.max(...known) : null, excess = hits.find((h) => h.excess != null)?.excess ?? null;
    // Orden: primero por dinero; lo que no se puede poner en dinero, detrás y por bajas de más
    return { hits: hits.sort((a, b) => (b.money ?? -1) - (a.money ?? -1)), money, excess, rank: !hits.length ? null : money ?? -1e6 + (excess ?? 0) };
  }

  // Tarifa por hora necesaria para llegar al umbral de margen con el salario actual
  const neededBill = (m) => (m.wage * BURDEN) / (1 - LIMIT.margin);

  const billGap = (m) => neededBill(m) - m.bill;
  // Personas que faltan hoy para volver al umbral de fill rate
  const peopleToFill = (m) => Math.max(0, Math.ceil(LIMIT.fill * m.demand - m.assigned - 1e-9));

  // Última semana cerrada frente a la media de las 4 anteriores
  function lastWeek(rows, total) {
    const wk = Array.from({ length: 5 }, (_, i) => metrics(rows.filter((r) => r.week === total - 1 - i)));
    return ['unfilled', 'applied', 'hires', 'exits'].map((key) => {
      const avg = wk.slice(1).reduce((a, m) => a + m[key], 0) / 4;
      return { key, value: wk[0][key], avg, change: avg ? wk[0][key] / avg - 1 : null };
    });
  }
  root.METRICS = { metrics, groupBy, siteAlerts, neededBill, billGap, peopleToFill, lastWeek, RULES, LIMIT, VOLUME_WEEKS };
})(globalThis);
