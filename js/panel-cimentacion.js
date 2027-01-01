/* Cimentación: panel, tabla y dibujo de zapatas y vigas centradoras */
'use strict';
const cim = { res: null, clave: '', vale: false, error: '', vista: 'zap' }; // vale: el modelo no ha cambiado desde el cálculo (lo revisa cambiado())
const cimValida = () => !!cim.res && cim.vale;
const LADOS = [['x1', 'Medianería en +X'], ['x-1', 'Medianería en −X'], ['y1', 'Medianería en +Y'], ['y-1', 'Medianería en −Y']];
const textoLado = z => z.tipo === 'centrada' ? '' : [z.sx ? (z.sx > 0 ? '+X' : '−X') : '', z.sy ? (z.sy > 0 ? '+Y' : '−Y') : ''].filter(Boolean).join(' y ');

function lanzarCimentacion() {
  cim.error = ''; cim.res = null;
  try {
    if (!valido()) calculado(calcularEstructura(M, casosCalculo()));
    cim.res = calcularBases(M, cal.R); cim.clave = claveCimentacion(); cim.vale = true;
  } catch (e) { cim.error = e.message; }
  refrescar();
}
/* Lado de la medianería propuesto: donde no hay más apoyos con zapata (borde de la planta) */
function ladosLibres(id) {
  const n = M.nudo(id), g = giroZapata(M, id), ids = new Set(nudosZapata(M).map(q => q.id)), hay = u => !!destinoCentradora(M, n, girarXY(u, g), 0, ids);
  const lx = !hay([-1, 0]) ? -1 : !hay([1, 0]) ? 1 : 0, ly = !hay([0, -1]) ? -1 : !hay([0, 1]) ? 1 : 0;
  return { sx: lx || 1, sy: ly || 1, libreX: !!lx, libreY: !!ly };
}
/* Pilar metálico o de madera en el nudo: lleva placa de anclaje */
function pilarMetalico(id) { return M.barras.some(b => { if (b.i !== id && b.j !== id) return false; const u = V.sub(M.pos(b.j), M.pos(b.i)); return b.sec.mat !== 'hormigon' && Math.abs(u[2]) > 0.7 * V.len(u); }); }
const textoPilar = p => `${p.placa ? 'placa ' : p.pant ? 'muro ' : ''}${_fx(p.c1 * 100, 0)} × ${_fx(p.c2 * 100, 0)}${p.placa ? `, ${p.e} mm` : ''}${Math.abs(p.px) + Math.abs(p.py) > 5e-4 ? `, desplazada (${fmt(p.px * 100, 1)}; ${fmt(p.py * 100, 1)})` : ''}`;
/* Un cambio en la cimentación ya calculada la recalcula al momento */
function recalcular(f) { const v = cimValida(); f(); if (v) lanzarCimentacion(); }
function ponerZapatas(ids, f) { for (const id of ids) { const z = { ...zapataDe(M, id) }; f(z, id); M.cim.zap[id] = validarCim({ v: 2, zap: { [id]: z } }).zap[id]; } }
function cambiarZapatas(ids, f) { hacer(() => ponerZapatas(ids, f)); }

/* Zapatas de lo seleccionado: las de sus nudos de apoyo, y las del pie de los muros y pilares que se hayan pinchado */
function zapSel() {
  const nz = nudosZapata(M), hay = new Set(nz.map(n => n.id)), pie = z => { const a = M.pos(z.i), b = M.pos(z.j); return Math.abs(a[2] - b[2]) < 0.7 * V.len(V.sub(a, b)) ? 0 : a[2] < b[2] ? z.i : z.j; };
  return [...new Set([...sel.nudos, ...piezasSel().map(pie)])].filter(i => hay.has(i));
}
/* Va a la fase Cimentación con esa zapata a la vista */
function irAZapata(id) { sel.barras.clear(); sel.nudos = new Set([id]); cim.vista = 'zap'; ponerModo('cim'); setTimeout(() => { const e = $('#zapSel'); if (e) e.scrollIntoView({ block: 'start' }); }, 40); }
/* Por qué no cumple una zapata, en dos palabras */
const MOTIVOS_ZAP = [[/[Ss]e pisa con la zapata de (N\d+)/, m => 'se pisa con ' + m[1]], [/Sitio para la placa/, 'su placa choca con el muro'], [/no se equilibra|Equilibrio de la zapata/, 'no se equilibra'], [/más de lo que pesa la zapata/, 'el pilar la levanta'], [/ELU la resultante|la resultante sale/, 'vuelca'], [/se mete .* en la medianería/, 'se mete en la finca de al lado'], [/^(?!.*(Flexión|Cortante)).*[Tt]ensión (media|máxima)/, 'aprieta demasiado el suelo'], [/despeg/, 'se despega del suelo'], [/tracción, no calculada/, 'el pilar tira hacia arriba'], [/Flexión/, 'armado a flexión'], [/Anclaje/, 'no cabe el anclaje del armado'], [/Cortante/, 'cortante'], [/[Pp]unzonamiento|perímetro del pilar/, 'punzonamiento'], [/[Ee]speras/, 'no caben las esperas'], [/rígida/, 'poco canto para su vuelo'], [/cubre/, 'no cubre lo que apoya']];
function motivoZap(z) { if (z.cumple) return ''; const c = z.comp.find(q => !q[1]); if (!c) return z.avisos.some(a => /viga centradora/.test(a)) ? 'le falta la centradora' : 'no se puede calcular'; for (const [r, x] of MOTIVOS_ZAP) { const m = c[0].match(r); if (m) return typeof x === 'string' ? x : x(m); } return 'no cumple'; }

