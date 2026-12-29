// Rompe los datos a propósito y verifica que las comprobaciones lo detectan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { comprobar } from '../scripts/checks.mjs';
import { urlCsv } from '../scripts/sheet.mjs';

const lee = (f) => readFileSync(new URL(`../data/${f}.csv`, import.meta.url), 'utf8');
const W = lee('worksites'), S = lee('semanal');
const lineas = S.trimEnd().split(/\r?\n/), cab = lineas[0].split(',');
const celda = (fila, col, valor) => lineas.map((l, i) => { if (i !== fila - 1) return l; const c = l.split(','); c[cab.indexOf(col)] = valor; return c.join(','); }).join('\n');
const falla = (nombre, semanal, patron, sitios = W) => test(nombre, () => { const { errores } = comprobar(sitios, semanal); assert.ok(errores.some((e) => patron.test(e)), `Errores: ${errores.slice(0, 3).join(' | ') || 'ninguno'}`); });

test('los datos de ejemplo pasan', () => assert.deepEqual(comprobar(W, S).errores, []));
test('acepta la coma decimal', () => {
  const conComa = lineas.map((l, i) => (i ? l.replace(/(\d+)\.(\d+)/g, '"$1,$2"') : l)).join('\n');
  assert.equal(comprobar(W, conComa).resumen, comprobar(W, S).resumen);
});
falla('columna renombrada', S.replace('tarifa', 'tarifa_hora'), /falta la columna tarifa/);
falla('texto en un número', celda(5, 'horas', 'pendiente'), /fila 5: horas/);
falla('celda vacía', celda(5, 'salario', ''), /fila 5: salario/);
falla('separador de miles', celda(5, 'horas', '1.234'), /fila 5: horas/);
falla('fecha en otro formato', celda(5, 'semana', '29/12/2025'), /fila 5: la semana/);
falla('asignados no cuadra', celda(5, 'asignados_final', '1'), /fila 5: asignados_final/);
falla('salario mayor que tarifa', celda(5, 'salario', '99'), /fila 5: el salario/);
falla('fila borrada', lineas.filter((_, i) => i !== 100).join('\n'), /faltan datos de/);
falla('fila duplicada', [...lineas, lineas[9]].join('\n'), /ya tiene datos/);
falla('worksite desconocido', celda(5, 'worksite_id', 'WS-99'), /WS-99 no está/);
falla('manager en dos regiones', S, /más de un valor en region/, W.replace('Noreste', 'Oeste'));
test('enlace de Sheet', () => {
  assert.equal(urlCsv('https://docs.google.com/spreadsheets/d/abc_1-2/edit?gid=77#gid=77', 'semanal'), 'https://docs.google.com/spreadsheets/d/abc_1-2/gviz/tq?tqx=out:csv&headers=1&sheet=semanal');
  assert.throws(() => urlCsv('https://drive.google.com/file/d/abc/view', 'semanal'));
});
