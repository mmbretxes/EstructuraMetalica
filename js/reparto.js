/* Reparto de barras: panel, vista previa y punto de inicio con el ratón */
'use strict';
let rep = null; // {ids, main, inv, ini, paso, art, perp} con ini y paso como texto
const ultRep = { paso: '0,6', art: false, perp: true };

function empezarReparto(main) {
  const ids = M.barras.filter(b => sel.barras.has(b.id) && !esTirante(b.sec)).map(b => b.id);
  if (piezasSel().filter(p => !esTirante(p.sec)).length < 3) return pista('Para repartir barras, selecciona antes al menos tres barras que estén en un mismo plano.', true);
  main = ids.includes(main) ? M.pieza(main).id : piezasSel().filter(p => !esTirante(p.sec)).reduce((a, b) => M.largo(b) > M.largo(a) + TOL ? b : a).id;
  rep = { ids, main, inv: false, ini: '0', ...ultRep }; usar('reparto');
}
function calcularReparto() {
  const paso = num(rep.paso), ini = num(rep.ini);
  if (!(paso > 0)) throw new Error('Escribe un intereje mayor que cero.');
  if (!(ini >= 0)) throw new Error('Escribe una distancia al inicio igual o mayor que cero.');
  return M.reparto(rep.ids, rep.main, rep.inv, ini, paso);
}
function panelReparto() {
  if (rep.ids.some(i => !M.barra(i))) return usar('sel');
  const e = M.lineaPrincipal(rep.ids, rep.main).extremos.map(p => { const n = M.nudoEn(p); return n ? 'N' + n.id : 'extremo'; });
  $('#pSel').innerHTML = `<h2>Reparto de barras</h2><p class="sv">Pincha en la barra principal el punto donde empieza el reparto, o escríbelo aquí.</p>` +
    campo('Barra principal', `<select data-r="main">${opc(M.piezas().filter(p => rep.ids.includes(p.id)).map(p => [p.id, `B${p.id} (${fix(M.largo(p))} m)`]), rep.main)}</select>`) +
    campo('Medir desde', `<select data-r="inv">${opc([['', e[0]], ['1', e[1]]], rep.inv ? '1' : '')}</select>`) +
    campo('Inicio a (m)', `<input data-r="ini" inputmode="decimal" value="${esc(rep.ini)}">`) + campo('Intereje (m)', `<input data-r="paso" inputmode="decimal" value="${esc(rep.paso)}">`) +
    campo('Extremos', `<select data-r="art">${opc([['', 'Empotrados'], ['1', 'Articulados']], rep.art ? '1' : '')}</select>`) +
    `<label><input type="checkbox" data-r="perp"${rep.perp ? ' checked' : ''}>Canto perpendicular al plano</label>
    <div id="resRep" role="status"></div><div class="acc"><button class="pri" data-rep="crear">Crear barras</button><button data-rep="cancelar">Cancelar</button></div>
    <p class="sv" style="margin-top:8px">Llevarán la sección elegida en el panel de abajo.</p>`;
  previoReparto();
}
function previoReparto() {
  const d = $('#resRep'), b = $('[data-rep=crear]'); if (!d) return;
  try {
    const r = calcularReparto(), n = r.sitios.length, l = r.sitios.map(s => s.largo), a = Math.min(...l), z = Math.max(...l);
    vis.reparto = r; b.disabled = !n;
    d.innerHTML = `<p style="margin-top:8px"><b>${n ? cuenta(n, 'barra', 'barras') : 'No cabe ninguna barra'}</b>${n ? ` de ${z - a < 0.005 ? fix(z) : `${fix(a)} a ${fix(z)}`} m. Desde la última posición hasta el final quedan ${fix(r.sobrante)} m.` : ' con estos datos.'}${r.existentes ? ` ${cuenta(r.existentes, 'posición coincide', 'posiciones coinciden')} con barras que ya existen.` : ''}${r.sinApoyo ? ` En ${cuenta(r.sinApoyo, 'posición', 'posiciones')} no hay otra barra enfrente.` : ''}</p>`;
  } catch (e) { vis.reparto = null; b.disabled = true; d.innerHTML = `<p class="err" style="margin-top:8px">${esc(e.message)}</p>`; }
  vis.pedir();
}
function crearReparto() {
  let r; try { r = calcularReparto(); } catch { return; } if (!r.sitios.length) return;
  const s = hacer(() => M.crearReparto(r, activa(), rep.art, rep.perp)); if (!s) return;
  Object.assign(ultRep, { paso: rep.paso, art: rep.art, perp: rep.perp });
  sel.nudos.clear(); sel.barras = new Set(s); usar('sel');
}
$('#pSel').addEventListener('input', e => {
  const k = e.target.dataset.r; if (!k) return; const v = e.target.value;
  if (k === 'perp') rep.perp = e.target.checked; else if (k === 'main') { rep.main = +v; rep.inv = false; } else if (k === 'inv' || k === 'art') rep[k] = !!v; else rep[k] = v;
  if (k === 'main') { panelReparto(); $('[data-r=main]').focus(); } else previoReparto();
});
$('#pSel').addEventListener('click', e => { const a = e.target.dataset.rep; if (a === 'crear') crearReparto(); else if (a === 'cancelar') usar('sel'); });
$('#pSel').addEventListener('keydown', e => { if (!e.target.dataset.r) return; if (e.key === 'Escape') usar('sel'); else if (e.key === 'Enter') { e.preventDefault(); crearReparto(); } });
$('#bReparto').onclick = () => empezarReparto();

/* Punto señalado sobre una de las barras del reparto: {b, d (distancia al origen), p} */
function puntoReparto(x, y) {
  const n = vis.nudoBajo(x, y), tr = vis.barraBajo(x, y, true, rep.ids); if (!tr) return null; const b = M.pieza(tr.id);
  const l = M.lineaPrincipal(rep.ids, b.id, b.id === rep.main && rep.inv), a = M.pos(b.i), s = paso(); let d;
  if (n && (n.id === b.i || n.id === b.j)) d = V.dot(V.sub(M.pos(n.id), l.o), l.u);
  else { const t = vis.puntoEnBarra(b, x, y); if (t === null) return null; d = V.dot(V.sub(V.add(a, V.mul(V.sub(M.pos(b.j), a), t)), l.o), l.u); if (s) d = Math.round(d / s) * s; }
  d = Math.max(0, Math.min(l.L, d)); return { b, d, p: V.add(l.o, V.mul(l.u, d)) };
}
function apuntarReparto(x, y) { const q = puntoReparto(x, y); vis.previo = q ? { tipo: 'barra', p: q.p } : null; $('#cursor').textContent = q ? `B${q.b.id}   inicio a ${fix(q.d)} m` : ''; vis.pedir(); }
function pincharReparto(x, y) {
  const q = puntoReparto(x, y); if (!q) return pista('Pincha sobre una de las barras seleccionadas.', true);
  if (q.b.id !== rep.main) { rep.main = q.b.id; rep.inv = false; } rep.ini = fmt(q.d); panelReparto();
}