function panelCimentacion() {
  const p = $('#pCim'), C = M.cim, nz = nudosZapata(M), idz = new Set(nz.map(n => n.id)), sz = cim.vista === 'pla' ? [...sel.nudos].filter(i => idz.has(i)) : zapSel();
  const nIn = (t, k, v, u = '') => campo(t, `<input data-ci="${k}" inputmode="decimal" value="${fmt(v, 3)}"${u ? ` aria-label="${t} ${u}"` : ''}>`);
  if (cim.vista === 'pla') { p.innerHTML = panelPlacas(sz); return; }
  let H = vistaCim() + `<h2>Cimentación</h2><button class="pri ancho" data-cim="calc">Calcular cimentación</button>`;
  if (cim.error) H += `<p class="err" role="alert">${esc(cim.error)}</p>`;
  else if (cim.res && !cimValida()) H += '<p class="err" role="alert">Has cambiado el modelo: vuelve a calcular la cimentación.</p>';
  if (cimValida()) {
    const R = cim.res, vistos = new Set(), mal = R.zapatas.filter(z => !z.cumple), l = mal.filter(z => { const k = z.com && z.com.f === 'r' ? z.com.clave : z.id; return !vistos.has(k) && vistos.add(k); }), nMal = new Set(mal.map(z => z.com ? z.com.clave : z.id)).size;
    H += `<dl><dt>Zapatas</dt><dd>${R.zapatas.length - R.comunes.reduce((s, k) => s + k.ids.length - 1, 0)}${mal.length ? `, <b class="err">${nMal} no cumple${nMal > 1 ? 'n' : ''}</b>` : R.zapatas.length - R.comunes.reduce((s, k) => s + k.ids.length - 1, 0) === 1 ? ', cumple' : ', todas cumplen'}</dd>${R.comunes.length ? `<dt>De ellas, comunes</dt><dd>${R.comunes.map(k => nomComun(k.ids)).join('; ')}</dd>` : ''}<dt>Centradoras</dt><dd>${R.vigas.length}</dd><dt>Riostras</dt><dd>${R.riostras.length}</dd><dt>Hormigón</dt><dd>${fix(R.volZ + R.volV + R.volR, 2)} m³</dd></dl>`;
    if (l.length) H += `<ul class="porque">${l.slice(0, 6).map(z => `<li><button type="button" data-zver="${z.id}">${z.com && z.com.f === 'r' ? nomComun(z.com.ids) : 'N' + z.id}</button> ${esc(motivoZap(z))}</li>`).join('')}</ul>${l.length > 6 ? `<p class="sv">Y ${l.length - 6} más, en la tabla de abajo.</p>` : ''}`;
  }
  if (!nz.length) H += '<p class="sv">No hay apoyos sobre un plano horizontal.</p>';
  else if (!sz.length) H += `<p class="sv" id="zapSel">${sel.nudos.size + sel.barras.size ? 'Lo seleccionado no lleva zapata. ' : ''}Pincha una zapata, su muro o su pilar para cambiar sus medidas o su tipo, y ver sus comprobaciones.</p>`;
  else {
    const uno = sz.length === 1, w = uno && pantallaPie(M, sz[0]);
    const zs = sz.map(i => zapataDe(M, i)), t = comun(zs, z => z.tipo), lado = comun(zs, z => z.sx ? 'x' + z.sx : 'y' + z.sy), sx = comun(zs, z => z.sx), sy = comun(zs, z => z.sy);
    H += `<h3 id="zapSel">${uno ? `Zapata ${w ? `del muro ${M.nombreBarra(w.b.id)} (N${sz[0]})` : `de N${sz[0]}`}` : `${sz.length} zapatas seleccionadas`}</h3>`;
    if (uno && cimValida()) H += estadoZapata(sz[0]);
    H += `<div class="seg" role="group" aria-label="Tipo de zapata">${Object.keys(TIPOS_ZAP).map(k => `<button type="button" data-zt="${k}" aria-pressed="${t === k}">${{ centrada: 'Centrada', medianera: 'Medianera', esquina: 'Esquina' }[k]}</button>`).join('')}</div>`;
    if (t === 'medianera') H += campo('Lado', `<select data-zl>${lado === null ? '<option value="">(varios)</option>' : ''}${opc(LADOS, lado)}</select>`);
    if (t === 'esquina') H += campo('Medianería en X', `<select data-zx>${sx === null ? '<option value="">(varios)</option>' : ''}${opc([[1, '+X'], [-1, '−X']], sx)}</select>`) + campo('Medianería en Y', `<select data-zy>${sy === null ? '<option value="">(varios)</option>' : ''}${opc([[1, '+Y'], [-1, '−Y']], sy)}</select>`);
    if (sz.some(i => giroZapata(M, i))) H += `<p class="sv">${sz.length === 1 ? `La zapata va girada ${_fx(giroZapata(M, sz[0]) * 180 / Math.PI, 1)}° con su muro` : 'Las zapatas de los muros girados van giradas con ellos'}: X e Y son aquí los lados de la zapata.</p>`;
    if (t && t !== 'centrada') H += '<p class="sv">La medianería es el lado donde la zapata termina en la cara del pilar (con placa, 2 cm más allá); la zapata y la centradora van hacia el lado contrario.</p>';
    if (sz.length === 1) {
      const z = zs[0], n = M.nudo(sz[0]), otros = nz.filter(q => q.id !== n.id).map(q => [q.id, 'N' + q.id]);
      for (const [d, s, k] of [['X', z.sx, 'cx'], ['Y', z.sy, 'cy']]) if (s) { const q = destinoCentradora(M, n, girarXY(d === 'X' ? [-s, 0] : [0, -s], giroZapata(M, n.id)), 0, idz); H += campo(`Centradora en ${d} hacia`, `<select data-zc="${k}">${opc([[0, `Automático${q ? ` (N${q.id})` : ': no hay apoyo'}`], ...otros], z[k])}</select>`); }
      if (pilarMetalico(n.id)) H += '<p class="sv">La placa de anclaje se edita en «Placas de anclaje», arriba.</p>';
      H += edicionZapata(z, n.id);
    }
    if (uno && cimValida()) H += detalleZapata(sz[0]);
  }
  H += `<h3>Terreno y materiales</h3>${nIn('σadm del terreno (kN/m²)', 'sadm', C.sadm)}<p class="sv">${fix(C.sadm / 98.1, 2)} kg/cm².</p>${campo('Criterio en el borde', `<select data-ci="terr">${opc([[1, 'σmáx ≤ 1,25·σadm, admite despegue'], [2, 'σmáx ≤ σadm, sin despegue']], C.terr)}</select>`)}
    ${nIn('Canto inicial (m)', 'hmin', C.hmin)}${campo('Hormigón', `<select data-ci="fck">${opc([25, 30, 35, 40, 45, 50].map(v => [v, 'HA-' + v]), C.fck)}</select>`)}${campo('Acero', `<select data-ci="fyk">${opc([[400, 'B400S'], [500, 'B500S']], C.fyk)}</select>`)}
    ${nIn('Peso del hormigón (kN/m³)', 'gh', C.gh)}${campo('Recubrimiento (cm)', `<input data-ci="rec" data-esc="0.01" inputmode="decimal" value="${fmt(C.rec * 100, 1)}">`)}${campo('Ø de la parrilla', `<select data-ci="phiZ">${opc([[0, 'Automático'], ...[12, 16, 20, 25].map(v => [v, 'Ø' + v])], C.phiZ)}</select>`)}${campo('Ø de las esperas de pilar', `<select data-ci="phiE">${opc([12, 16, 20, 25, 32].map(v => [v, 'Ø' + v]), C.phiE)}</select>`)}${nIn('Medianera: lado paralelo / perpendicular', 'ratio', C.ratio)}${nIn('Ancho de las centradoras (m)', 'bC', C.bC)}${campo('Ø de las centradoras', `<select data-ci="phiC">${opc([16, 20, 25].map(v => [v, 'Ø' + v]), C.phiC)}</select>`)}`;
  H += `<h3>Zapatas de muro</h3>${nIn('Canto inicial (m)', 'hM', C.hM)}${nIn('Vuelo inicial (m)', 'vM', C.vM)}${campo('Ø de las esperas de muro', `<select data-ci="phiEM">${opc([10, 12, 16, 20, 25].map(v => [v, 'Ø' + v]), C.phiEM)}</select>`)}<p class="sv">Todas parten de ese canto y de ese vuelo, y crecen si alguna comprobación lo pide. Para cambiar una en concreto, pincha el muro o su zapata.</p>`;
  H += `<h3>Riostras</h3><label class="chk"><input type="checkbox" data-cr${C.rio ? ' checked' : ''}> Atar las zapatas vecinas sin centradora</label>`;
  if (C.rio) H += nIn('Ancho (m)', 'bR', C.bR) + nIn('Canto (m)', 'hR', C.hR) + nIn('Luz máxima (m)', 'Lr', C.Lr);
  if (sz.length === 2) {
    const [i, j] = sz, une = l => l.some(v => claveRiostra(v.desde, v.hasta) === claveRiostra(i, j));
    if (!cimValida()) H += '<p class="sv">Calcula la cimentación para poner o quitar la riostra entre estas dos zapatas.</p>';
    else if (une(cim.res.vigas)) H += `<p class="sv">N${i} y N${j} ya están unidas por una centradora.</p>`;
    else H += `<button type="button" data-rio="${une(cim.res.riostras) ? 0 : 1}">${une(cim.res.riostras) ? 'Quitar' : 'Poner'} riostra N${Math.min(i, j)}–N${Math.max(i, j)}</button>`;
  } else H += '<p class="sv">Para poner o quitar una, selecciona sus dos apoyos.</p>';
  H += `<p class="sv" style="margin-top:10px">Zapatas bajo los apoyos horizontales de pilares y muros: centradas, de medianera o de esquina, con vigas centradoras. Las que se pisan pasan a ser una zapata común. Terreno con las combinaciones ELS características y hormigón en ELU${cimValida() ? ` (${cuenta(cim.res.nELS, 'combinación', 'combinaciones')} ELS y ${cim.res.nELU} ELU)` : ''}. No incluye el peso de las tierras sobre la zapata ni el deslizamiento.</p>`;
  p.innerHTML = H;
}
/* Estado de una zapata calculada: si cumple o por qué no, y lo que le llega */
function estadoZapata(id) {
  const z = cim.res.zapatas.find(q => q.id === id); if (!z) return ''; const k = z.com, R = cim.res, l = k && k.f === 'r' ? k.ids : [id], ax = l.map(i => { const q = R.zapatas.find(z => z.id === i); return q.Nels ? `${l.length > 1 ? `N${i}: ` : ''}${Math.abs(q.Nels[1] - q.Nels[0]) < 0.5 ? fix(q.Nels[1], 0) : `de ${fix(q.Nels[0], 0)} a ${fix(q.Nels[1], 0)}`} kN` : ''; }).filter(Boolean).join(' · ');
  return `<p class="${z.cumple ? 'ok' : 'err'}"><b>${z.cumple ? 'Cumple' : `No cumple: ${esc(motivoZap(z))}`}</b></p>${ax ? `<p class="sv">Carga que le llega, sin su peso (ELS): ${ax}.</p>` : ''}${k ? `<p class="sv">${k.f === 'r' ? `Es una zapata común: ${nomComun(k.ids)}.` : `Está unida a ${k.ids.filter(i => i !== id).map(i => 'N' + i).join(', ')}, con el mismo canto.`}</p>` : ''}${k || z.claveSep ? campo('Zapatas que se pisan', `<select data-zf="${k ? k.clave : z.claveSep}">${opc(Object.entries(FORMAS_COM), (M.cim.com[k ? k.clave : z.claveSep] || { f: 'auto' }).f)}</select>`) : ''}`;
}
/* Dimensiones de una zapata calculada: lados, canto y vuelos. Al cambiar una, queda fijada y se recalcula */
const ladosVuelo = [['−X', 'sx', -1], ['+X', 'sx', 1], ['−Y', 'sy', -1], ['+Y', 'sy', 1]];
function edicionZapata(z, id) {
  const r = cimValida() && cim.res.zapatas.find(q => q.id === id), fija = z.a > 0 || z.h > 0, W = pantallaPie(M, id), eje = W && giroPantalla(W).eje, lado = d => eje ? `${d === eje ? 'A lo largo' : 'A lo ancho'} (m)` : `Lado en ${d.toUpperCase()} (m)`; let H = '<h3>Dimensiones de la zapata</h3>';
  if (r && r.com && r.com.f === 'r') return edicionComun(r.com);
  if (!r || !r.a) { const vacia = (k, t, v) => `<label class="campo cota"><span>${t}</span><input data-k="zm${k}" data-zm="${k}" inputmode="decimal" placeholder="Auto" value="${v ? fmt(v, 3) : ''}"></label>`; return H + `<div class="cotas">${vacia('a', lado('x'), z.a)}${vacia('b', lado('y'), z.b)}${vacia('h', 'Canto (m)', z.h)}</div><p class="sv">Lo que dejes en blanco lo calcula el programa. Al escribir una medida se calcula la cimentación.</p>${fija ? '<button type="button" data-zauto>Volver al dimensionado automático</button>' : ''}`; }
  const caja = (k, t, v, no) => `<label class="campo cota"><span>${t}</span><input data-k="zm${k}" data-zm="${k}" inputmode="decimal" value="${fmt(Math.abs(v) < 5e-4 ? 0 : v, 3)}"${no ? ' disabled title="Lado de la medianería"' : ''}></label>`;
  return H + `<div class="cotas">${caja('a', lado('x'), r.a)}${caja('b', lado('y'), r.b)}${caja('h', 'Canto (m)', r.h)}</div><p class="sv">Vuelos desde ${r.pil.placa ? 'la placa' : r.pil.pant ? 'el muro' : 'el pilar'} (m):</p><div class="cotas">${ladosVuelo.map(([t, s, g], i) => caja('v' + i, t, r.vuelos[i], z[s] === g)).join('')}</div>
    <p class="sv">${fija ? `Fijado: ${[z.a && 'planta', z.h && 'canto'].filter(Boolean).join(' y ')}. Lo demás lo calcula el programa.` : 'Dimensionado automático. Lo que cambies queda fijado y la zapata se recalcula al momento.'}${r.com ? ' El canto vale para todas las que están unidas.' : ''}</p>${fija || (r.com && r.com.fija) ? '<button type="button" data-zauto>Volver al dimensionado automático</button>' : ''}`;
}
/* Medidas de una zapata común de un rectángulo. Los vuelos se cuentan desde los pilares y muros de los bordes */
function edicionComun(k) {
  const caja = (n, t, v, no) => `<label class="campo cota"><span>${t}</span><input data-k="zk${n}" data-zk="${n}" data-clave="${k.clave}" inputmode="decimal" value="${fmt(Math.abs(v) < 5e-4 ? 0 : v, 3)}"${no ? ' disabled title="Lado de la medianería"' : ''}></label>`;
  return `<h3>Dimensiones de la zapata común</h3>${k.g ? `<p class="sv">Va girada ${_fx(k.g * 180 / Math.PI, 1)}°: X e Y son aquí sus lados.</p>` : ''}<div class="cotas">${caja('a', 'Lado en X (m)', k.a)}${caja('b', 'Lado en Y (m)', k.b)}${caja('h', 'Canto (m)', k.h)}</div><p class="sv">Vuelos desde los pilares y muros de los bordes (m):</p><div class="cotas">${ladosVuelo.map(([t], i) => caja(i, t, k.vuelos[i], k.tope[i])).join('')}</div><p class="sv">${k.fija ? `Fijado: ${[k.op.v && 'planta', k.op.h && 'canto'].filter(Boolean).join(' y ')}. Lo demás lo calcula el programa.` : 'Dimensionado automático. Lo que cambies queda fijado y se recalcula al momento.'}</p>${k.fija ? '<button type="button" data-zauto>Volver al dimensionado automático</button>' : ''}`;
}
function cambiarComun(clave, f) { hacer(() => { const q = { f: 'auto', v: null, h: 0, ...M.cim.com[clave] }; f(q); M.cim.com = validarComunes({ ...M.cim.com, [clave]: q }); }); }
function fijarComun(clave, n, v) {
  const k = cim.res.comunes.find(q => q.clave === clave), w = [...k.vuelos], red = x => Math.round(x * 1e4) / 1e4; if (n === 'h') return cambiarComun(clave, q => { q.h = v; if (q.f === 'auto') q.f = 'r'; });
  if (n === 'a' || n === 'b') { const i = n === 'a' ? 0 : 2, d = v - (i ? k.b : k.a), l = [i, i + 1].filter(s => !k.tope[s]); if (!l.length) throw new Error('Esa medida la fijan las medianerías de sus dos lados.'); l.forEach(s => { w[s] += d / l.length; }); } else w[+n] = v;
  if (Math.min(...w) < -1e-6) throw new Error('La zapata no cubriría todos sus pilares y muros.'); cambiarComun(clave, q => { q.v = w.map(x => red(Math.max(0, x))); if (q.f === 'auto') q.f = 'r'; });
}
function fijarZapata(id, k, v) {
  const r = cim.res.zapatas.find(q => q.id === id), p = r.pil, w = [...r.vuelos]; if (k === 'h' && r.com) return cambiarComun(r.com.clave, q => { q.h = v; }); if (k === 'h') return cambiarZapatas([id], z => { z.h = v; });
  if (k[0] === 'v') w[+k[1]] = v; else { // un lado: la diferencia se reparte entre sus dos vuelos, o va entera al lado libre en las medianerías
    const i = k === 'a' ? 0 : 2, s = zapataDe(M, id)[i ? 'sy' : 'sx'], d = v - (k === 'a' ? r.a : r.b); if (s) w[s < 0 ? i + 1 : i] += d; else { w[i] += d / 2; w[i + 1] += d / 2; }
  }
  if (Math.min(...w) < -1e-6) throw new Error('La zapata no cubriría el pilar o la placa.');
  const red = x => Math.round(x * 1e4) / 1e4; cambiarZapatas([id], z => { z.a = red(p.c1 + w[0] + w[1]); z.b = red(p.c2 + w[2] + w[3]); z.ox = red((w[1] - w[0]) / 2) || null; z.oy = red((w[3] - w[2]) / 2) || null; });
}
function detalleZapata(id) {
  const z = cim.res.zapatas.find(q => q.id === id); if (!z) return ''; const ok = b => b ? '<span class="ok">✓</span>' : '<span class="err">✕</span>';
  const k = z.com && z.com.f === 'r' ? z.com : null; let h = `<h3>Comprobaciones${k ? ' de la zapata común' : ''}</h3>`;
  if (k) h += `<p>${fix(k.a)} × ${fix(k.b)} × ${fix(k.h)} m${k.fija ? ' (fijada)' : ''}${k.supX || k.supY ? ' · con armadura también arriba' : ''}</p>`;
  else if (z.a) h += `<p>${fix(z.a)} × ${fix(z.b)} × ${fix(z.h)} m${z.fija ? ' (fijada)' : ''} · ${z.pil.placa || z.pil.pant ? '' : 'pilar '}${textoPilar(z.pil)} (cm)</p>`;
  h += z.avisos.map(a => `<p class="err">${esc(a)}</p>`).join('') + `<ul class="comps">${z.comp.map(([t, b]) => `<li>${ok(b)} ${esc(t)}</li>`).join('')}</ul>`;
  for (const v of cim.res.vigas.filter(v => v.desde === id)) h += `<h3>Centradora N${v.desde} → N${v.hasta}</h3><p>${fix(v.b * 100, 0)} × ${fix(v.h * 100, 0)} cm · L = ${fix(v.L)} m · sup. ${v.sup} · inf. ${v.inf} · ${v.cercos}</p><ul class="comps">${v.comp.map(([t, b]) => `<li>${ok(b)} ${esc(t)}</li>`).join('')}</ul>`;
  return h;
}
$('#pCim').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const ids = zapSel();
  if (b.dataset.cim) lanzarCimentacion();
  else if (b.dataset.rio && ids.length === 2) { hacer(() => { M.cim.rios[claveRiostra(...ids)] = +b.dataset.rio; }); lanzarCimentacion(); }
  else if (b.dataset.zver) irAZapata(+b.dataset.zver);
  else if ('zauto' in b.dataset) recalcular(() => { const k = cimValida() && ids.map(i => (cim.res.zapatas.find(z => z.id === i) || {}).com).filter(Boolean); hacer(() => { ponerZapatas(ids, z => { z.a = z.b = z.h = 0; z.ox = z.oy = null; }); for (const q of k || []) if (M.cim.com[q.clave]) M.cim.com = validarComunes({ ...M.cim.com, [q.clave]: { f: M.cim.com[q.clave].f } }); }); });
  else if (b.dataset.zt) recalcular(() => cambiarZapatas(ids, (z, id) => { const t = b.dataset.zt, l = ladosLibres(id); if (t !== z.tipo) { z.sx = l.sx; z.sy = l.sy; if (t === 'medianera') { if (l.libreX && !l.libreY) z.sy = 0; else if (l.libreY && !l.libreX) z.sx = 0; else z.sy = 0; } z.a = z.b = z.h = 0; z.ox = z.oy = null; } z.tipo = t; }));
});
$('#pCim').addEventListener('change', e => {
  const t = e.target, d = t.dataset, ids = zapSel(); if (d.pg || d.pl) return; // los atiende panel-placas.js
  if (d.zm) {
    const v = num(t.value); if (!(d.zm[0] === 'v' ? v >= 0 : v > 0) || v > 20 || (d.zm === 'h' && v < 0.25)) { pista(d.zm === 'h' ? 'El canto mínimo es de 0,25 m.' : 'Dimensión no válida.', true); return refrescar(); }
    try { // sin calcular todavía, primero se calcula para saber de qué medidas parte
      if (!cimValida()) lanzarCimentacion(); const r = cimValida() && cim.res.zapatas.find(q => q.id === ids[0]); if (!r || !r.a) { if (d.zm !== 'h') throw new Error(cim.error || 'Esa zapata no se puede calcular: mira qué le falta en su lista de comprobaciones.'); cambiarZapatas([ids[0]], z => { z.h = v; }); }
      else if (r.com && r.com.f === 'r') fijarComun(r.com.clave, d.zm, v); else fijarZapata(ids[0], d.zm, v); lanzarCimentacion();
    } catch (e) { pista(e.message, true); refrescar(); } return;
  }
  if (d.zk) { const v = num(t.value); if (!(v >= 0) || v > 60 || (isNaN(d.zk) && !(v > 0)) || (d.zk === 'h' && (v < 0.25 || v > 5))) { pista(d.zk === 'h' ? 'El canto tiene que estar entre 0,25 y 5 m.' : 'Dimensión no válida.', true); return refrescar(); } try { fijarComun(d.clave, d.zk, v); lanzarCimentacion(); } catch (e) { pista(e.message, true); refrescar(); } return; }
  if (d.zf) return recalcular(() => cambiarComun(d.zf, q => { q.f = t.value; if (t.value === 's') { q.v = null; q.h = 0; } }));
  recalcular(() => { if ('cr' in d) hacer(() => { M.cim.rio = t.checked ? 1 : 0; });
  else if (d.ci) { const v = num(t.value) * (+d.esc || 1); if (!(v > 0 || (d.ci === 'phiZ' && v === 0)) || (d.ci === 'rec' && v > 0.15) || (d.ci === 'hM' && (v < 0.25 || v > 5)) || (d.ci === 'vM' && v > 5)) { pista(d.ci === 'rec' ? 'Recubrimiento no válido.' : d.ci === 'hM' ? 'El canto de las zapatas de muro tiene que estar entre 0,25 y 5 m.' : d.ci === 'vM' ? 'El vuelo tiene que ser mayor que cero y no pasar de 5 m.' : 'Escribe un valor mayor que cero.', true); return refrescar(); } hacer(() => { M.cim[d.ci] = v; }); }
  else if ('zl' in d && t.value) cambiarZapatas(ids, z => { const s = +t.value.slice(1); if (t.value[0] === 'x') { z.sx = s; z.sy = 0; } else { z.sy = s; z.sx = 0; } });
  else if ('zx' in d && t.value) cambiarZapatas(ids, z => { z.sx = +t.value; });
  else if ('zy' in d && t.value) cambiarZapatas(ids, z => { z.sy = +t.value; });
  else if (d.zc) cambiarZapatas(ids, z => { z[d.zc] = +t.value; });
  else if (d.zp) { const v = t.value.trim() ? num(t.value) : null; if (v !== null && !(Math.abs(v) < 5)) { pista('Desplazamiento no válido.', true); return refrescar(); } cambiarZapatas(ids, z => { z[d.zp] = v; }); }
  else if (d.zd) { const v = t.value.trim() ? num(t.value) : 0; if (!(v >= 0)) { pista('Dimensión no válida.', true); return refrescar(); } cambiarZapatas(ids, z => { z[d.zd] = v; }); } });
});

