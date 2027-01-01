/* Interfaz: cómo se une cada extremo de barra, desde la barra, desde el nudo y con el botón derecho */
'use strict';
/* Extremos de barras completas que acaban en esos nudos, sin tirantes ni pantallas: [{ z, b, lado, n, hor }]. hor: metal que llega ahí a hormigón */
function finalesEn(m, ids) {
  const S = new Set(ids), H = new Map([...S].map(id => { const q = naceEnHormigon(m, id); return [id, new Set(q ? q.met.map(b => b.pz) : [])]; })), l = [];
  for (const z of m.piezas()) if (!esTirante(z.sec) && !esPantalla(z.sec)) for (const lado of [0, 1]) { const n = lado ? z.j : z.i; if (S.has(n)) l.push({ z, b: z.bs[lado ? z.bs.length - 1 : 0], lado, n, hor: H.get(n).has(z.pz) }); }
  return l;
}
const valExt = q => tipoExtremo(q.lado ? q.b.rj : q.b.ri);
const opcExt = hor => [[0, hor ? 'Empotrado, con placa de anclaje' : 'Empotrado'], [1, 'Rótula'], [2, 'Deslizante']];
/* Hacia dónde puede deslizar: a lo largo de la barra, en X, en Y, en todo el plano, a lo largo de la viga o el muro en que nace, o con un rumbo cualquiera */
function opcDir(m, q) {
  const o = [...(_tumbada(m, q.b) ? [['l', 'A lo largo de la barra']] : []), ['t', 'En todo el plano horizontal'], ['0', 'En X'], ['90', 'En Y']], s = q.hor && naceEnHormigon(m, q.n), b = s && m.barra(s.b);
  if (b) { const v = esPantalla(b.sec) ? (w => w && w.u)(pantallas(m).find(w => w.z.pz === b.pz)) : V.sub(m.pos(b.j), m.pos(b.i)); if (v && Math.hypot(v[0], v[1]) > 0.05) { const a = _dirExt(Math.atan2(v[1], v[0]) / _rad), k = o.findIndex(x => x[0] === String(a)), t = `A lo largo de ${m.nombreBarra(b.id)}`; if (k >= 0) o[k][1] += ` (a lo largo de ${m.nombreBarra(b.id)})`; else o.push([String(a), t]); } }
  return o;
}
/* Selección de un grupo de extremos; k: identificador del grupo */
function campoExt(t, k, l) {
  const v = comun(l, valExt), hor = l.every(q => q.hor); let h = campo(t, `<select data-ext="${k}" data-k="xt${k}">${v === null ? '<option value="">Varios</option>' : ''}${opc(opcExt(hor), v === null ? '' : v)}</select>`); if (v !== 2) return h;
  const d = comun(l, q => String(dirExtremo(M, q.b, q.lado))), o = opcDir(M, l[0]).filter(([c]) => c !== 'l' || l.every(q => _tumbada(M, q.b))), otro = d !== null && !o.some(([c]) => c === d);
  h += campo('Se mueve', `<select data-extd="${k}" data-k="xd${k}">${d === null ? '<option value="" selected>Varios</option>' : ''}${opc(o, d)}<option value="r"${otro ? ' selected' : ''}>Con otro rumbo…</option></select>`); if (otro) h += campo('Rumbo (°)', `<input data-extr="${k}" data-k="xr${k}" inputmode="decimal" value="${fmt(+d)}">`); return h;
}
let gruposExt = new Map(); // los extremos de cada selección que se ve en el panel
const grupoExt = (t, l, id = 'g' + gruposExt.size) => { gruposExt.set(id, l); return campoExt(t, id, l); };
/* En una o varias barras: su inicio y su final */
function panelExtremosBarra(bs) {
  const l = finalesEn(M, bs.flatMap(z => [z.i, z.j])).filter(q => bs.some(z => z.pz === q.z.pz)), uno = bs.length === 1; if (!l.length) return '';
  return [0, 1].map(k => { const g = l.filter(q => q.lado === k); return grupoExt(uno ? `En N${k ? bs[0].j : bs[0].i}` : k ? 'En su final' : 'En su inicio', g); }).join('') + notaExt(l);
}
/* En uno o varios nudos: el metal que llega a hormigón, a la vista; las demás barras, plegadas */
function panelExtremosNudo(ns) {
  const l = finalesEn(M, ns.map(n => n.id)), H = l.filter(q => q.hor), O = l.filter(q => !q.hor), uno = ns.length === 1, nom = q => `B${q.z.id}`; let h = '';
  if (H.length) h += `<h3>${uno ? 'Apoyo en el hormigón' : 'Apoyo del metal en el hormigón'}</h3>` + (uno ? H.map(q => grupoExt(nom(q), [q])).join('') : grupoExt(cuenta(H.length, 'barra', 'barras'), H)) + notaExt(H);
  if (O.length) h += `<details id="extOtros"${extAbierto ? ' open' : ''}><summary>${uno ? (O.length === 1 ? `Cómo se une ${nom(O[0])}` : `Cómo se unen sus ${O.length} barras`) : `Cómo se unen ${H.length ? 'las demás' : 'sus'} barras`}</summary>${uno ? O.map(q => grupoExt(nom(q), [q])).join('') : grupoExt(cuenta(O.length, 'extremo', 'extremos'), O)}${notaExt(O)}</details>`;
  return h;
}
let extAbierto = false;
const notaExt = l => l.some(q => valExt(q) === 2) ? '<p class="sv">Deslizante: aguanta en vertical, no transmite momentos y se mueve en horizontal sin rozamiento.</p>' : '';
/* La barra se busca al cambiarla: tras deshacer, la que había al dibujar el panel ya no es la del modelo */
function cambiarExt(l, v) { hacer(() => l.forEach(q => { const b = M.barra(q.b.id); if (b) b[q.lado ? 'rj' : 'ri'] = v; })); }
function cambiarDir(l, d) { hacer(() => l.forEach(q => { const b = M.barra(q.b.id); if (b) ponerExtremo(b, q.lado, { d }); })); }
/* Rumbo con el que empieza «Con otro rumbo…»: uno que no esté ya en la lista */
const rumboLibre = l => { const o = opcDir(M, l[0]).map(c => c[0]); return [45, 30, 60, 15].find(a => !o.includes(String(a))); };
/* Para el menú del botón derecho */
function menuExtremos(l, titulo) {
  if (!l.length) return []; const v = comun(l, valExt), hor = l.every(q => q.hor);
  return [{ sep: 1 }, { titulo }, ...opcExt(hor).map(([k, t]) => ({ t, on: v === k, f: () => cambiarExt(l, k) }))];
}
addEventListener('DOMContentLoaded', () => {
  $('#pSel').addEventListener('change', e => {
    const { ext, extd, extr } = e.target.dataset, v = e.target.value, l = gruposExt.get(ext || extd || extr); if (!l || v === '') return;
    if (ext) cambiarExt(l, +v); else if (extd) cambiarDir(l, v === 'r' ? rumboLibre(l) : v === 'l' || v === 't' ? v : +v); else { const x = num(v); if (Number.isNaN(x) || Math.abs(x) > 360) { e.target.classList.add('mal'); pista('Escribe un ángulo entre −360 y 360 grados.', true); } else cambiarDir(l, x); }
  });
  $('#pSel').addEventListener('toggle', e => { if (e.target.id === 'extOtros') extAbierto = e.target.open; }, true);
});
