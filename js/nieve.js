/* Nieve según CTE DB SE-AE 3.5 y anejo E: qn = µ · sk, por m² de proyección horizontal.
   Incluye la distribución asimétrica (3.5.3.4). No incluye acumulaciones en limahoyas ni cambios de nivel: se avisa de ellas. */
'use strict';

/* Tabla E.2: altitud y sk (kN/m²) en las zonas de clima invernal 1 a 7; null = fuera de tabla */
const TE2 = [
  [0, 0.3, 0.4, 0.2, 0.2, 0.2, 0.2, 0.2], [200, 0.5, 0.5, 0.2, 0.2, 0.3, 0.2, 0.2], [400, 0.6, 0.6, 0.2, 0.3, 0.4, 0.2, 0.2], [500, 0.7, 0.7, 0.3, 0.4, 0.4, 0.3, 0.2], [600, 0.9, 0.9, 0.3, 0.5, 0.5, 0.4, 0.2],
  [700, 1, 1, 0.4, 0.6, 0.6, 0.5, 0.2], [800, 1.2, 1.1, 0.5, 0.8, 0.7, 0.7, 0.2], [900, 1.4, 1.3, 0.6, 1, 0.8, 0.9, 0.2], [1000, 1.7, 1.5, 0.7, 1.2, 0.9, 1.2, 0.2], [1200, 2.3, 2, 1.1, 1.9, 1.3, 2, 0.2],
  [1400, 3.2, 2.6, 1.7, 3, 1.8, 3.3, 0.2], [1600, 4.3, 3.5, 2.6, 4.6, 2.5, 5.5, 0.2], [1800, null, 4.6, 4, null, null, 9.3, 0.2], [2200, null, 8, null, null, null, null, null],
];
const EXPOS_NIEVE = { normal: ['Normal', 1], protegida: ['Protegida del viento (−20 %)', 0.8], expuesta: ['Fuertemente expuesta (+20 %)', 1.2] };
const TIPOS_NIEVE = { libre: 'Desliza libremente', retenida: 'Con impedimento (peto, retenedor)', no: 'No recibe nieve' };
const NIEVE_INICIAL = () => ({ zona: '1', alt: 0, sk: null, expo: 'normal', asim: 1, tipos: {} });

function skNieve(zona, alt) {
  const T = TE2.map(f => [f[0], f[+zona]]).filter(f => f[1] !== null), u = T[T.length - 1];
  if (!(alt >= 0)) throw new Error('Altitud: escribe un número de metros igual o mayor que cero.');
  if (alt > u[0]) throw new Error(`La tabla E.2 no llega a ${fmtNum(alt)} m en la zona ${zona} (máximo ${u[0]} m). Elige «Valor propio» y usa el de la ordenanza municipal o datos del lugar.`);
  return _interp(T, alt)[0];
}
/* Coeficiente de forma, 3.5.3.2 */
const muNieve = (inc, retenida) => retenida || inc <= 30 ? 1 : inc >= 60 ? 0 : (60 - inc) / 30;

