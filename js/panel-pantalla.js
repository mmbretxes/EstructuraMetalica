/* Pantallas de hormigón: creación con dos pinchazos o con medidas, y edición del alto y de la zapata de las que ya hay */
'use strict';
let pan = null;
const ultPan = { largo: '3', esp: '25', alto: '3', rumbo: '0', lado: '0', base: 'zapata', zap: 'auto', za: '', zb: '', zh: '' };
function empezarPantalla() {
  pan = { ...ultPan, A: null, fijo: false }; sel.nudos.clear(); sel.barras.clear(); usar('pantalla');
  if (mat !== 'hormigon') { mat = 'hormigon'; errSec = ''; panelSeccion(); } // su hormigón es el del panel de la sección
}
$('#bPantalla').onclick = empezarPantalla;

/* ¿Hay hormigón debajo de ese punto? Entonces el muro nace de él y no lleva zapata */
const hormigonDebajo = p => pantallas(M).some(w => Math.abs(w.z1 - p[2]) < TOL && enPlantaPan(w, p)) || (n => !!n && !n.ap[2] && M.barras.some(b => (b.i === n.id || b.j === n.id) && b.sec.mat === 'hormigon' && Math.min(M.pos(b.i)[2], M.pos(b.j)[2]) < p[2] + TOL))(M.nudoEn(p));
function panelPantalla() {
  const en = (t, k, x = '') => campo(t, `<input data-pn="${k}" inputmode="decimal" value="${esc(pan[k])}"${x}>`), s = secs.hormigon;
  $('#pSel').innerHTML = `<h2>Muro de hormigón</h2><dl><dt>Primer extremo</dt><dd>${puntoTxt(pan.A)}</dd></dl>${pan.A ? '<button type="button" data-pan="otro">Elegir otro sitio</button><div style="height:8px"></div>' : ''}
    ${en('Largo (m)', 'largo')}${en('Espesor (cm)', 'esp')}${en('Alto (m)', 'alto')}${en('Rumbo (°)', 'rumbo')}<p class="sv">Rumbo: 0 sigue el eje X y 90 el eje Y. Al pinchar el segundo extremo se rellenan el largo y el rumbo.</p>
    ${campo('Línea dibujada', `<select data-pn="lado">${opc([['0', 'En el centro del espesor'], ['1', 'En una cara'], ['-1', 'En la otra cara']], pan.lado)}</select>`)}
    ${campo('Arranca de', `<select data-pn="base">${opc([['zapata', 'Su propia zapata'], ['sobre', 'El hormigón que hay debajo']], pan.base)}</select>`)}
    ${pan.base === 'zapata' ? campo('Medidas de la zapata', `<select data-pn="zap">${opc([['auto', 'Las calcula el programa'], ['fija', 'Las fijo yo']], pan.zap)}</select>`) + (pan.zap === 'fija' ? en('A lo largo (m)', 'za') + en('A lo ancho (m)', 'zb') + en('Canto (m)', 'zh') : '') + '<p class="sv">Se calcula en la fase Cimentación, donde también se cambian sus medidas o se pone de medianera.</p>' : ''}
    <p class="sv">Hormigón: <b>${esc(designacionHor(fckDe(s), horDe(s)))}</b>. Es el del panel de la sección, aquí debajo.</p>
    <div id="resPan" role="status"></div><div class="acc"><button class="pri" data-pan="crear">Crear muro</button><button data-pan="cancelar">Cancelar</button></div>`;
  previoPantalla();
}
function datosPantalla() {
  if (!pan.A) throw new Error('Pincha el primer extremo en el dibujo.');
  const o = { p: pan.A, largo: num(pan.largo), esp: num(pan.esp) / 100, alto: num(pan.alto), rumbo: num(pan.rumbo), lado: Number(pan.lado) }, w = situarPantalla(o); let zap = null;
  if (pan.base === 'zapata' && pan.zap === 'fija') {
    const [a, b, h] = ['za', 'zb', 'zh'].map(k => num(pan[k])); if (!(a > 0 && b > 0 && h > 0)) throw new Error('Escribe las tres medidas de la zapata, en metros.'); if (a < o.largo - 1e-9 || b < o.esp - 1e-9) throw new Error('La zapata tiene que ser al menos tan larga y tan ancha como el muro.'); if (a > 20 || b > 20 || h < 0.25 || h > 5) throw new Error('Medidas de la zapata: hasta 20 m de lado, y el canto entre 0,25 y 5 m.');
    zap = giroPantalla(w).eje === 'x' ? { a, b, h } : { a: b, b: a, h };
  }
  return { o, w, zap };
}
function previoPantalla() {
  const d = $('#resPan'), b = $('[data-pan=crear]'); if (!d) return; let r = null, err = ''; try { r = datosPantalla(); } catch (e) { err = e.message; } const L = [];
  if (r) {
    const caja = (P, h) => P.forEach((p, i) => { const q = P[(i + 1) % 4], s = v => [v[0], v[1], v[2] + h]; L.push([p, q], [s(p), s(q)], [p, s(p)]); }); caja(esquinasPan(r.w, r.w.z0), r.w.z1 - r.w.z0);
    if (r.zap) { const { g } = giroPantalla(r.w); caja(esquinasPan({ c: r.w.c, u: [Math.cos(g), Math.sin(g), 0], v: [-Math.sin(g), Math.cos(g), 0], hl: r.zap.a / 2, he: r.zap.b / 2 }, r.w.z0), -r.zap.h); }
  }
  vis.guia = { lineas: L, eje: null, centro: pan.A }; b.disabled = !r;
  d.innerHTML = r ? `<p style="margin-top:8px"><b>${fix(r.o.largo * r.o.esp * r.o.alto)} m³</b> de hormigón.</p>${avisosHor(fckDe(secs.hormigon), horDe(secs.hormigon)).map(t => `<p class="err">${esc(t)}</p>`).join('')}` : `<p class="err" style="margin-top:8px">${esc(err)}</p>`; vis.pedir();
}
function aplicarPantalla() {
  let r; try { r = datosPantalla(); if (errSec) throw new Error(errSec); } catch (e) { return pista(e.message, true); }
  const ids = hacer(() => crearPantalla(M, r.o, secs.hormigon, pan.base === 'zapata', r.zap)); if (!ids) return;
  for (const k in ultPan) ultPan[k] = pan[k]; if (ultPan.base === 'sobre') ultPan.base = 'zapata'; sel.nudos.clear(); sel.barras = new Set(ids); usar('sel');
}
const ayudaPantalla = () => (!pan.A ? 'Pincha un extremo del muro: un nudo, una barra o un punto del plano de trabajo.' : !pan.fijo ? 'Pincha el otro extremo, o escribe el largo y el rumbo en el panel.' : 'Ajusta los datos en el panel y pulsa Crear muro.') + ' Clic derecho o Esc para cancelar.';
/* El segundo extremo se toma en planta: el muro siempre es vertical */
function pincharPantalla(x, y) {
  if (pan.A && pan.fijo) return; const q = puntoBajo(x, y); if (!q) return pista('El plano de trabajo se ve de canto. Gira la vista o cambia de plano.', true);
  if (!pan.A) { pan.A = q.p; pan.base = hormigonDebajo(q.p) ? 'sobre' : ultPan.base; }
  else { const d = [q.p[0] - pan.A[0], q.p[1] - pan.A[1]], L = Math.hypot(...d); if (L < PAN_LIM.largo[0]) return pista('El segundo extremo tiene que estar en planta al menos a 0,5 m del primero.', true); pan.largo = fmt(L, 4); pan.rumbo = fmt(Math.atan2(d[1], d[0]) * 180 / Math.PI, 4); pan.fijo = true; }
  vis.previo = null; $('#pista').classList.remove('err'); panelPantalla(); ayuda();
}
function apuntarPantalla(x, y) {
  const q = pan.A && pan.fijo ? null : puntoBajo(x, y); vis.previo = q ? { ...q, desde: pan.A ? [pan.A[0], pan.A[1], q.p[2]] : null } : null;
  $('#cursor').textContent = q ? `X ${fix(q.p[0])}   Y ${fix(q.p[1])}   Z ${fix(q.p[2])}${q.tipo === 'nudo' ? '   N' + q.id : ''}` : ''; vis.pedir();
}
$('#pSel').addEventListener('input', e => {
  const k = e.target.dataset.pn; if (!k) return; pan[k] = e.target.value; if (k === 'largo' || k === 'rumbo') { if (pan.A) pan.fijo = true; }
  if (k === 'zap' && e.target.value === 'fija' && !pan.za) { const L = num(pan.largo), t = num(pan.esp) / 100; if (L > 0 && t > 0) Object.assign(pan, { za: fmt(L + 1, 2), zb: fmt(t + 1, 2), zh: '0,5' }); }
  if (k === 'base' || k === 'zap') { panelPantalla(); const n = $(`[data-pn=${k}]`); if (n) n.focus(); } else previoPantalla();
});
$('#pSel').addEventListener('click', e => { const a = e.target.dataset.pan; if (!a || herr !== 'pantalla') return; if (a === 'crear') aplicarPantalla(); else if (a === 'cancelar') usar('sel'); else { pan.A = null; pan.fijo = false; panelPantalla(); ayuda(); } });
$('#pSel').addEventListener('keydown', e => { if (!e.target.dataset.pn) return; if (e.key === 'Escape') usar('sel'); else if (e.key === 'Enter') { e.preventDefault(); aplicarPantalla(); } });

