/* Copiar plano: panel, vista previa y elección del plano y del eje con el ratón */
'use strict';
let cop = null;
const ultCop = { op: 'mover', dx: '0', dy: '0', dz: '0', ang: '90', n: '1', dir: 'Z', unir: false, apoyos: true };
/* Con las barras y nudos elegidos: su plano, o el motivo por el que no lo definen */
function planoElegido() {
  const barras = new Set([...cop.sb].filter(i => M.barra(i))), nudos = new Set([...cop.sn].filter(i => M.nudo(i))); barras.forEach(i => { const b = M.barra(i); nudos.add(b.i); nudos.add(b.j); });
  const l = [...nudos], pl = M.planoDe(l); let sinPlano = '';
  if (!l.length) sinPlano = 'Pincha las barras del marco que quieras copiar, o rodéalas con una ventana.';
  else if (!pl) sinPlano = 'Lo elegido todavía no define un plano. Añade alguna barra en otra dirección.';
  else if (l.some(i => Math.abs(V.dot(V.sub(M.pos(i), pl.p), pl.n)) >= 2 * TOL)) sinPlano = 'Las barras elegidas no están todas en un mismo plano. Quita las que sobren.';
  return { pl, sinPlano, e: { barras, nudos } };
}
const EJES = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] }, NOMPLANO = { sel: 'Barras elegidas', XY: 'Horizontal (XY)', XZ: 'Alzado XZ', YZ: 'Alzado YZ', libre: 'Por tres nudos' };

