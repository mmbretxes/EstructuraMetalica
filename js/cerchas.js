/* Geometría de las cerchas. Coordenadas: s de 0 a 1 entre apoyos, y en metros sobre la línea de apoyos.
   Cada tipo genera {nodos: [[s, y]], barras: [[i, j, tipo, grupo, artI, artJ]]}; tipo: inf, sup, mon, dia */
'use strict';

/* Cercha con nudos enfrentados en los dos cordones. y(i): altura del cordón superior.
   dia 'sube': del cordón inferior hacia arriba y hacia el centro; 'baja': del superior hacia abajo y hacia el centro */
function _cordones(n, y, { dia, simetrica = true, montantes = true }) {
  const nodos = [], barras = [], b = [], t = []; let g = 0;
  for (let i = 0; i <= n; i++) { b.push(nodos.length); nodos.push([i / n, 0]); }
  for (let i = 0; i <= n; i++) { if (y(i) > 1e-9) { t.push(nodos.length); nodos.push([i / n, y(i)]); } else t.push(b[i]); }
  for (let i = 0; i < n; i++) barras.push([b[i], b[i + 1], 'inf', 'inf', 0, 0]);
  for (let i = 0; i < n; i++) barras.push([t[i], t[i + 1], 'sup', 'sup', 0, 0]);
  if (montantes) for (let i = 0; i <= n; i++) if (t[i] !== b[i]) barras.push([b[i], t[i], 'mon', 'm' + i, 1, 1]);
  const d = (i, k) => { // i: lado del apoyo, k: lado del centro
    if (t[i] === b[i] || t[k] === b[k]) return;
    if (dia === 'cruz') {
      const c = nodos.length, yi = y(i), yk = y(k), r = yi / (yi + yk); nodos.push([(i + (k - i) * r) / n, r * yk]);
      barras.push([b[i], c, 'dia', 'd' + ++g, 1, 0], [c, t[k], 'dia', 'd' + g, 0, 1], [t[i], c, 'dia', 'd' + ++g, 1, 0], [c, b[k], 'dia', 'd' + g, 0, 1]);
    } else barras.push(dia === 'sube' ? [b[i], t[k], 'dia', 'd' + ++g, 1, 1] : [t[i], b[k], 'dia', 'd' + ++g, 1, 1]);
  };
  if (dia) for (let i = 0; i < n; i++) if (simetrica && i >= n / 2) d(i + 1, i); else d(i, i + 1);
  return { nodos, barras };
}
const _aguas = (n, h, h0 = 0) => i => h0 + (h - h0) * Math.min(i, n - i) * 2 / n;