/* ---------- Tabla ---------- */
function tablaCimentacion() {
  if (!cimValida()) return `<p class="vacio">${cim.res ? 'Has cambiado el modelo: vuelve a calcular la cimentación.' : 'Todavía no hay cimentación calculada. Pasa a la fase Cimentación y pulsa Calcular cimentación.'}</p>`;
  const R = cim.res, ok = b => b ? '<span class="ok">Cumple</span>' : '<span class="err">No cumple</span>', f0 = v => Number.isFinite(v) ? fix(v, 0) : '∞';
  let h = `<table><thead><tr><th>Nudo</th><th>Tipo</th><th>Pilar o placa (cm)</th><th class="n">a × b × h (m)</th><th class="n">σmed</th><th class="n">σmáx (kN/m²)</th><th>Armado paralelo a X</th><th>Armado paralelo a Y</th><th>Centradoras</th><th>Estado</th></tr></thead><tbody>`;
  for (const z of R.zapatas) {
    const zz = zapataDe(M, z.id), fallo = z.comp.find(c => !c[1]);
    h += `<tr data-n="${z.id}"${sel.nudos.has(z.id) ? ' class="sel"' : ''}><td>N${z.id}</td><td>${TIPOS_ZAP[z.tipo]}${zz.tipo !== 'centrada' ? ' ' + textoLado(zz) : ''}${z.com ? `, ${z.com.f === 'r' ? 'común con' : 'unida a'} ${z.com.ids.filter(i => i !== z.id).map(i => 'N' + i).join(', ')}` : ''}</td><td>${textoPilar(z.pil)}</td>${z.a ? `<td class="n">${fix(z.a)} × ${fix(z.b)} × ${fix(z.h)}${z.fija ? ' (fijada)' : ''}</td><td class="n">${f0(z.T.med)}</td><td class="n">${f0(z.T.max)}</td><td>${z.E.armX ? z.E.armX.texto : '–'}</td><td>${z.E.armY ? z.E.armY.texto : '–'}</td><td>${z.vigas.map(i => 'N' + i).join(', ')}</td>` : '<td colspan="6">–</td>'}<td title="${esc(fallo ? fallo[0] : z.avisos.join(' '))}">${ok(z.cumple)}${z.cumple ? '' : `: ${esc(motivoZap(z))}`}</td></tr>`;
  }
  h += '</tbody></table>';
  if (R.vigas.length) h += `<table><thead><tr><th>Centradora</th><th class="n">L (m)</th><th class="n">b × h (cm)</th><th class="n">Md (kN·m)</th><th class="n">Vd (kN)</th><th>Superior</th><th>Inferior</th><th>Cercos</th><th>Estado</th></tr></thead><tbody>${R.vigas.map(v => `<tr data-n="${v.desde}"><td>N${v.desde} → N${v.hasta}</td><td class="n">${fix(v.L)}</td><td class="n">${fix(v.b * 100, 0)} × ${fix(v.h * 100, 0)}</td><td class="n">${fix(v.Md, 1)}</td><td class="n">${fix(v.Vd, 1)}</td><td>${v.sup}</td><td>${v.inf}</td><td>${v.cercos}</td><td title="${esc((v.comp.find(c => !c[1]) || [''])[0])}">${ok(v.cumple)}</td></tr>`).join('')}</tbody></table>`;
  if (R.riostras.length) h += `<table><thead><tr><th>Riostra</th><th class="n">L (m)</th><th class="n">Tramo libre (m)</th><th class="n">b × h (cm)</th><th>Superior</th><th>Inferior</th><th>Cercos</th><th>Estado</th></tr></thead><tbody>${R.riostras.map(v => `<tr data-n="${v.desde}"><td>N${v.desde} – N${v.hasta}</td><td class="n">${fix(v.L)}</td><td class="n">${fix(v.Llibre)}</td><td class="n">${fix(v.b * 100, 0)} × ${fix(v.h * 100, 0)}</td><td>${v.sup}</td><td>${v.inf}</td><td>${v.cercos}</td><td title="${v.cumple ? 'Cuantías mínimas' : 'La armadura mínima no cabe: cambia el ancho o el canto'}">${ok(v.cumple)}</td></tr>`).join('')}</tbody></table>`;
  return h + `<p class="vacio">Hormigón: zapatas ${fix(R.volZ, 2)} m³, centradoras ${fix(R.volV, 2)} m³, riostras ${fix(R.volR, 2)} m³. Pasa el ratón sobre «No cumple» para ver el motivo.</p>`;
}