function empezarCopia() {
  if (!M.nudos.length) return pista('Todavía no hay nada que copiar.', true);
  // por defecto se copian las barras elegidas, y el plano se deduce de ellas
  cop = { ...ultCop, tipo: 'sel', cota: '0', tres: [], eje: null, pick: 'parte', parte: true, sb: new Set(sel.barras), sn: new Set(sel.nudos) };
  if (cop.op === 'girar' && !calcularCopia().sinPlano) cop.pick = 'eje';
  usar('copia');
}
/* Reúne y valida los datos: plano, contenido, transformación y número de copias */
function calcularCopia() {
  let pl, e, sinPlano = '';
  if (cop.tipo === 'sel') { ({ pl, e, sinPlano } = planoElegido()); if (!sinPlano && !cop.parte) e = M.enPlano(pl); }
  else if (cop.tipo === 'libre') {
    cop.tres = cop.tres.filter(i => M.nudo(i)); if (cop.tres.length < 3) throw new Error(`Pincha tres nudos del plano (${cop.tres.length} de 3).`);
    pl = M.planoDe(cop.tres); if (!pl) throw new Error('Esos tres nudos están alineados. Pincha otros.');
  } else { const c = num(cop.cota), k = PLANOS[cop.tipo].n; if (Number.isNaN(c)) throw new Error('Escribe la posición del plano en metros.'); const p = [0, 0, 0], n = [0, 0, 0]; p[k] = c; n[k] = 1; pl = { p, n }; }
  const suyo = cop.tipo === 'sel'; if (!suyo) e = M.enPlano(pl); const total = new Set(suyo ? M.barras.map(b => b.id) : e.barras);
  if (cop.parte && !suyo) {
    e.barras = new Set([...e.barras].filter(i => cop.sb.has(i))); const n = new Set([...e.nudos].filter(i => cop.sn.has(i)));
    M.barras.forEach(b => { if (e.barras.has(b.id)) { n.add(b.i); n.add(b.j); } }); e.nudos = n;
  }
  const r = { total, sinPlano, pl, e, tr: null, eje: null, centro: null, n: 0, error: '' };
  try {
    if (sinPlano) throw new Error(sinPlano);
    if (cop.parte && !e.nudos.size) throw new Error('Elige qué copiar: pincha las barras del marco o rodéalas con una ventana.');
    if (!e.nudos.size) throw new Error('En ese plano no hay nudos ni barras. Pincha un nudo para llevarlo hasta él.');
    const n = num(cop.n); if (!Number.isInteger(n) || n < 1 || n > 100) throw new Error('El número de copias debe ser un entero entre 1 y 100.');
    if (n * e.barras.size > 5000) throw new Error('Son más de 5.000 barras. Reduce el número de copias.');
    if (cop.op === 'mover') {
      const v = [cop.dx, cop.dy, cop.dz].map(num); if (v.some(Number.isNaN)) throw new Error('Los desplazamientos deben ser números en metros.'); if (!v.some(Boolean)) throw new Error('Escribe el desplazamiento en X, Y o Z.');
      r.tr = TRANSF.desplazar(v);
    } else {
      const g = num(cop.ang); if (cop.eje && !(cop.eje.b ? M.barra(cop.eje.b) : M.nudo(cop.eje.n))) cop.eje = null;
      if (!cop.eje) throw new Error('Pincha la barra o el nudo respecto al que girar.');
      let o, d;
      if (cop.eje.b) { const p = M.pieza(cop.eje.b), a = M.pos(p.i), b = M.pos(p.j); o = a; d = V.norm(V.sub(b, a)); const m = d.reduce((x, y) => Math.abs(y) > Math.abs(x) + 1e-9 ? y : x); if (m < 0) d = V.mul(d, -1); r.eje = [a, b]; }
      else { o = M.pos(cop.eje.n); d = cop.dir === 'N' ? pl.n : EJES[cop.dir]; r.centro = o; const h = vis.tam[1] * 0.12 / vis.esc(vis.cam.dist); r.eje = [V.sub(o, V.mul(d, h)), V.add(o, V.mul(d, h))]; }
      if (Number.isNaN(g) || !g || Math.abs(g) > 360) throw new Error('Escribe un ángulo entre −360 y 360 grados, distinto de cero.');
      r.tr = TRANSF.girar(o, d, g);
    }
    r.n = n;
  } catch (x) { r.error = x.message; r.tr = null; }
  return r;
}
const tic = (k, t) => `<label class="op"><input type="checkbox" data-c="${k}"${cop[k] ? ' checked' : ''}>${t}</label>`;
const cEnt = (t, k) => campo(t, `<input data-c="${k}" inputmode="decimal" value="${esc(cop[k])}">`);
function panelCopia() {
  const suyo = cop.tipo === 'sel', orto = cop.tipo !== 'libre', g = cop.op === 'girar', pick = (k, t) => `<button type="button" data-pick="${k}" aria-pressed="${cop.pick === k}">${t}</button>`;
  $('#pSel').innerHTML = `<h2>Copiar plano</h2>` + campo('Plano', `<select data-c="tipo">${opc(Object.entries(NOMPLANO), cop.tipo)}</select>`) +
    (suyo ? '' : (orto ? cEnt(`${{ XY: 'Z', XZ: 'Y', YZ: 'X' }[cop.tipo]} (m)`, 'cota') : `<p>Nudos: ${cop.tres.map(i => 'N' + i).join(', ') || 'ninguno'}</p>`) + pick('plano', orto ? 'Elegir plano pinchando' : 'Elegir los tres nudos')) +
    campo('Copiar', `<select data-c="parte">${opc(suyo ? [['1', 'Solo las elegidas'], ['', 'Todo su plano']] : [['', 'Todo el plano'], ['1', 'Solo una parte']], cop.parte ? '1' : '')}</select>`) + (cop.parte || suyo ? pick('parte', 'Elegir barras del marco') : '') + `<div id="contCop"></div>
    <div class="seg" role="group" aria-label="Tipo de copia"><button type="button" data-op="mover" aria-pressed="${!g}">Desplazada</button><button type="button" data-op="girar" aria-pressed="${g}">Girada</button></div>` +
    (g ? `<p>Respecto a: <b>${cop.eje ? (cop.eje.b ? `barra ${M.barra(cop.eje.b) ? M.nombreBarra(cop.eje.b) : ''}` : `nudo N${cop.eje.n}`) : 'sin elegir'}</b></p>${pick('eje', 'Elegir barra o nudo de giro')}` +
      (cop.eje && cop.eje.n ? campo('Eje de giro', `<select data-c="dir">${opc([['Z', 'Vertical (Z)'], ['X', 'Paralelo a X'], ['Y', 'Paralelo a Y'], ['N', 'Perpendicular al plano']], cop.dir)}</select>`) : '') + cEnt('Ángulo (°)', 'ang')
      : `<div class="tres">${['X', 'Y', 'Z'].map(k => `<label>Δ${k} (m)<input data-c="d${k.toLowerCase()}" inputmode="decimal" value="${esc(cop['d' + k.toLowerCase()])}"></label>`).join('')}</div>`) +
    cEnt('N.º de copias', 'n') + tic('unir', 'Unir cada nudo con su copia') + tic('apoyos', 'Copiar también los apoyos') +
    `<div id="resCop" role="status"></div><div class="acc"><button class="pri" data-cop="crear">Crear copia</button><button data-cop="cancelar">Cancelar</button></div>`;
  previoCopia();
}
function previoCopia() {
  const d = $('#resCop'), b = $('[data-cop=crear]'), c = $('#contCop'); if (!d) return; let r = null, err = '';
  try { r = calcularCopia(); err = r.error; } catch (x) { err = x.message; }
  sel.nudos = r ? new Set(r.e.nudos) : new Set(cop.tipo === 'libre' ? cop.tres : []); sel.barras = r ? new Set(r.e.barras) : new Set();
  const ps = piezasSel(); c.innerHTML = r && r.e.nudos.size && !r.sinPlano ? `<p class="sv">Plano ${Math.abs(r.pl.n[2]) > 1 - 1e-6 ? 'horizontal' : Math.abs(r.pl.n[2]) < 1e-6 ? 'vertical' : 'inclinado'}. Se copian ${cuenta(ps.length, 'barra', 'barras')} y ${cuenta(r.e.nudos.size, 'nudo', 'nudos')}, marcados en naranja.</p>` : '';
  const L = [];
  if (r && r.tr) {
    const P = [...r.e.nudos].map(i => M.pos(i)); let ant = P;
    for (let k = 1; k <= r.n; k++) { const T = r.tr(k); for (const p of ps) L.push([T.punto(M.pos(p.i)), T.punto(M.pos(p.j))]); if (cop.unir) { const s = P.map(T.punto); s.forEach((q, i) => { if (V.len(V.sub(q, ant[i])) > TOL) L.push([ant[i], q]); }); ant = s; } }
  }
  vis.guia = r ? { lineas: L, eje: r.eje, centro: r.centro } : null; b.disabled = !!err;
  d.innerHTML = err ? `<p class="err" style="margin-top:8px">${esc(err)}</p>` : `<p class="sv" style="margin-top:8px">Lo que coincida con barras ya existentes no se repite${cop.op === 'girar' && cop.eje.b ? ', tampoco la barra de giro' : ''}.${cop.unir ? ' Las barras de unión llevarán la sección del panel de abajo.' : ''}</p>`;
  vis.refrescar(); tablas();
}
function crearCopia() {
  let r; try { r = calcularCopia(); } catch { return; } if (r.error) return;
  const x = hacer(() => M.copiarT(r.e.nudos, r.e.barras, r.tr, r.n, { unir: cop.unir, sec: cop.unir ? activa() : null, apoyos: cop.apoyos })); if (!x) return;
  for (const k in ultCop) ultCop[k] = cop[k];
  sel.nudos.clear(); sel.barras = new Set(x.ids); usar('sel');
  if (!x.ids.length) pista('La copia coincide con barras que ya existían: no se ha añadido ninguna.', true);
}
function ayudaCopia() { return (cop.pick === 'parte' ? 'Pincha las barras que quieras copiar, o rodéalas con una ventana. Si pinchas una ya elegida, se quita.' : cop.pick === 'eje' ? 'Pincha la barra o el nudo respecto al que girar.' : cop.tipo === 'libre' ? 'Pincha tres nudos que definan el plano.' : 'Pincha un nudo o una barra del plano que quieras copiar.') + ' Clic derecho o Esc para cancelar.'; }