/* par: los tramos han de ser múltiplo; min: número mínimo. Sin «par», la forma es fija y no necesita paso */
const CERCHAS = {
  pratt:    { nombre: 'Pratt', par: 2, min: 2, gen: (n, h) => _cordones(n, () => h, { dia: 'baja' }), nota: 'Cordones paralelos. Con cargas hacia abajo, las diagonales trabajan a tracción.' },
  howe:     { nombre: 'Howe', par: 2, min: 2, gen: (n, h) => _cordones(n, () => h, { dia: 'sube' }), nota: 'Cordones paralelos. Con cargas hacia abajo, las diagonales trabajan a compresión.' },
  warren:   { nombre: 'Warren', par: 1, min: 2, gen: (n, h) => {
    const nodos = [], barras = []; for (let i = 0; i <= n; i++) nodos.push([i / n, 0]); for (let i = 0; i < n; i++) nodos.push([(i + 0.5) / n, h]);
    for (let i = 0; i < n; i++) barras.push([i, i + 1, 'inf', 'inf', 0, 0]); for (let i = 0; i < n - 1; i++) barras.push([n + 1 + i, n + 2 + i, 'sup', 'sup', 0, 0]);
    for (let i = 0; i < n; i++) barras.push([i, n + 1 + i, 'dia', 'd' + 2 * i, 1, 1], [n + 1 + i, i + 1, 'dia', 'd' + (2 * i + 1), 1, 1]);
    return { nodos, barras };
  }, nota: 'Solo diagonales, en zigzag.' },
  warrenM:  { nombre: 'Warren con montantes', par: 2, min: 2, gen: (n, h) => {
    const nodos = [], barras = []; for (let i = 0; i <= n; i++) nodos.push([i / n, 0]); for (let i = 1; i < n; i++) nodos.push([i / n, h]); const t = i => n + i;
    for (let i = 0; i < n; i++) barras.push([i, i + 1, 'inf', 'inf', 0, 0]); for (let i = 1; i < n - 1; i++) barras.push([t(i), t(i + 1), 'sup', 'sup', 0, 0]);
    for (let i = 1; i < n; i++) barras.push([i, t(i), 'mon', 'm' + i, 1, 1]); for (let i = 0; i < n; i++) barras.push(i % 2 ? [t(i), i + 1, 'dia', 'd' + i, 1, 1] : [i, t(i + 1), 'dia', 'd' + i, 1, 1]);
    return { nodos, barras };
  }, nota: 'Diagonales en zigzag y montantes que acortan los tramos de los cordones.' },
  cruz:     { nombre: 'Cruz de San Andrés', par: 1, min: 1, gen: (n, h) => _cordones(n, () => h, { dia: 'cruz', simetrica: false }), nota: 'Dos diagonales por recuadro, unidas en el cruce.' },
  vierendeel: { nombre: 'Vierendeel', par: 1, min: 2, rigida: true, gen: (n, h) => _cordones(n, () => h, {}), nota: 'Sin diagonales. Los nudos han de ser rígidos, así que los montantes van siempre empotrados.' },
  pratt2:   { nombre: 'Pratt a dos aguas', par: 2, min: 4, gen: (n, h) => _cordones(n, _aguas(n, h), { dia: 'sube' }), nota: 'Con cargas hacia abajo, las diagonales trabajan a tracción.' },
  howe2:    { nombre: 'Howe a dos aguas', par: 2, min: 4, gen: (n, h) => _cordones(n, _aguas(n, h), { dia: 'baja' }), nota: 'Con cargas hacia abajo, las diagonales trabajan a compresión.' },
  fink:     { nombre: 'Fink (en W)', gen: (n, h) => ({ nodos: [[0, 0], [1 / 3, 0], [2 / 3, 0], [1, 0], [0.25, h / 2], [0.5, h], [0.75, h / 2]],
    barras: [[0, 1, 'inf', 'inf', 0, 0], [1, 2, 'inf', 'inf', 0, 0], [2, 3, 'inf', 'inf', 0, 0], [0, 4, 'sup', 'sup', 0, 0], [4, 5, 'sup', 'sup', 0, 0], [5, 6, 'sup', 'sup', 0, 0], [6, 3, 'sup', 'sup', 0, 0], [4, 1, 'dia', 'd1', 1, 1], [1, 5, 'dia', 'd2', 1, 1], [5, 2, 'dia', 'd3', 1, 1], [2, 6, 'dia', 'd4', 1, 1]] }), nota: 'Tirante dividido en tres partes. Muy usada en cubiertas ligeras de madera.' },
  pendolon: { nombre: 'Pendolón y tornapuntas', gen: (n, h) => ({ nodos: [[0, 0], [0.5, 0], [1, 0], [0.25, h / 2], [0.5, h], [0.75, h / 2]],
    barras: [[0, 1, 'inf', 'inf', 0, 0], [1, 2, 'inf', 'inf', 0, 0], [0, 3, 'sup', 'sup', 0, 0], [3, 4, 'sup', 'sup', 0, 0], [4, 5, 'sup', 'sup', 0, 0], [5, 2, 'sup', 'sup', 0, 0], [1, 4, 'mon', 'm', 1, 1], [1, 3, 'dia', 'd1', 1, 1], [1, 5, 'dia', 'd2', 1, 1]] }), nota: 'La cercha tradicional de madera: pares, tirante, pendolón y dos tornapuntas.' },
  un_agua:  { nombre: 'A un agua', par: 1, min: 2, gen: (n, h) => _cordones(n, i => h * i / n, { dia: 'sube', simetrica: false }), nota: 'La altura es la del segundo apoyo. Para invertir la pendiente, elige los apoyos en el otro orden.' },
  trapecio: { nombre: 'Trapezoidal', par: 2, min: 2, h0: true, gen: (n, h, h0) => _cordones(n, _aguas(n, h, h0), { dia: 'baja' }), nota: 'A dos aguas con altura también en los apoyos.' },
  arco:     { nombre: 'Cordón superior curvo', par: 2, min: 4, gen: (n, h) => _cordones(n, i => 4 * h * i * (n - i) / (n * n), { dia: 'sube' }), nota: 'Los nudos superiores siguen una parábola. El cordón se forma con tramos rectos.' },
};