/* Cubiertas con su tipo detectado, y limahoyas entre ellas */
function datosNieve(m, P) {
  const pl = datosViento(m, VIENTO_INICIAL()).pl, techo = pl.filter(q => q.auto !== 'no' && q.auto !== 'fachada'), limas = [];
  const lados = q => q.G.P.map((a, i) => [a, q.G.P[(i + 1) % q.G.P.length]]), enBorde = (q, p) => lados(q).some(([a, b]) => { const d = V.sub(b, a), t = Math.max(0, Math.min(1, V.dot(V.sub(p, a), d) / V.dot(d, d))); return V.len(V.sub(p, V.add(a, V.mul(d, t)))) < 0.01; });
  techo.forEach((a, i) => techo.slice(i + 1).forEach(b => { if (a.inc < 0.5 || b.inc < 0.5) return; for (const [x, y, q] of [...lados(a).map(l => [...l, b]), ...lados(b).map(l => [...l, a])]) { const c = V.mul(V.add(x, y), 0.5); if (enBorde(q, c) && a.cen[2] > c[2] + 0.01 && b.cen[2] > c[2] + 0.01) { limas.push([a, b]); return; } } }));
  const enLima = new Set(limas.flat());
  for (const q of pl) { q.autoN = !techo.includes(q) ? 'no' : enLima.has(q) ? 'retenida' : 'libre'; q.tipoN = P.tipos[q.p.id] in TIPOS_NIEVE ? P.tipos[q.p.id] : q.autoN; q.mu = q.tipoN === 'no' ? 0 : muNieve(q.inc, q.tipoN === 'retenida'); }
  return { pl, limas };
}
/* casos: [{nombre, cargas: [{plano, q, nota}]}] */
function calcularNieve(m, P) {
  if (!m.planos.length) throw new Error('Define antes los planos de carga de las cubiertas.');
  const sk = P.sk === null ? skNieve(P.zona, P.alt) : P.sk; if (!(sk > 0)) throw new Error('Valor de nieve: escribe un número mayor que cero, en kN/m².');
  const D = datosNieve(m, P), fe = EXPOS_NIEVE[P.expo][1], R = D.pl.filter(q => q.tipoN !== 'no'), dec = v => v.toFixed(2).replace('.', ','), avisos = [];
  if (!R.length) throw new Error('Ningún plano de carga es una cubierta que reciba nieve.');
  const pon = (nombre, f) => ({ nombre, cargas: R.map(q => { const k = f(q); return { plano: q.p.id, mitad: k < 1, q: _red(q.mu * k * sk * fe, 1e3), nota: `sk ${dec(sk)} · µ ${dec(q.mu * k)}${k < 1 ? ' (mitad, asimétrica)' : ''}${fe !== 1 ? ` · exposición ${dec(fe)}` : ''}` }; }).filter(c => c.q > 5e-4) });
  const casos = [pon('Nieve', () => 1)];
  if (P.asim) { // se reduce a la mitad cada lado de las cubiertas con faldones opuestos
    const I = R.filter(q => q.inc > 0.5 && q.mu > 0), op = (a, b) => a.u[0] * b.u[0] + a.u[1] * b.u[1], hechos = [];
    for (const q of I) if (I.some(r => op(q, r) < -0.7071) && !hechos.some(h => op(q, h) > 0.9659)) { hechos.push(q); const g = I.filter(r => op(q, r) > 0.9659); casos.push(pon(`Nieve, mitad en ${g.length === 1 ? `«${q.p.nombre}»` : `${g.length} faldones como «${q.p.nombre}»`}`, r => g.includes(r) ? 0.5 : 1)); }
  }
  if (D.limas.length) avisos.push(`Hay limahoya entre ${D.limas.map(([a, b]) => `«${a.p.nombre}» y «${b.p.nombre}»`).join(', ')}. En una franja de 2 m a cada lado el coeficiente es mayor que 1 (art. 3.5.3) y no está incluido: añádelo con un plano de carga para esa franja.`);
  if (R.some(q => q.tipoN === 'libre' && q.mu < 1)) avisos.push('Hay faldones de más de 30° que descargan nieve. Si debajo tienen una limahoya o una cubierta más baja, la acumulación (art. 3.5.4) no está incluida.');
  const alta = P.alt > 1000; if (alta) avisos.push('Por encima de 1.000 m, en los voladizos hay que añadir la carga lineal de hielo del borde (art. 3.5.1.4). No está incluida.');
  return { D, sk, fe, casos: casos.filter(c => c.cargas.length), avisos, tipo: alta ? 'nieveA' : 'nieve' };
}
function aplicarNieve(m, P, sustituir) {
  const r = calcularNieve(m, P), es = h => h.tipo === 'nieve' || h.tipo === 'nieveA';
  if (sustituir) { const f = new Set(m.hip.filter(es).map(h => h.id)); m.hip = m.hip.filter(h => !f.has(h.id)); m.cargas = m.cargas.filter(c => !f.has(c.hip)); }
  let id = m.hip.reduce((s, h) => Math.max(s, h.id), 0); const ids = [];
  for (const c of r.casos) { m.hip.push({ id: ++id, nombre: c.nombre.slice(0, 60), tipo: r.tipo, pp: 0 }); ids.push(id); for (const q of c.cargas) m.cargas.push({ id: m._idCarga(), hip: id, t: 'sup', plano: q.plano, q: q.q, dir: { t: 'Z-' }, ref: 'planta', nota: q.nota }); }
  m.nieve = JSON.parse(JSON.stringify(P)); return ids;
}
function validarNieve(v) {
  if (!v) return null; const o = NIEVE_INICIAL(); if (+v.zona >= 1 && +v.zona <= 7) o.zona = String(+v.zona | 0); if (v.alt >= 0 && Number.isFinite(v.alt)) o.alt = v.alt; if (Number.isFinite(v.sk) && v.sk > 0) o.sk = v.sk; if (v.expo in EXPOS_NIEVE) o.expo = v.expo; o.asim = v.asim ? 1 : 0;
  for (const k in v.tipos || {}) if (v.tipos[k] in TIPOS_NIEVE) o.tipos[k] = v.tipos[k]; return o;
}