/* ---------- Pantalla seleccionada ---------- */
/* Su alto y su zapata; el largo, el espesor y el hormigón están en el panel de la sección */
function panelPantallaSel(z) {
  const w = pantallas(M).find(q => q.z.id === z.id); if (!w) return ''; const zap = M.nudo(w.pie).ap[2];
  return panelExtremoMuro(w) + '<h3>Alto y zapata</h3>' + campo('Alto (m)', `<input data-k="panAlto" inputmode="decimal" value="${fmt(w.z1 - w.z0, 4)}">`) + `<p class="sv">El espesor y el hormigón se cambian más abajo, en su sección.${zap ? '' : ' No tiene zapata propia: nace de lo que hay debajo.'}</p>${zap ? '<button type="button" data-panz>Editar su zapata</button>' : ''}`;
}
/* Cambia el alto: lo que está en la coronación sube o baja con ella */
function altoPantalla(z, h) {
  const w = pantallas(M).find(q => q.z.id === z.id), [a, b] = PAN_LIM.alto; if (!(h >= a && h <= b)) throw new Error(`El alto del muro tiene que estar entre ${fmt(a)} y ${fmt(b)} m.`);
  const cota = w.z0 + h, medio = M.nudos.filter(n => !n.au && dentroPantalla(w, [n.x, n.y, n.z]) && n.z > cota + TOL && n.z < w.z1 - TOL); if (medio.length) throw new Error(`Con ese alto, ${medio.length === 1 ? `el nudo N${medio[0].id} quedaría` : `${medio.length} nudos quedarían`} por encima del muro.`);
  const top = M.nudos.filter(n => Math.abs(n.z - w.z1) < TOL && dentroPantalla(w, [n.x, n.y, n.z])); top.forEach(n => { n.z = cota; });
}
$('#pSel').addEventListener('change', e => { if (e.target.dataset.k !== 'panAlto') return; const v = num(e.target.value), z = piezasSel()[0]; if (!z || v === undefined) return; if (hacer(() => { altoPantalla(z, v); return true; }) === undefined) refrescar(); });
$('#pSel').addEventListener('click', e => { if (!('panz' in e.target.dataset)) return; irAZapata(pantallas(M).find(q => q.z.id === piezasSel()[0].id).pie); });