/* Número de tramos más próximo al paso pedido que admite el tipo */
function tramosCercha(tipo, L, paso) { const c = CERCHAS[tipo]; return c.par ? Math.max(c.min, c.par * Math.round(L / paso / c.par)) : 0; }

/* Cercha situada entre A y B. lado: giro en grados del canto alrededor de AB; 0 = hacia arriba */
function situarCercha(tipo, A, B, { h, h0, paso, lado }) {
  const c = CERCHAS[tipo], d = V.sub(B, A), L = V.len(d); if (L < 0.05) throw new Error('Los dos apoyos están en el mismo punto.');
  if (!(h > 0)) throw new Error('Escribe una altura mayor que cero.'); if (c.h0 && !(h0 > 0)) throw new Error('Escribe una altura en los apoyos mayor que cero.');
  if (c.par && !(paso > 0)) throw new Error('Escribe un paso mayor que cero.');
  const n = tramosCercha(tipo, L, paso); if (n > 200) throw new Error('Salen más de 200 tramos. Aumenta el paso.');
  const u = V.norm(d), up = Math.hypot(u[0], u[1]) < 1e-4 ? [1, 0, 0] : V.norm(V.sub([0, 0, 1], V.mul(u, u[2]))), v = rotar(up, u, lado), g = c.gen(n, h, h0);
  return { L, n, paso: n ? L / n : 0, barras: g.barras, puntos: g.nodos.map(([s, y], i) => s === 0 && y === 0 ? A : s === 1 && y === 0 ? B : V.add(A, V.add(V.mul(d, s), V.mul(v, y)))) };
}

/* Añade al modelo la cercha situada. secs: sección por tipo de barra. Devuelve los id creados */
function crearCercha(m, r, secs, art) {
  if (esTirante(secs.sup) || esTirante(secs.inf)) throw new Error('Los cordones no pueden ser tirantes. Ponles un perfil.');
  let B = r.barras;
  if (esTirante(secs.dia)) { // diagonales de una pieza, sin nudo en el cruce
    const g = new Map(), o = []; for (const b of B) { if (b[2] !== 'dia') { o.push(b); continue; } const a = g.get(b[3]); if (a) a[1] = b[1]; else { const c = [...b]; g.set(b[3], c); o.push(c); } } B = o;
  }
  const usa = new Set(B.flatMap(b => [b[0], b[1]])), ids = r.puntos.map((p, i) => usa.has(i) ? m.conectar(p).id : 0), pz = new Map(), out = [];
  // montantes con el canto en el plano de la cercha, y diagonales de un solo perfil todas hacia el mismo lado que los cordones
  const c = B.find(b => b[2] === 'inf' || b[2] === 'sup'), d0 = V.sub(r.puntos[c[1]], r.puntos[c[0]]), d = V.norm([d0[0], d0[1], 0]), N = V.cross([0, 0, 1], d), llano = v => Math.hypot(v[0], v[1]) < 1e-4, redondo = s => ['SHS', 'CHS', 'RED', 'PLE', 'circ'].includes(s.tipo);
  for (let [i, j, t, g, a1, a2] of B) {
    const s = secs[t], v = V.sub(r.puntos[j], r.puntos[i]); let giro = 0; if (llano(v) && !redondo(s)) giro = giroPara(r.puntos[i], r.puntos[j], V.cross(V.norm(v), N)); else if (t === 'dia' && V.dot(v, d) < -1e-6 && !s.doble && ['L', 'C', 'Z', ...FAM_U].includes(s.tipo)) [i, j, a1, a2] = [j, i, a2, a1];
    if (!pz.has(g)) pz.set(g, m.sp++); out.push(...m.tender(ids[i], ids[j], s, { pz: pz.get(g), giro, ri: art ? a1 : 0, rj: art ? a2 : 0 }));
  }
  return out;
}
