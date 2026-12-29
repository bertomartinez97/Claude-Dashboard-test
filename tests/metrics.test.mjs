// Alertas: dinero en juego, orden y persistencia, con los datos de ejemplo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../web/datos.js';
import '../web/metrics.js';

const lee = (f) => DATOS.leerTabla(f, readFileSync(new URL(`../data/${f}.csv`, import.meta.url), 'utf8'));
const D = DATOS.construir(lee('worksites'), lee('semanal'));
const { siteAlerts, metrics, groupBy, lastWeek, neededBill, billGap, peopleToFill } = METRICS;
const de = (id) => D.rows.filter((r) => r.ws === id);
const alertas = (sem) => D.worksites.map((w) => ({ name: w.name, ...siteAlerts(de(w.id), D.WEEKS, sem) })).filter((a) => a.hits.length).sort((a, b) => b.rank - a.rank);
const cerca = (a, b, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${a} no es ${b}`);
const ORDEN = ['Planta Wexcombe', 'Hub Gannet Bay', 'Centro Jasper Cross', 'Hub Pinegrove Junction'];

const ESPERADO = { 4: [6490, 4732], 13: [6207, 4201], 26: [5997, 3829], 52: [5923, 3535] };
for (const [sem, [margen, fill]] of Object.entries(ESPERADO)) {
  test(`alertas con ${sem} semanas`, () => {
    const a = alertas(+sem);
    assert.deepEqual(a.map((x) => x.name), ORDEN);
    cerca(a[0].money, margen); cerca(a[1].money, fill);
    cerca(a[2].money, 2476); // el volumen no depende del periodo
    assert.equal(a[3].money, null); // la rotación no se pone en dinero
    assert.ok(a[3].excess > 0);
  });
}
test('semanas fuera de umbral', () => assert.deepEqual(alertas(13).map((a) => a.hits[0].weeksOut), [52, 52, null, 45]));
test('volver al umbral de margen con la tarifa necesaria da justo el 12 %', () => {
  const m = metrics(de(22)), nuevo = neededBill(m) * m.hours;
  cerca((nuevo - m.cost) / nuevo, 0.12, 1e-9);
});
test('con varias alertas se usa el importe mayor, no la suma', () => {
  const filas = de(22).map((r) => ({ ...r, requested: r.requested * 2 })), a = siteAlerts(filas, D.WEEKS, 13);
  const importes = a.hits.map((h) => h.money).filter((v) => v != null);
  assert.ok(importes.length >= 2);
  assert.equal(a.money, Math.max(...importes));
});
test('las personas sin cubrir por manager suman el total', () => {
  const t = metrics(D.rows).unfilled;
  assert.equal(t, 195);
  assert.equal(groupBy(D.rows, (r) => D.worksites[r.ws].manager).reduce((a, g) => a + g.unfilled, 0), t);
});
test('última semana frente a la media de las 4 anteriores', () => assert.deepEqual(lastWeek(D.rows, D.WEEKS).map((x) => x.value), [195, 413, 156, 139]));
test('cifras del diagnóstico: tarifa/salario, subida de tarifa, personas y pedidos', () => {
  const trece = (id) => metrics(de(id).filter((r) => r.week >= D.WEEKS - 13));
  const id = (n) => D.worksites.find((w) => w.name === n).id;
  const wex = trece(id('Planta Wexcombe')), gan = trece(id('Hub Gannet Bay')), jas = trece(id('Centro Jasper Cross'));
  cerca(wex.billRatio, 1.23, 0.005); cerca(billGap(wex), 1.7, 0.005);
  assert.deepEqual([gan.firstDemand, gan.demand, gan.firstAssigned, gan.assigned, peopleToFill(gan)], [113, 158, 82, 115, 20]);
  assert.ok((gan.assigned + 20) / gan.demand >= 0.85 && (gan.assigned + 19) / gan.demand < 0.85);
  assert.equal(peopleToFill(jas), 0);
  cerca(jas.demandChange, 34 / 47 - 1, 1e-9);
});
test('el importe de margen es la subida de tarifa por las horas semanales', () => {
  const w = de(22).filter((r) => r.week >= D.WEEKS - 13), m = metrics(w);
  cerca(siteAlerts(de(22), D.WEEKS, 13).money, (billGap(m) * m.hours) / 13, 1e-6);
});