/* ---------- Dibujo ---------- */
/* Zapatas, placas y centradoras calculadas, como cajas con las aristas a la vista */
function dibujarCimentacion(g, txt, rotulos) {
  const pr = p => vis.proyectar(p), R = cim.res, linea = trazo(g);
  const caja = (top, h, ok, g1 = 1.4) => { // top: cuatro esquinas de la cara superior
    const col = ok ? '#2e7d32' : '#c62828', q = top.map(pr); if (q.every(Boolean)) { g.fillStyle = ok ? 'rgba(46,125,50,.10)' : 'rgba(198,40,40,.12)'; g.beginPath(); q.forEach((s, i) => i ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1])); g.closePath(); g.fill(); }
    const baja = p => [p[0], p[1], p[2] - h]; top.forEach((p, i) => { const s = top[(i + 1) % 4]; linea(p, s, col, g1); linea(baja(p), baja(s), col, g1 - 0.4); linea(baja(p), p, col, g1 - 0.4); }); return col;
  };
  /* varias zapatas unidas: un solo contorno, sin las líneas de dentro */
  const union = (k, z, g1) => { const col = k.cumple ? '#2e7d32' : '#c62828', en = (p, b = 0) => [p[0], p[1], z - b]; g.fillStyle = k.cumple ? 'rgba(46,125,50,.10)' : 'rgba(198,40,40,.12)'; g.beginPath(); for (const w of k.pl) { const q = plantaPol(w).map(p => pr(en(p))); if (q.every(Boolean)) { q.forEach((s, i) => i ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1])); g.closePath(); } } g.fill('nonzero'); for (const [p, q] of contornoComun(k.pl)) { linea(en(p), en(q), col, g1); linea(en(p, k.h), en(q, k.h), col, g1 - 0.4); linea(en(p), en(p, k.h), col, g1 - 0.4); } };
  const elegidas = new Set(modo === 'cim' ? zapSel() : []), hechas = new Set();
  const rect = (cx, cy, a, b, z) => [[cx - a / 2, cy - b / 2, z], [cx + a / 2, cy - b / 2, z], [cx + a / 2, cy + b / 2, z], [cx - a / 2, cy + b / 2, z]];
  for (const v of [...R.vigas, ...R.riostras]) { // de borde a borde de zapata, enrasada por arriba y con la cara exterior en las medianerías
    const a = M.nudo(v.desde), b = M.nudo(v.hasta); if (!a || !b || v.Llibre <= 0 || !vis.veNudo(v.desde) || !vis.veNudo(v.hasta)) continue; const s = v.b / 2, [ux, uy] = v.u, P = (t, k) => [a.x + v.des[0] + ux * t - uy * s * k, a.y + v.des[1] + uy * t + ux * s * k, a.z + (b.z - a.z) * t / v.L];
    const col = caja([P(v.t0, -1), P(v.t1, -1), P(v.t1, 1), P(v.t0, 1)], v.h, v.cumple); if (rotulos && cim.vista !== 'pla') { const m = P((v.t0 + v.t1) / 2, 0), q = pr([m[0], m[1], m[2] - v.h]); if (q) txt(`${fix(v.b * 100, 0)}×${fix(v.h * 100, 0)}`, q[0], q[1] + 10, col, 'center'); }
  }
  for (const r of R.zapatas) {
    const n = M.nudo(r.id); if (!n || !r.a || !vis.veNudo(r.id)) continue; const R0 = plantaZapata(M, r), [cx, cy] = R0.c, k = r.com, col = r.cumple ? '#2e7d32' : '#c62828', repe = k && hechas.has(k); if (k) hechas.add(k); const g1 = (k ? k.ids : [r.id]).some(i => elegidas.has(i)) ? 2.8 : 1.4; if (!k || (k.f === 'r' && !repe)) caja(esquinasPan(R0, n.z), r.h, r.cumple, g1); else if (!repe) union(k, n.z, g1);
    if (r.pil.placa) { // placa y pernos; en rojo si no cumplen
      const A = rect(n.x + r.pil.px, n.y + r.pil.py, r.pil.c1, r.pil.c2, n.z), q = placaDe(r.id), cp = q && !q.cumple ? '#c62828' : '#37474f'; A.forEach((p, i) => linea(p, A[(i + 1) % 4], cp, 1.6));
      if (q && modo === 'cim') for (const [i, [x, y]] of q.B.entries()) { const X = n.x + x / 1000, Y = n.y + y / 1000, L = q.p.L / 1000; linea([X, Y, n.z + 0.04], [X, Y, n.z - L], cp, 1.6); if (q.p.ext === 'patilla') { const [u, v] = q.pats[i], t = q.p.pat / 1000; linea([X, Y, n.z - L], [X + u * t, Y + v * t, n.z - L], cp, 1.6); } }
      if (q) for (const k of q.C) { // cartelas: canto hc junto al pilar y 3 cm en los bordes
        const m = (k.r[k.eje ? 0 : 2] + k.r[k.eje ? 1 : 3]) / 2, P = (t, h) => k.eje ? [n.x + m / 1000, n.y + t / 1000, n.z + h] : [n.x + t / 1000, n.y + m / 1000, n.z + h], h = q.p.hc / 1000, L = [P(k.t0, 0), P(k.t0, 0.03), P(k.lo, h), P(k.hi, h), P(k.t1, 0.03), P(k.t1, 0)], v = L.map(pr);
        if (v.every(Boolean)) { g.fillStyle = 'rgba(176,125,60,.35)'; g.beginPath(); v.forEach((s, i) => i ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1])); g.closePath(); g.fill(); } L.forEach((s, i) => linea(s, L[(i + 1) % L.length], q.cumple ? '#7a5424' : '#c62828', 1.3)); }
      if (q && rotulos && cim.vista === 'pla') { const s = pr([n.x, n.y, n.z]); if (s) txt(`${fmt(q.p.Bx / 10, 1)}×${fmt(q.p.By / 10, 1)}×${fmt(q.p.tp / 10, 1)} · ${textoPernos(q)}${q.C.length ? ' · cart.' : ''}`, s[0], s[1] + 16, q.cumple ? '#1f4e79' : '#c62828', 'center'); }
    }
    if (rotulos && cim.vista !== 'pla' && !(k && k.f === 'r' && repe)) { const s = pr([cx, cy, n.z - r.h]); if (s) { txt(`${k && k.f === 'r' ? 'Común ' : ''}${fix(r.a)}×${fix(r.b)}×${fix(r.h)}`, s[0], s[1] + 14, col, 'center'); if (!r.cumple) txt(motivoZap(r), s[0], s[1] + 28, col, 'center'); } }
  }
}
/* Zapata calculada bajo el ratón, por su nudo: la de delante si hay varias */
function zapataBajo(x, y) {
  if (modo !== 'cim' || cim.vista === 'pla' || !cimValida()) return 0; let r = 0, f = Infinity;
  for (const z of cim.res.zapatas) {
    const n = M.nudo(z.id); if (!n || !z.a || !vis.veNudo(z.id)) continue; const P = esquinasPan(plantaZapata(M, z), n.z), l = [...P, ...P.map(p => [p[0], p[1], p[2] - z.h])].map(p => vis.proyectar(p)); if (!l.every(Boolean)) continue;
    const caras = [[0, 1, 2, 3], [4, 5, 6, 7], ...[0, 1, 2, 3].map(i => [i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i])]; if (!caras.some(c => { let s = 0; return c.every((a, i) => { const p = l[a], q = l[c[(i + 1) % 4]], v = (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]); if (Math.abs(v) < 1e-9) return true; if (!s) s = Math.sign(v); return Math.sign(v) === s; }); })) continue;
    const c = vis.proyectar([n.x, n.y, n.z]), d = c ? Math.hypot(c[0] - x, c[1] - y) : 1e6; if (d < f) { f = d; r = z.id; }
  } return r;
}
const trazo = g => (P, Q, col, w) => { const a = vis.proyectar(P), b = vis.proyectar(Q); if (!a || !b) return; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); };
/* En la vista sólida, la zapata ya calculada sustituye al símbolo del apoyo */
vis.ocultaApoyo = id => vis.op.solido && cimValida() && cim.res.zapatas.some(z => z.id === id && z.a);
const _capaCalc = vis.capaCalculo;
vis.capaCalculo = function (g, lin, txt) {
  const R = cimValida();
  if (modo !== 'cim') { if (R && this.op.solido) dibujarCimentacion(g, txt, false); return _capaCalc.call(this, g, lin, txt); }
  if (R) { dibujarCimentacion(g, txt, true); const mal = cim.vista !== 'pla' && cim.res.zapatas.some(z => !z.cumple); return txt(`Verde: cumple · rojo: no cumple${mal ? ', con el motivo escrito debajo' : ''}`, 120, 20, '#5d4037'); }
  // sin calcular: la medianería con un trazo y la centradora prevista a trazos
  const nz = nudosZapata(M), ids = new Set(nz.map(n => n.id)), linea = trazo(g), L = 0.6, d = 0.25;
  for (const n of nz) {
    if (!vis.veNudo(n.id)) continue; const z = zapataDe(M, n.id), w = pantallaPie(M, n.id), gi = giroZapata(M, n.id), Q = (x, y) => { const p = girarXY([x, y], gi); return [n.x + p[0], n.y + p[1], n.z]; }, [m1, m2] = !w ? [0, 0] : giroPantalla(w).eje === 'x' ? [w.hl, w.he] : [w.he, w.hl], dx = z.sx * (w ? m1 : d), dy = z.sy * (w ? m2 : d);
    if (z.sx) linea(Q(dx, -L - m2), Q(dx, L + m2), '#8d6e63', 3); if (z.sy) linea(Q(-L - m1, dy), Q(L + m1, dy), '#8d6e63', 3);
    for (const [u, f] of [z.sx && [[-z.sx, 0], z.cx], z.sy && [[0, -z.sy], z.cy]].filter(Boolean)) { const q = destinoCentradora(M, n, girarXY(u, gi), f, ids); if (q && vis.veNudo(q.id)) { g.setLineDash([6, 5]); linea([n.x, n.y, n.z], [q.x, q.y, q.z], '#8d6e63', 2.5); g.setLineDash([]); } }
  }
  txt('Trazo marrón: medianería · a trazos: centradora prevista', 120, 20, '#5d4037');
};
