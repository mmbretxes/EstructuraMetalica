/* Extremos de las barras: cómo se une cada uno a su nudo. b.ri (inicio) y b.rj (final): 0 empotrado, 1 rótula, 2 deslizante.
   Rótula: transmite fuerzas y no momentos de flexión. Deslizante: además, se mueve en horizontal respecto a lo que lo sostiene, sin rozamiento.
   b.exi y b.exj guardan lo particular de cada extremo: { d, pl }
     d:  hacia dónde desliza. 'l', a lo largo de la barra; 't', en todo el plano horizontal; o un rumbo en grados (0 = X, 90 = Y). Sin él, 'l' en vigas y 't' en pilares
     pl: datos fijados en su placa de anclaje, si llega a hormigón (validarPlaca) */
'use strict';
const EXTREMOS = { 0: 'Empotrado', 1: 'Rótula', 2: 'Deslizante' };
const tipoExtremo = v => v === 2 ? 2 : v ? 1 : 0;
const extremoDe = (b, lado) => (lado ? b.exj : b.exi) || {};
const _dirExt = d => d === 'l' || d === 't' ? d : Number.isFinite(d) ? _red(((d % 180) + 180) % 180, 1e4) % 180 : null; // hacia un lado y hacia el contrario es lo mismo
function validarExtremo(x) {
  if (!x || typeof x !== 'object') return null; const d = _dirExt(x.d), pl = x.pl && typeof x.pl === 'object' ? validarPlacaHor(x.pl) : null; return d === null && !pl ? null : { ...(d === null ? {} : { d }), ...(pl ? { pl } : {}) };
}
/* Fija o quita un dato de un extremo */
function ponerExtremo(b, lado, q) { const k = lado ? 'exj' : 'exi', v = validarExtremo({ ...b[k], ...q }); if (v) b[k] = v; else delete b[k]; }
/* Lo particular de un extremo tras girar la barra con f (null si solo se desplaza). J: su placa, si tiene datos fijados */
function girarExtremo(x, f, J) {
  if (f && x.pl && J) x = { ...x, pl: girarPlaca(x.pl, f, J) }; if (!f || !Number.isFinite(x.d)) return { ...x }; const a = x.d * _rad, v = f([Math.cos(a), Math.sin(a), 0]); return Math.hypot(v[0], v[1]) < 0.9 ? { ...x, d: 't' } : { ...x, d: _dirExt(Math.atan2(v[1], v[0]) / _rad) };
}
/* Una barra más tumbada que de pie desliza a lo largo de sí misma */
const _tumbada = (m, b) => { const v = V.norm(V.sub(m.pos(b.j), m.pos(b.i))); return Math.hypot(v[0], v[1]) > 0.6; };
const dirExtremo = (m, b, lado) => { const d = extremoDe(b, lado).d ?? null, t = _tumbada(m, b); return d === null ? (t ? 'l' : 't') : d === 'l' && !t ? 't' : d; };
/* Direcciones horizontales, unitarias y en ejes globales, en que puede moverse ese extremo; vacío si no desliza */
function dirsDeslizante(m, b, lado) {
  if ((lado ? b.rj : b.ri) !== 2 || esTirante(b.sec)) return []; const d = dirExtremo(m, b, lado); if (d === 't') return [[1, 0, 0], [0, 1, 0]];
  if (d === 'l') { const v = V.sub(m.pos(b.j), m.pos(b.i)); return [V.norm([v[0], v[1], 0])]; } return [[Math.cos(d * _rad), Math.sin(d * _rad), 0].map(v => _red(v, 1e12))];
}
/* ¿Ese extremo se mueve hacia u (dirección global)? Entonces ni la barra sujeta ahí al nudo en esa dirección ni el nudo a ella */
const sueltaEn = (m, b, lado, u) => { const v = dirsDeslizante(m, b, lado); return v.length > 0 && Math.hypot(...v.map(d => V.dot(d, u))) > 0.5; };
const POR_DESL = 'desliza en ese extremo: necesita agujeros rasgados, y esa unión entre barras de acero todavía no se calcula';
/* Nombres para la interfaz */
function nombreDir(m, b, lado) { const d = dirExtremo(m, b, lado); return d === 'l' ? 'a lo largo de la barra' : d === 't' ? 'en todo el plano' : d === 0 ? 'en X' : d === 90 ? 'en Y' : `con rumbo ${String(d).replace('.', ',')}°`; }
const nombreExtremo = (m, b, lado) => { const t = tipoExtremo(lado ? b.rj : b.ri); return t === 2 ? `Deslizante, ${nombreDir(m, b, lado)}` : EXTREMOS[t]; };