$('#bCopia').onclick = empezarCopia;
$('#pSel').addEventListener('input', e => {
  const k = e.target.dataset.c; if (!k) return; cop[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  if (k === 'parte') { cop.parte = !!cop.parte; cop.pick = cop.parte || cop.tipo === 'sel' ? 'parte' : 'plano'; panelCopia(); ayuda(); return $('[data-c=parte]').focus(); }
  if (k !== 'tipo') return previoCopia();
  cop.parte = cop.tipo === 'sel'; cop.pick = cop.parte ? 'parte' : 'plano'; cop.sb = new Set(); cop.sn = new Set(); if (cop.tipo !== 'libre') cop.cota = '0'; panelCopia(); ayuda(); $('[data-c=tipo]').focus();
});
$('#pSel').addEventListener('click', e => {
  const d = e.target.dataset; if (herr !== 'copia') return;
  if (d.cop === 'crear') crearCopia(); else if (d.cop === 'cancelar') usar('sel');
  else if (d.pick) { cop.pick = d.pick; panelCopia(); ayuda(); } else if (d.op) { cop.op = d.op; cop.pick = d.op === 'girar' && sel.nudos.size ? 'eje' : cop.parte || cop.tipo === 'sel' ? 'parte' : 'plano'; panelCopia(); ayuda(); }
});
$('#pSel').addEventListener('keydown', e => { if (!e.target.dataset.c) return; if (e.key === 'Escape') usar('sel'); else if (e.key === 'Enter') { e.preventDefault(); crearCopia(); } });

/* Barras del plano elegido, para marcar solo una parte */
function barrasDelPlano() { try { return calcularCopia().total; } catch { return new Set(); } }
function ventanaCopia(v) { const t = barrasDelPlano(), e = vis.enVentana(v); e.barras.forEach(i => { if (t.has(i)) cop.sb.add(i); }); panelCopia(); }
function apuntarCopia(x, y) {
  if (cop.pick === 'parte') { const b = vis.barraBajo(x, y, true, [...barrasDelPlano()]); vis.previo = null; vis.resalte = b ? b.id : null; $('#cursor').textContent = b ? M.nombreBarra(b.id) : ''; return vis.pedir(); }
  const n = vis.nudoElegido(x, y), soloNudos = cop.pick === 'plano' && cop.tipo === 'libre', b = !n && !soloNudos && vis.barraBajo(x, y, true);
  vis.previo = n ? { tipo: 'nudo', p: M.pos(n.id) } : null; vis.resalte = b ? b.id : null; $('#cursor').textContent = n ? 'N' + n.id : b ? M.nombreBarra(b.id) : ''; vis.pedir();
}
function pincharCopia(x, y) {
  if (cop.pick === 'parte') {
    const b = vis.barraBajo(x, y, true, [...barrasDelPlano()]); if (!b) return pista('Ahí no hay ninguna barra que se pueda elegir.', true);
    const quitar = cop.sb.has(b.id); M.pieza(b.id).bs.forEach(t => { if (quitar) { cop.sb.delete(t.id); cop.sn.delete(t.i); cop.sn.delete(t.j); } else cop.sb.add(t.id); });
    $('#pista').classList.remove('err'); panelCopia(); return ayuda();
  }
  const n = vis.nudoElegido(x, y), b = !n && vis.barraBajo(x, y, true); if (!n && !b) return pista('Ahí no hay ningún nudo ni barra.', true);
  if (cop.pick === 'eje') cop.eje = n ? { n: n.id } : { b: M.pieza(b.id).id };
  else if (cop.tipo === 'libre') { if (!n) return pista('Pincha un nudo.', true); if (cop.tres.length >= 3) cop.tres = []; if (!cop.tres.includes(n.id)) cop.tres.push(n.id); if (cop.tres.length === 3 && cop.parte) cop.pick = 'parte'; else if (cop.tres.length === 3 && cop.op === 'girar' && !cop.eje) cop.pick = 'eje'; }
  else {
    const k = PLANOS[cop.tipo].n, p = M.pos(n ? n.id : b.i); if (b && Math.abs(p[k] - M.pos(b.j)[k]) > 2 * TOL) return pista('Esa barra atraviesa el plano elegido. Pincha uno de sus nudos, o cambia el tipo de plano.', true);
    if (cop.cota !== fmt(p[k], 4)) { cop.sb = new Set(); cop.sn = new Set(); if (cop.parte) cop.pick = 'parte'; }
    cop.cota = fmt(p[k], 4); if (!cop.parte && cop.op === 'girar' && !cop.eje) cop.pick = 'eje';
  }
  $('#pista').classList.remove('err'); panelCopia(); ayuda();
}
