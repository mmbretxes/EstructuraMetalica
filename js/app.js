/* Interfaz */
'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const num = t => { t = String(t).trim().replace(',', '.'); return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : NaN; };
const fix = (v, d = 2) => v.toFixed(d).replace('.', ',');
const fmt = (v, d = 3) => { const s = v.toFixed(d).replace(/\.?0+$/, '').replace('.', ','); return s === '-0' ? '0' : s; };
const clon = o => JSON.parse(JSON.stringify(o));
const CLAVE = 'estructura3d.actual';

const M = new Modelo(), vis = new Visor($('#gl'), $('#capa'), M);
const sel = vis.sel;
let herr = 'sel', desde = null, ultimo = null, tab = 'nudos', plegado = false, avisos = [], modo = 'geo';

/* ---------- Sección para barras nuevas ---------- */
const secs = {
  acero: { mat: 'acero', grado: 'S275', tipo: 'IPE', perfil: 'IPE 200', doble: null },
  hormigon: { mat: 'hormigon', grado: 'HA-25', tipo: 'rect', b: 300, h: 300, hor: HOR_DEF() },
  madera: { mat: 'madera', grado: 'GL24h', tipo: 'rect', b: 140, h: 240 },
  aluminio: { mat: 'aluminio', grado: '6063-T6', tipo: 'tubo', h: 80, b: 40, t: 3 },
};
let mat = 'acero', errSec = '', aluLibre = false, tirLibre = false;
const activa = () => { if (errSec) throw new Error(errSec); return secs[mat]; };
const opc = (l, v) => l.map(o => { const [k, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(k)}"${String(k) === String(v) ? ' selected' : ''}>${esc(t)}</option>`; }).join('');
const campo = (t, h) => `<label class="campo"><span>${t}</span>${h}</label>`;
const entrada = (t, k, v) => campo(t, `<input data-s="${k}" inputmode="decimal" value="${fmt(v)}">`);
const catAlu = s => TUBOS_ALU[s.h === s.b ? 'cuadrado' : 'rectangular'];
const tuboAlu = s => catAlu(s).find(q => q.h === s.h && q.b === s.b && q.t.includes(s.t));

function panelSeccion() {
  const s = secs[mat], Lig = s.tipo === 'L' && PERFILES.L[s.perfil].h === PERFILES.L[s.perfil].b;
  if (Lig && s.doble && s.doble.disp === 'espaldaC') s.doble.disp = 'espalda'; // en lados iguales ambas son la misma
  $('#mats').innerHTML = Object.entries(MATERIALES).map(([k, m]) => `<button type="button" data-mat="${k}" aria-pressed="${k === mat}">${m.nombre}</button>`).join('');
  let h = campo('Clase', `<select data-s="grado">${opc(Object.keys(MATERIALES[mat].grados), s.grado)}</select>`);
  const SERIES = [...SERIES_ACERO, ['RED', 'Tirante redondo'], ['PLE', 'Tirante de chapa']];
  if (esTirante(s)) {
    const red = s.tipo === 'RED', T = TIRANTES, hab = red ? T.RED.includes(s.d) : T.PLE.h.includes(s.h) && T.PLE.t.includes(s.t), libre = tirLibre || !hab, lista = (t, k, l) => campo(t, `<select data-s="${k}">${opc(l.map(v => [v, fmt(v)]), s[k])}</select>`);
    h += campo('Serie', `<select data-s="tipo">${opc(SERIES, s.tipo)}</select>`) + campo('Medidas', `<select data-s="medidas">${opc([['', 'Habituales'], ['1', 'A medida']], libre ? '1' : '')}</select>`);
    if (red) h += libre ? entrada('Diámetro (mm)', 'd', s.d) : lista('Diámetro (mm)', 'd', T.RED);
    else h += libre ? entrada('Ancho (mm)', 'h', s.h) + entrada('Grosor (mm)', 't', s.t) : lista('Ancho (mm)', 'h', T.PLE.h) + lista('Grosor (mm)', 't', T.PLE.t);
  } else if (mat === 'acero') {
    h += campo('Serie', `<select data-s="tipo">${opc(SERIES, s.tipo)}</select>`);
    h += campo('Perfil', `<select data-s="perfil">${opc(Object.keys(PERFILES[s.tipo]), s.perfil)}</select>`);
    h += campo('Disposición', `<select data-s="disp">${opc([['', 'Simple'], ...Object.entries(DOBLES[s.tipo]).filter(([k]) => !(Lig && k === 'espaldaC')).map(([k, t]) => [k, 'Doble: ' + (Lig && k === 'espalda' ? 'en T' : minus(t))])], s.doble ? s.doble.disp : '')}</select>`);
    if (s.doble) h += entrada('Separación (mm)', 'sep', s.doble.sep);
  } else if (mat === 'aluminio') {
    const f = tuboAlu(s), libre = aluLibre || !f;
    h += campo('Forma', `<select data-s="forma">${opc([['cuadrado', 'Cuadrado'], ['rectangular', 'Rectangular'], ['libre', 'A medida']], libre ? 'libre' : s.h === s.b ? 'cuadrado' : 'rectangular')}</select>`);
    if (libre) h += entrada('Alto (mm)', 'h', s.h) + entrada('Ancho (mm)', 'b', s.b) + entrada('Grosor (mm)', 't', s.t);
    else h += campo('Alto × ancho', `<select data-s="tubo">${opc(catAlu(s).map(q => `${q.h}×${q.b}`), `${s.h}×${s.b}`)}</select>`) + campo('Grosor (mm)', `<select data-s="esp">${opc(f.t.map(e => [e, fmt(e)]), s.t)}</select>`);
  } else {
    const [u, k] = mat === 'hormigon' ? ['cm', 10] : ['mm', 1];
    h += campo('Forma', `<select data-s="tipo">${opc([...(s.tipo === 'pant' ? [['pant', 'Muro']] : []), ['rect', 'Rectangular'], ['circ', 'Circular']], s.tipo)}</select>`);
    h += s.tipo === 'pant' ? entrada(`Espesor (${u})`, 'b', s.b / k) + entrada(`Largo (${u})`, 'h', s.h / k) : s.tipo === 'rect' ? entrada(`Ancho (${u})`, 'b', s.b / k) + entrada(`Alto (${u})`, 'h', s.h / k) : entrada(`Diámetro (${u})`, 'd', s.d / k);
    if (mat === 'hormigon') h += camposHor(s);
  }
  $('#camposSec').innerHTML = h; resumenSeccion();
}
function resumenSeccion() {
  const s = secs[mat];
  if (!errSec) try { validarSeccion(s); } catch (e) { errSec = e.message; }
  $('#vistaSec').innerHTML = errSec ? `<p class="err" role="alert">${esc(errSec)}</p>` : dibujoSeccion(s);
  botonAsignar();
}
function botonAsignar() { const n = piezasSel().length, b = $('#asignar'); b.hidden = !n || !!edSec; b.disabled = !!errSec; b.textContent = n === 1 ? 'Asignar a la barra seleccionada' : `Asignar a ${n} barras seleccionadas`; botonSoloHor(); }
/* Con barras de un mismo perfil seleccionadas, el panel muestra ese perfil y lo que se cambia va directo a ellas. Mientras,
   edSec guarda la sección para barras nuevas, que vuelve al panel al quitar la selección */
let edSec = null, pintandoSec = false;
function repintarSeccion() { const a = document.activeElement, k = a && a.closest && a.closest('#camposSec') && (a.dataset.s ? `[data-s="${a.dataset.s}"]` : a.dataset.h && `[data-h="${a.dataset.h}"]`); pintandoSec = true; panelSeccion(); pintandoSec = false; const n = k && $('#camposSec ' + k); if (n) { n.focus(); if (n.select) n.select(); } }
function finEdicion() { if (!edSec) return; const e = edSec; edSec = null; Object.assign(secs, e.secs); ({ mat, errSec, aluLibre, tirLibre } = e); repintarSeccion(); }
function sincSeccion() {
  const bs = modo === 'geo' ? piezasSel() : [], ids = bs.map(b => b.id).join(), k = bs.length ? comun(bs, b => JSON.stringify(b.sec)) : null;
  if (herr !== 'tomar') { if (herr !== 'sel' || k === null) finEdicion(); else {
    if (!edSec) edSec = { mat, errSec, aluLibre, tirLibre, secs: clon(secs) };
    if (edSec.k !== k || edSec.ids !== ids) { if (edSec.ids !== ids) aluLibre = tirLibre = false; edSec.k = k; edSec.ids = ids; const s = JSON.parse(k); mat = s.mat; secs[mat] = s; errSec = ''; repintarSeccion(); }
  } }
  $('#titSec').textContent = edSec ? (bs.length === 1 ? `Sección de la barra B${bs[0].id}` : `Sección de las ${bs.length} barras`) : 'Sección para barras nuevas';
  $('#notaSec').textContent = edSec ? 'Lo que cambies aquí se aplica a la selección.' : bs.length > 1 ? 'Las barras seleccionadas tienen secciones distintas: elige una y pulsa Asignar.' : ''; $('#notaSec').hidden = !$('#notaSec').textContent;
  $('#tomar').textContent = edSec ? 'Copiar la de otra barra del dibujo' : 'Tomar de una barra del dibujo';
}
function aplicarSeccion() { if (!edSec || pintandoSec || errSec) return; const k = JSON.stringify(secs[mat]); if (k === edSec.k) return; edSec.k = k; hacer(() => { const s = JSON.parse(k); if (s.tipo === 'pant') for (const p of piezasSel()) if (esPantalla(p.sec) && p.sec.h !== s.h) largoMuro(M, p.bs[0].id, 0, s.h / 1000); /* con su zapata */ M.asignar([...sel.barras], s); }); refrescar(); }
const seccionNueva = () => edSec ? edSec.secs[edSec.mat] : secs[mat], errNueva = () => edSec ? edSec.errSec : errSec;
function dibujoSeccion(s) {
  const g = geometriaSeccion(s, 6), p = propiedades(s), W = 280, H = 165, k = Math.min(170 / p.b, 112 / p.h), ox = W / 2 - (p.y0 + p.y1) / 2 * k, oy = H / 2 - 6 + (p.z0 + p.z1) / 2 * k;
  const d = P => 'M' + P.map(q => `${(ox + q[0] * k).toFixed(1)} ${(oy - q[1] * k).toFixed(1)}`).join('L') + 'Z', c = colorSeccion(s).map(v => Math.round(v * 255)).join();
  const A = p.A / 100, I = v => { const x = v / 1e4; return x >= 1000 ? Math.round(x).toLocaleString('es-ES') : fix(x, x < 10 ? 2 : 1); };
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Sección ${esc(nombreSeccion(s))}">
    <path d="${g.map(q => d(q.ext) + (q.hueco ? d(q.hueco) : '')).join('')}" fill="rgb(${c})" fill-rule="evenodd" stroke="#17232e"/>
    <path d="M${ox} ${oy}h26M${ox} ${oy}v-26" stroke="#b3261e" stroke-width="1.5"/>
    <g font-size="12" fill="#b3261e" stroke="#eef2f5" stroke-width="3" paint-order="stroke"><text x="${ox + 29}" y="${oy + 4}">y</text><text x="${ox - 3}" y="${oy - 30}">z</text></g>
    <g font-size="12" fill="#17232e"><text x="${W / 2}" y="${oy - p.z0 * k + 17}" text-anchor="middle">${fmt(p.b, 1)} mm</text><text x="${ox + p.y0 * k - 7}" y="${H / 2 - 2}" text-anchor="end">${fmt(p.h, 1)} mm</text></g></svg>
    <dl><dt>Área</dt><dd>${fix(A, A < 100 ? 2 : 1)} cm²</dd><dt>I<sub>y</sub></dt><dd>${I(p.Iy)} cm⁴</dd><dt>I<sub>z</sub></dt><dd>${I(p.Iz)} cm⁴</dd>${p.Iyz ? `<dt>I<sub>máx</sub> / I<sub>mín</sub></dt><dd>${I(p.Imax)} / ${I(p.Imin)} cm⁴</dd>` : ''}<dt>Peso</dt><dd>${fix(p.peso)} kg/m</dd><dt>Módulo E</dt><dd>${p.E.toLocaleString('es-ES')} N/mm²</dd></dl>
    ${esTirante(s) ? '<p class="sv">Trabaja solo a tracción. Siempre articulado en los dos extremos.</p>' : ''}${s.doble ? '<p class="sv">Inercias del conjunto, suponiendo los dos perfiles unidos de forma continua.</p>' : ''}${s.mat === 'hormigon' ? notaHor(s) : ''}`;
}
$('#mats').addEventListener('click', e => { const b = e.target.closest('[data-mat]'); if (b) { mat = b.dataset.mat; errSec = ''; panelSeccion(); $(`[data-mat=${mat}]`).focus(); aplicarSeccion(); } });
$('#camposSec').addEventListener('input', e => {
  const k = e.target.dataset.s, v = e.target.value, s = secs[mat]; if (e.target.dataset.h) return cambioHor(e.target); if (!k) return; errSec = '';
  if (e.target.tagName === 'INPUT') {
    $$('#camposSec input[data-s]').forEach(i => {
      const x = num(i.value), q = i.dataset.s, bien = q === 'sep' ? x >= 0 : x > 0; i.classList.toggle('mal', !bien);
      if (!bien) errSec = q === 'sep' ? 'La separación debe ser un número igual o mayor que cero.' : 'Escribe dimensiones mayores que cero.';
      else if (q === 'sep') s.doble.sep = x; else s[q] = Math.round(x * (mat === 'hormigon' ? 10 : 1) * 1000) / 1000;
    });
    return resumenSeccion();
  }
  if (k === 'grado' || k === 'perfil') s[k] = v;
  else if (k === 'medidas') { tirLibre = !!v; if (!tirLibre) { const cer = (l, x) => l.reduce((a, b) => Math.abs(b - x) < Math.abs(a - x) ? b : a); if (s.tipo === 'RED') s.d = cer(TIRANTES.RED, s.d); else { s.h = cer(TIRANTES.PLE.h, s.h); s.t = cer(TIRANTES.PLE.t, s.t); } } }
  else if (esTirante(s) && 'dht'.includes(k)) s[k] = Number(v);
  else if (k === 'tipo' && mat === 'acero' && (v === 'RED' || v === 'PLE')) secs.acero = v === 'RED' ? { mat, grado: s.grado, tipo: v, d: 16 } : { mat, grado: s.grado, tipo: v, h: 60, t: 6 };
  else if (k === 'tipo' && mat === 'acero') { const s = secs.acero = { mat, grado: secs.acero.grado, tipo: v, perfil: '', doble: null }; s.perfil = { IPE: 'IPE 200', HEB: 'HEB 200', UPE: 'UPE 160', L: 'L 60×6', T: 'T 60×7' }[v] || (l => l[Math.floor(l.length / 3)])(Object.keys(PERFILES[v])); }
  else if (k === 'tipo') { const d = s.tipo === 'pant' ? s.b : s.h || s.d, hor = s.hor ? { hor: s.hor } : {}; secs[mat] = v === 'circ' ? { mat, grado: s.grado, tipo: 'circ', d, ...hor } : { mat, grado: s.grado, tipo: 'rect', b: d, h: d, ...hor }; }
  else if (k === 'disp') s.doble = v ? { disp: v, sep: s.doble ? s.doble.sep : s.tipo === 'L' ? 10 : 0 } : null;
  else if (k === 'forma') { aluLibre = v === 'libre'; if (!aluLibre) { const f = TUBOS_ALU[v].find(q => q.h === 60); Object.assign(s, { h: f.h, b: f.b, t: f.t[0] }); } }
  else if (k === 'tubo') { const f = catAlu(s).find(q => `${q.h}×${q.b}` === v); Object.assign(s, { h: f.h, b: f.b, t: f.t.includes(s.t) ? s.t : f.t[0] }); }
  else if (k === 'esp') s.t = Number(v);
  panelSeccion(); const c = $(`#camposSec [data-s="${k}"]`); if (c) c.focus(); aplicarSeccion();
});
$('#camposSec').addEventListener('change', e => { if (e.target.tagName === 'INPUT') aplicarSeccion(); }); // las medidas, al terminar de escribirlas
$('#asignar').onclick = () => hacer(() => M.asignar([...sel.barras], activa()));

/* ---------- Cambios y refresco ---------- */
function pista(t, err) { const p = $('#pista'); p.textContent = t; p.classList.toggle('err', !!err); clearTimeout(pista.t); if (err) pista.t = setTimeout(ayuda, 6000); }
function ayuda() {
  const nav = 'Clic derecho: opciones. Arrastrar con el derecho: girar; con el central: desplazar. Rueda: zoom.';
  pista({ sel: `Clic para seleccionar, Ctrl para sumar, arrastra para abrir una ventana. ${nav}`, nudo: `Clic en el plano de trabajo para crear un nudo, o sobre una barra para partirla. ${nav}`,
    barra: desde ? 'Elige el nudo final. Clic derecho o Esc para soltar la barra.' : `Clic en el nudo inicial. ${nav}`, tomar: 'Pincha la barra cuya sección quieras usar. Clic derecho o Esc para cancelar.', reparto: 'Pincha en la barra principal para marcar el inicio del reparto. Clic derecho o Esc para cancelar.', copia: herr === 'copia' ? ayudaCopia() : '', cercha: herr === 'cercha' ? ayudaCercha() : '', pantalla: herr === 'pantalla' ? ayudaPantalla() : '', nave: 'Define la nave en el panel y pulsa Crear nave. Puedes girar la vista mientras tanto. Clic derecho o Esc para cancelar.', vista: herr === 'vista' ? ayudaVista() : '', extremo: herr === 'extremo' ? ayudaExtremo() : '', cruz: 'Pincha dos barras opuestas del recuadro, o sus cuatro esquinas. Clic derecho o Esc para terminar.' }[herr]);
}
function hacer(fn) { try { return M.cambiar(fn); } catch (e) { pista(e.message, true); } }
/* Nudo inicial recién creado de una barra sin terminar: {id, ultimo, txt: la obra con él, ant: la obra sin él, fin}.
   Si la barra se abandona, se retira como si no se hubiera creado. */
let provisional = null;
function extremoBarra(n, nuevo) {
  if (desde && desde !== n.id) { M.crearBarra(desde, n.id, activa()); if (provisional) provisional.fin = true; }
  else if (!desde && nuevo) provisional = { id: n.id, ultimo, txt: null, fin: false };
  desde = n.id;
}
function soltarBarra() {
  const p = provisional; provisional = null; desde = null; vis.previo = null;
  if (p && M.nudo(p.id)) {
    if (M.texto() === p.txt && M.pasado[M.pasado.length - 1] === p.ant) { M.deshacer(); M.futuro.pop(); ultimo = p.ultimo && M.nudo(p.ultimo) ? p.ultimo : null; }
    else if (!M.barras.some(b => b.i === p.id || b.j === p.id) && !M.nudo(p.id).ap.some(Boolean)) hacer(() => M.borrar(new Set([p.id]), new Set()));
  }
  refrescar();
}
function deshacer() { if (provisional) soltarBarra(); else M.deshacer(); }
function cambiado() {
  $('#pista').classList.remove('err'); // el cambio se ha hecho: el aviso anterior ya no vale
  for (const [k, l] of [['nudos', M.nudos], ['barras', M.barras]]) { const s = new Set(l.map(q => q.id)); for (const i of [...sel[k]]) if (!s.has(i)) sel[k].delete(i); }
  if (desde && !M.nudo(desde)) desde = null; if (ultimo && !M.nudo(ultimo)) ultimo = null; if (vis.trio) vis.trio = vis.trio.filter(i => M.nudo(i));
  if (typeof cal !== 'undefined' && cal.R) { const v = cal.clave !== claveEstructura(); if (v !== cal.viejo) cal.cache.clear(); cal.viejo = v; }
  if (typeof cim !== 'undefined' && cim.res) cim.vale = cim.clave === claveCimentacion();
  const antes = new Set(avisos.map(a => a.k)); avisos = [...M.comprobar(), ...M.comprobarCargas()]; $('#nombre').value = M.nombre; if (M.aviso) { pista(M.aviso, true); M.aviso = ''; }
  const choque = avisos.find(a => a.k && !antes.has(a.k)); if (choque) { pista(`${choque.texto} Tienes cómo arreglarlo en «Comprobaciones», abajo.`, true); tab = 'comp'; plegado = false; } // un pilar que acaba de quedar metido en un muro
  if (provisional) {
    if (!M.nudo(provisional.id)) provisional = null;
    else if (provisional.fin) { if (M.pasado[M.pasado.length - 1] === provisional.txt) M.pasado.pop(); provisional = null; } // nudo y barra se deshacen juntos
    else if (provisional.txt === null) { provisional.txt = M.texto(); provisional.ant = M.pasado[M.pasado.length - 1]; }
  }
  if (provisional && M.texto() === provisional.txt) return refrescar(); // lo provisional no entra en la copia automática
  try { localStorage.setItem(CLAVE, M.texto()); } catch { pista('No se ha podido guardar la copia automática. Usa Guardar.', true); }
  refrescar();
}
M.alCambiar = cambiado;
let pendUI = 0;
/* La selección abarca siempre barras completas, con todos sus tramos */
function completar() { if (!sel.barras.size) return; const z = new Set(M.barras.filter(b => sel.barras.has(b.id)).map(b => b.pz)); sel.barras = new Set(M.barras.filter(b => z.has(b.pz)).map(b => b.id)); }
function refrescar() { completar(); if (typeof sincVista !== 'undefined') sincVista(); vis.refrescar(); if (!pendUI) pendUI = setTimeout(() => { pendUI = 0; interfaz(); }, 0); }
function interfaz() {
  const a = document.activeElement, k = a && a.dataset && a.dataset.k; // conserva el foco al redibujar
  if (modo === 'cargas') panelCargas(); else if (modo === 'calc') panelCalculo(); else if (modo === 'cim') panelCimentacion(); else panelSeleccion(); sincSeccion(); botonAsignar(); if (typeof pintarVista !== 'undefined') pintarVista(); tablas(); if ($('#dUnion').open) pintarUnion();
  $('#tomar').disabled = !M.barras.length; $('#tomar').setAttribute('aria-pressed', herr === 'tomar');
  $('#deshacer').disabled = !M.pasado.length; $('#rehacer').disabled = !M.futuro.length;
  $$('[data-herr]').forEach(b => b.setAttribute('aria-pressed', b.dataset.herr === herr));
  const r = referencia(); $('#ref').textContent = r ? 'N' + r : 'último nudo'; $('#rel').disabled = !r; if (!r) $('#rel').checked = false;
  $('#anadir').textContent = herr === 'barra' && desde ? 'Añadir barra hasta aquí' : 'Añadir nudo';
  if (k) { const n = $(`[data-k="${k}"]`); if (n && n !== document.activeElement) { n.focus(); if (n.select && n.type !== 'checkbox') n.select(); } }
  if (!$('#pista').classList.contains('err')) ayuda();
}
const referencia = () => herr === 'barra' && desde ? desde : ultimo;

/* ---------- Panel de selección ---------- */
const comun = (l, f) => { const v = f(l[0]); return l.every(x => f(x) === v) ? v : null; };
const piezasSel = () => sel.barras.size ? M.piezas().filter(p => sel.barras.has(p.id)) : [];
const tramos = p => p.bs.length > 1 ? ` · ${p.bs.length} tramos` : '';
const marcados = () => [M.nudos.filter(n => sel.nudos.has(n.id)), M.barras.filter(b => sel.barras.has(b.id))];
/* Orientación del apoyo de los nudos seleccionados */
function panelEje(ns) {
  if (!ns.every(n => n.ap.some(Boolean))) return ''; const uno = ns.length === 1, e = ns[0].ej, k = comun(ns, n => claveEje(n.ej)), ang = comun(ns, n => JSON.stringify(n.ej)) !== null;
  const l = [...CARAS, ...(uno ? opcionesEje(M, ns[0].id) : [['todas', 'Bisectriz de sus barras']]), ['ang', 'Ángulo concreto…']], v = k === null || !l.some(o => o[0] === k) ? '' : k;
  const en = (t, q, x) => campo(t, `<input data-k="${q}" inputmode="decimal" value="${fmt(x, 4)}">`);
  return campo('Plano del apoyo', `<select data-k="eje">${v ? '' : '<option value="">Varios</option>'}${opc(l, v)}</select>`) +
    (ang && e ? (e.t === 'ang' ? en('Inclinación (°)', 'eI', e.i) + en('Rumbo (°)', 'eA', e.a) + '<p class="sv">Inclinación: 0 suelo, 90 pared, 180 techo. Rumbo: hacia dónde mira, 0 = X, 90 = Y.</p>' : '') + en('Giro en su plano (°)', 'eG', e.g) + (e.t === 'ang' ? '' : `<label class="op"><input type="checkbox" data-k="eV"${e.v ? ' checked' : ''}>Apoyar por el lado contrario</label>`) : '');
}
const ponerEje = k => { const [ns] = marcados(); hacer(() => ns.forEach(n => { n.ej = ejeDeClave(M, n, k); })); };
/* Encuentro de barras en los nudos seleccionados */
const opcionesUnion = ns => [['', `General: ${PASOS[M.nud.paso].toLowerCase()}`], ...Object.entries(PASOS), ...(ns.length === 1 ? lineasNudo(M, ns[0].id).map(([k, l]) => [k, `Pasa ${[...new Set(l.map(b => M.nombreBarra(b.id)))].join('–')} (${nombreSeccion(l[0].sec)})`]) : []), ['ejes', 'Sin recortar']];
function ponerUnion(ns, v) { hacer(() => ns.forEach(n => { if (v) n.un = v; else delete n.un; })); }
function panelUnion(ns) {
  const E = encuentros(M).nudos, l = ns.filter(n => E.has(n.id)); if (!l.length) return ''; const v = comun(l, n => n.un || ''), r = l.length === 1 ? E.get(l[0].id) : null, nb = id => M.nombreBarra(id); let t = '';
  if (r) t = r.modo === 'ejes' ? 'Todas llegan al centro del nudo y se solapan.' : `Pasa ${[...new Set(r.pasa.map(nb))].join('–')}${r.inglete ? `, a inglete con ${nb(r.inglete)}` : ''}.${r.cortadas.length ? ` Se cortan ${r.cortadas.map(([id, c]) => `${nb(id)} (a ${fix(c * 100, 1)} cm)`).join(', ')}.` : ''}${r.empalme > 5e-4 ? ` Empalme de pilares a ${fix(r.empalme * 100, 1)} cm sobre el nudo.` : ''}`;
  return campo('Encuentro', `<select data-k="union">${v === null ? '<option value="*" selected>Varios</option>' : ''}${opc(opcionesUnion(l), v)}</select>`) + (t ? `<p class="sv">${esc(t)}</p>` : '');
}
function panelSeleccion() {
  if (herr === 'reparto') return panelReparto();
  if (herr === 'copia') return panelCopia();
  if (herr === 'cercha') return panelCercha();
  if (herr === 'pantalla') return panelPantalla();
  if (herr === 'nave') return panelNave();
  if (herr === 'cruz') return panelCruz();
  const [ns] = marcados(), bs = piezasSel(), p = $('#pSel');
  if (!ns.length && !bs.length) {
    const t = {}; M.barras.forEach(b => { t[b.sec.mat] = (t[b.sec.mat] || 0) + M.largo(b) * propiedades(b.sec).peso; });
    p.innerHTML = `<h2>Estructura</h2><dl><dt>Nudos</dt><dd>${nudosVer().length}</dd><dt>Barras</dt><dd>${M.piezas().length}</dd>${Object.entries(t).map(([m, v]) => `<dt>Peso de ${MATERIALES[m].nombre.toLowerCase()}</dt><dd>${Math.round(v).toLocaleString('es-ES')} kg</dd>`).join('')}</dl>${listaHor()}${M.barras.length ? `<h2>Encuentros en los nudos</h2>${campo('Criterio general', `<select data-k="nudPaso">${opc(Object.entries(PASOS), M.nud.paso)}</select>`)}${campo('Enrase de vigas', `<select data-k="nudEnr">${opc(Object.entries(ENRASES), M.nud.enr)}</select>`)}${campo('Luces de cálculo', `<select data-k="nudCalc">${opc([[1, 'Entre caras (nudo rígido)'], [0, 'Entre ejes']], M.nud.calc)}</select>`)}${M.nud.calc ? '' : '<p class="sv">Las vigas articuladas a un pilar se articulan en su cara también así, para que el pilar reciba ese momento.</p>'}<p class="sv">Las barras que no pasan se cortan en la cara de la que pasa. Sin pilar, pasa la barra continua o la de mayor canto. Se puede cambiar nudo a nudo.</p><p class="sv">Enrase: qué parte de la viga va a la cota del nudo. Con la cara superior, todas quedan a ras aunque tengan distinto canto. No afecta a pilares ni cerchas y se puede cambiar barra a barra.</p>` : ''}`; return;
  }
  let h = ''; gruposExt = new Map();
  if (ns.length) {
    const ap = comun(ns, n => n.ap.join('')), t = ap === null ? '' : tipoApoyo(ns[0].ap);
    h += `<h2>${ns.length === 1 ? 'Nudo N' + ns[0].id : ns.length + ' nudos seleccionados'}</h2>` +
      campo('Apoyo', `<select data-k="apoyo">${t === '' ? '<option value="">Varios</option>' : ''}${opc(Object.keys(APOYOS).map(k => [k, nombreTipo(k, ns[0].ej)]), t)}${t === 'otro' ? '<option selected value="otro">Personalizado</option>' : ''}</select>`) +
      `${panelEje(ns)}<div class="sv">Movimientos impedidos${ns.some(n => n.ej) ? ' en los ejes del apoyo' : ''} (U desplazamiento, G giro)</div><div class="gdl">${['Ux', 'Uy', 'Uz', 'Gx', 'Gy', 'Gz'].map((g, i) => `<label><input type="checkbox" data-k="gdl${i}" data-gdl="${i}"${ns.every(n => n.ap[i]) ? ' checked' : ''}>${g}</label>`).join('')}</div>${ns.length === 1 ? textoNace(ns[0].id) : ''}${panelExtremosNudo(ns)}${panelUnion(ns)}`;
  }
  if (bs.length) {
    const igual = comun(bs, b => JSON.stringify(b.sec)) !== null, g = comun(bs, b => b.giro), L = bs.reduce((a, b) => a + M.largo(b), 0), P = bs.reduce((a, b) => a + M.largo(b) * propiedades(b.sec).peso, 0);
    const mu = bs.length === 1 && esPantalla(bs[0].sec); h += `<h2>${mu ? `Muro B${bs[0].id}` : bs.length === 1 ? `Barra B${bs[0].id} (N${bs[0].i} a N${bs[0].j})` : bs.length + ' barras seleccionadas'}</h2><p>${igual ? `${esc(nombreSeccion(bs[0].sec))}, ${esc(nombreGrado(bs[0].sec))}` : 'Secciones distintas'}${bs.length === 1 ? tramos(bs[0]) : ''}</p>
      <dl><dt>${mu ? 'Alto' : bs.length === 1 ? 'Longitud' : 'Longitud total'}</dt><dd>${fix(L)} m</dd>${bs.length === 1 && Math.abs(largoReal(M, bs[0]) - L) > 5e-4 ? `<dt>Real, con sus cortes</dt><dd>${fix(largoReal(M, bs[0]), 3)} m</dd>` : ''}<dt>Peso</dt><dd>${fix(P, 1)} kg</dd></dl>` +
      campo('Giro sección (°)', `<input data-k="giro" inputmode="decimal" value="${g === null ? '' : fmt(g)}"${g === null ? ' placeholder="Varios"' : ''}>`) +
      (bs.length === 1 && esPantalla(bs[0].sec) ? panelPantallaSel(bs[0]) : '') +
      (bs.every(b => esTirante(b.sec)) ? `<p class="sv">${bs.length === 1 ? 'Tirante: trabaja' : 'Tirantes: trabajan'} solo a tracción, con los extremos articulados.</p>` : panelExtremosBarra(bs));
    if (bs.every(b => !esTirante(b.sec) && Math.abs(M.pos(b.j)[2] - M.pos(b.i)[2]) < 0.8 * M.largo(b))) { const x = comun(bs, b => b.enr || ''), ce = bs.every(b => encuentros(M).cercha.has(b.pz)); h += campo('Enrase', `<select data-k="enr">${x === null ? '<option value="*" selected>Varios</option>' : ''}${opc([['', ce ? 'Eje (cercha)' : `General: ${ENRASES[M.nud.enr].toLowerCase()}`], ...Object.entries(ENRASES)], x)}</select>`); }
    h += `<div class="acc"><button data-a="dividir">Dividir…</button>${bs.length > 1 ? '<button data-a="unirB" title="Une las alineadas y contiguas en una sola barra">Unir alineadas</button>' : ''}${bs.some(b => b.bs.length > 1) ? '<button data-a="separar">Separar en tramos</button>' : ''}${bs.length > 2 ? '<button data-a="reparto">Reparto de barras…</button>' : ''}${igual ? '<button data-a="tomar">Usar su sección en barras nuevas</button>' : ''}</div><div id="dividir" hidden>${campo('Partes iguales', '<input data-k="partes" inputmode="numeric" value="2">')}<button data-a="dividirYa">Dividir</button></div>`;
  }
  p.innerHTML = h + `<div class="acc">${ns.length === 2 && !bs.length ? '<button data-a="unir">Unir con barra</button>' : ''}${ns.length === 1 && !bs.length ? '<button data-a="plano">Plano de trabajo aquí</button>' : ''}<button data-a="mover">Mover o copiar…</button><button data-a="copia">Copiar plano…</button><button data-a="borrar" title="Supr">Borrar</button></div>`;
}
$('#pSel').addEventListener('change', e => {
  const i = e.target, k = i.dataset.k, v = i.value, [ns, bs] = marcados();
  if (k === 'union') { if (v !== '*') ponerUnion(ns, v); }
  else if (k === 'nudPaso') hacer(() => { M.nud.paso = v; });
  else if (k === 'nudEnr') hacer(() => { M.nud.enr = v; });
  else if (k === 'enr') { if (v !== '*') hacer(() => bs.forEach(b => { if (v) b.enr = v; else delete b.enr; })); }
  else if (k === 'nudCalc') hacer(() => { M.nud.calc = +v; });
  else if (k === 'eje' && v) ponerEje(v);
  else if (['eI', 'eA', 'eG'].includes(k)) { const x = num(v); if (Number.isNaN(x) || (k === 'eI' && (x < 0 || x > 180)) || Math.abs(x) > 360) { i.classList.add('mal'); pista(k === 'eI' ? 'La inclinación debe estar entre 0 y 180 grados.' : 'Escribe un ángulo entre −360 y 360 grados.', true); } else hacer(() => ns.forEach(n => { n.ej[{ eI: 'i', eA: 'a', eG: 'g' }[k]] = x; })); }
  else if (k === 'eV') hacer(() => ns.forEach(n => { n.ej.v = i.checked ? 1 : 0; }));
  else if (k === 'apoyo' && APOYOS[v]) hacer(() => ns.forEach(n => { n.ap = [...APOYOS[v].gdl]; }));
  else if (i.dataset.gdl) hacer(() => ns.forEach(n => { n.ap[+i.dataset.gdl] = i.checked ? 1 : 0; }));
  else if (k === 'giro') { const x = num(v); if (Number.isNaN(x)) { i.classList.add('mal'); pista('El giro debe ser un número, en grados.', true); } else hacer(() => bs.forEach(b => { b.giro = x; })); }
});
$('#pSel').addEventListener('click', e => {
  const a = e.target.dataset.a, [ns, bs] = marcados(); if (!a) return;
  if (a === 'borrar') borrarSel(); else if (a === 'reparto') empezarReparto(); else if (a === 'copia') empezarCopia(); else if (a === 'unirB') unirSel(); else if (a === 'separar') separarSel(); else if (a === 'mover') abrirMover();
  else if (a === 'unir') hacer(() => M.crearBarra(ns[0].id, ns[1].id, activa()));
  else if (a === 'plano') planoEnNudo(ns[0].id);
  else if (a === 'tomar') tomarSeccion(bs[0]);
  else if (a === 'dividir') { $('#dividir').hidden = false; $('[data-k=partes]').select(); }
  else if (a === 'dividirYa') { const n = num($('[data-k=partes]').value); if (!Number.isInteger(n) || n < 2 || n > 100) return pista('Escribe un número entero de partes, entre 2 y 100.', true); dividirSel(n); }
});
$('#pSel').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.k === 'partes') $('[data-a=dividirYa]').click(); });
/* Cambia los extremos de las barras completas; null deja ese extremo como está */
function extremos(ri, rj) { const ps = piezasSel(); hacer(() => ps.forEach(p => { if (ri !== null) p.bs[0].ri = ri; if (rj !== null) p.bs[p.bs.length - 1].rj = rj; })); }
function unirSel() { hacer(() => M.unirAlineadas([...sel.barras])); }
function separarSel() { hacer(() => M.separar([...sel.barras])); }
function dividirSel(n) { const ps = piezasSel(); hacer(() => ps.forEach(p => M.dividirPieza(p.id, n))); }
function tomarSeccion(b) { const s = clon(b.sec); if (edSec) { edSec.mat = s.mat; edSec.secs[s.mat] = s; edSec.errSec = ''; return pista(`${nombreSeccion(s)} será la sección de las barras nuevas.`); } mat = s.mat; secs[mat] = s; aluLibre = tirLibre = false; errSec = ''; panelSeccion(); }
/* Modo «tomar»: la siguiente barra pinchada da su sección al panel y se vuelve a la herramienta anterior */
let antesTomar = null;
function empezarTomar() { if (herr === 'tomar') return salirTomar(); antesTomar = [herr, desde, vis.trio]; usar('tomar', true); }
function salirTomar() { const [h, d, t] = antesTomar; vis.resalte = null; usar(h, true); desde = d && M.nudo(d) ? d : null; if (h === 'vista' && t) vis.trio = t.filter(i => M.nudo(i)); }
$('#tomar').onclick = empezarTomar;
const nudosVer = () => M.nudos.filter(n => !n.au); // sin los que pone el programa en el eje de los muros
function todo() { sel.nudos = new Set(nudosVer().map(n => n.id).filter(i => vis.veNudo(i))); sel.barras = new Set(M.barras.map(b => b.id).filter(i => vis.veBarra(i))); refrescar(); }
/* Con el dibujo limitado a un plano no se borra lo seleccionado que no se ve, y se avisa de las barras ocultas que desaparecen con su nudo */
function borrarSel() {
  if (!sel.nudos.size && !sel.barras.size) return;
  if ([...sel.nudos].some(i => !vis.veNudo(i)) || [...sel.barras].some(i => !vis.veBarra(i))) {
    soltarOcultos(); refrescar(); const q = sel.nudos.size + sel.barras.size;
    return pista(`No se borra lo que queda fuera del plano que estás viendo: ${q ? 'se ha quitado de la selección. Repite la orden para borrar el resto.' : 'desmarca «Solo este plano» y vuelve a seleccionarlo.'}`, true);
  }
  const o = M.barras.filter(b => !vis.veBarra(b.id)).map(b => b.id); hacer(() => M.borrar(sel.nudos, sel.barras));
  const hay = new Set(M.barras.map(b => b.id)), n = o.filter(i => !hay.has(i)).length; if (n) pista(`También se ${n > 1 ? `han borrado ${n} barras que no se veían y llegaban` : 'ha borrado una barra que no se veía y llegaba'} a esos nudos. Si no lo querías, pulsa Deshacer.`, true);
}

/* ---------- Tablas ---------- */
function textoEje(n) { const k = claveEje(n.ej), c = CARAS.find(q => q[0] === k); if (c) return c[1]; if (k === 'ang') return `Inclinado ${fmt(n.ej.i, 2)}°, rumbo ${fmt(n.ej.a, 2)}°`; const o = opcionesEje(M, n.id).find(q => q[0] === k); return o ? o[1] : 'Bisectriz de sus barras'; }
function tablas() {
  const t = (k, s) => { const b = $(`[data-tab=${k}]`); b.textContent = s; b.setAttribute('aria-selected', k === tab && !plegado); };
  t('nudos', `Nudos (${nudosVer().length})`); t('barras', `Barras (${M.piezas().length})`); t('comp', `Comprobaciones (${avisos.length})`); $('[data-tab=comp]').classList.toggle('mal', avisos.some(a => a.nivel === 'error')); t('cargas', `Cargas (${M.cargas.length})`); t('comb', 'Combinaciones'); t('res', 'Esfuerzos'); t('reac', 'Reacciones'); t('diag', 'Diagramas'); t('ace', 'Perfiles'); t('uni', 'Uniones'); t('cim', 'Cimentación'); t('pla', 'Placas');
  $('#plegar').textContent = plegado ? 'Mostrar tablas' : 'Ocultar tablas'; const z = $('#tabla'); z.hidden = plegado; if (plegado) return;
  const y = z.scrollTop;
  if (tab === 'nudos') z.innerHTML = M.nudos.length ? `<table><thead><tr><th>Nudo</th><th class="n">X (m)</th><th class="n">Y (m)</th><th class="n">Z (m)</th><th>Apoyo</th><th>Plano del apoyo</th></tr></thead><tbody>${nudosVer().map(n => `<tr data-n="${n.id}"${sel.nudos.has(n.id) ? ' class="sel"' : ''}><td>N${n.id}</td>${['x', 'y', 'z'].map(c => `<td class="n"><input data-k="n${n.id}${c}" data-c="${c}" inputmode="decimal" aria-label="${c.toUpperCase()} de N${n.id}" value="${fmt(n[c], 4)}"></td>`).join('')}<td>${n.ap.some(Boolean) ? nombreApoyo(n) : ''}</td><td>${n.ap.some(Boolean) ? esc(textoEje(n)) : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="vacio">Todavía no hay nudos. Elige Nudo o Barra y haz clic en la rejilla, o escribe las coordenadas aquí encima.</p>';
  else if (tab === 'barras') z.innerHTML = M.barras.length ? `<table><thead><tr><th>Barra</th><th>Inicio</th><th>Final</th><th>Material</th><th>Sección</th><th class="n">Longitud (m)</th><th class="n">Tramos</th><th class="n">Peso (kg)</th><th class="n">Giro (°)</th><th>Extremos sin empotrar</th></tr></thead><tbody>${M.piezas().map(b => { const L = M.largo(b); return `<tr data-b="${b.id}"${sel.barras.has(b.id) ? ' class="sel"' : ''}><td>B${b.id}</td><td>N${b.i}</td><td>N${b.j}</td><td>${MATERIALES[b.sec.mat].nombre} ${esc(nombreGrado(b.sec))}</td><td>${esc(nombreSeccion(b.sec))}</td><td class="n">${fix(L, 3)}</td><td class="n">${b.bs.length}</td><td class="n">${fix(L * propiedades(b.sec).peso, 1)}</td><td class="n"><input data-k="b${b.id}g" data-c="giro" inputmode="decimal" aria-label="Giro de B${b.id}" value="${fmt(b.giro)}"></td><td>${esTirante(b.sec) ? 'Tirante, solo tracción' : [0, 1].map(l => (t => t && `N${l ? b.j : b.i} ${EXTREMOS[t].toLowerCase()}`)(tipoExtremo(l ? b.rj : b.ri))).filter(Boolean).join(', ')}</td></tr>`; }).join('')}</tbody></table>` : '<p class="vacio">Todavía no hay barras.</p>';
  else if (tab === 'cargas') z.innerHTML = tablaCargas(); else if (tab === 'comb') z.innerHTML = tablaComb(); else if (tab === 'res') z.innerHTML = tablaEsfuerzos(); else if (tab === 'reac') z.innerHTML = tablaReacciones(); else if (tab === 'diag') z.innerHTML = tablaDiagramas(); else if (tab === 'ace') z.innerHTML = tablaAcero(); else if (tab === 'uni') z.innerHTML = tablaUniones(); else if (tab === 'cim') z.innerHTML = tablaCimentacion(); else if (tab === 'pla') z.innerHTML = tablaPlacas();
  else z.innerHTML = avisos.length ? avisos.map((a, i) => `<div class="av ${a.nivel}"><b>${a.nivel === 'error' ? 'Error' : 'Aviso'}</b><span>${esc(a.texto)}</span>${a.nudos.length || a.barras.length ? `<button data-ver="${i}">Seleccionar</button>` : ''}${a.arreglo ? `<button data-arr="${i}">${esc(a.boton)}</button>` : ''}${(a.otros || []).map((o, k) => `<button data-arr="${i}" data-otro="${k}">${esc(o[0])}</button>`).join('')}</div>`).join('') : `<p class="vacio">${M.nudos.length ? 'Geometría correcta: sin nudos duplicados, cruces sin nudo ni partes sin apoyo.' : 'Nada que comprobar todavía.'}</p>`;
  z.scrollTop = y;
}
$('#pest').addEventListener('click', e => { const t = e.target.dataset.tab; if (t) { tab = t; plegado = false; $('#tabla').scrollTop = 0; } else if (e.target.id === 'plegar') plegado = !plegado; else return; tablas(); });
$('#tabla').addEventListener('click', e => {
  const d = e.target.dataset;
  if (d.arr) return hacer(d.otro ? avisos[d.arr].otros[d.otro][1] : avisos[d.arr].arreglo);
  if (d.ver) { sel.nudos = new Set(avisos[d.ver].nudos); sel.barras = new Set(avisos[d.ver].barras); return refrescar(); }
  const tr = e.target.closest('tbody tr'); if (!tr || e.target.tagName === 'INPUT' || !(tr.dataset.n || tr.dataset.b)) return;
  elegir(tr.dataset.n ? 'nudos' : 'barras', +(tr.dataset.n || tr.dataset.b), e.ctrlKey || e.shiftKey);
});
$('#tabla').addEventListener('change', e => {
  const i = e.target, tr = i.closest('tr'), v = num(i.value); if (!i.dataset.c) return;
  if (Number.isNaN(v) || Math.abs(v) > 1e4) { i.classList.add('mal'); return pista('Escribe un número, por ejemplo 3,50.', true); }
  hacer(() => { if (tr.dataset.n) M.nudo(+tr.dataset.n)[i.dataset.c] = v; else M.pieza(+tr.dataset.b).bs.forEach(b => { b.giro = v; }); });
});
function elegir(k, id, sumar) {
  if (sumar && k === 'barras' && sel.barras.has(id)) { M.pieza(id).bs.forEach(b => sel.barras.delete(b.id)); return refrescar(); }
  if (!sumar) { const ya = sel[k].has(id) && sel.nudos.size + piezasSel().length === 1; sel.nudos.clear(); sel.barras.clear(); if (!ya) sel[k].add(id); }
  else if (!sel[k].delete(id)) sel[k].add(id);
  refrescar();
}

/* ---------- Plano de trabajo y coordenadas ---------- */
function ponerPlano(t, c) { vis.plano = { tipo: t, cota: c }; $('#plano [value=libre]').hidden = true; $('#cota').closest('label').hidden = false; $('#plano').value = t; $('#cota').value = fmt(c); $('#cota').classList.remove('mal'); $('#lcota').textContent = { XY: 'Z', XZ: 'Y', YZ: 'X' }[t]; vis.refrescar(); }
/* Plano cualquiera, el de una vista por tres nudos: {p, n, u, v} */
function ponerPlanoLibre(L) { vis.plano = { tipo: 'libre', ...L }; $('#plano [value=libre]').hidden = false; $('#plano').value = 'libre'; $('#cota').closest('label').hidden = true; vis.refrescar(); }
/* Plano de trabajo paralelo al actual que pasa por un nudo */
function planoEnNudo(id) { const p = M.pos(id), q = vis.plano, L = ejesTrabajo(q); if (vis.vp && Math.abs(V.dot(V.sub(p, L.p), L.n)) >= 2 * TOL) dejarVista(); if (q.tipo === 'libre') ponerPlanoLibre({ p, n: L.n, u: L.u, v: L.v }); else ponerPlano(q.tipo, p[PLANOS[q.tipo].n]); pintarVista(); }
$('#plano').onchange = e => { const t = e.target.value; dejarVista(); ponerPlano(t, 0); };
const leer = (i, ok = () => true) => { const v = num(i.value), b = !Number.isNaN(v) && Math.abs(v) <= 1e4 && ok(v); i.classList.toggle('mal', !b); return b ? v : null; };
const paso = () => { const p = num($('#paso').value); return $('#ajuste').checked && p > 0 ? p : 0; };
$('#cota').oninput = e => { const v = leer(e.target); if (v !== null) { dejarVista(); vis.plano.cota = v; vis.refrescar(); } };
$('#paso').oninput = e => leer(e.target, v => v > 0);
$('#coord').onsubmit = e => {
  e.preventDefault(); if (['cota', 'paso', 'ajuste'].includes(document.activeElement.id)) return;
  const v = ['#cx', '#cy', '#cz'].map(s => leer($(s))); if (v.includes(null)) return pista('Revisa las coordenadas: deben ser números en metros.', true);
  const r = referencia(), p = $('#rel').checked && r ? V.add(M.pos(r), v) : v;
  hacer(() => { const sn = M.sn, n = nudoConectado(p); if (herr === 'barra') extremoBarra(n, n.id >= sn); ultimo = n.id; });
  $('#cx').focus(); $('#cx').select();
};
const nudoConectado = p => M.conectar(p);

/* ---------- Ratón ---------- */
const capa = $('#capa'); let arr = null;
const xy = e => { const r = capa.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
/* Punto señalado, por prioridad: nudo, barra (ajustada al paso o al centro), pantalla (en su plano medio), plano de trabajo */
function puntoBajo(x, y) {
  const n = vis.nudoBajo(x, y); if (n) return { tipo: 'nudo', id: n.id, p: [n.x, n.y, n.z] };
  const tr = vis.barraBajo(x, y, false, q => !esTirante(q.sec) && !esPantalla(q.sec)), b = tr && M.pieza(tr.id), s = paso(); // se mide sobre la barra completa
  if (b) {
    let t = vis.puntoEnBarra(b, x, y);
    if (t !== null) {
      const a = M.pos(b.i), u = V.sub(M.pos(b.j), a), L = V.len(u);
      if (s) { const d = t * L, r = Math.round(d / s) * s; t = (Math.abs(d - L / 2) <= Math.abs(d - r) ? L / 2 : r) / L; }
      if (t > 1e-6 && t < 1 - 1e-6) return { tipo: 'barra', id: b.id, p: V.add(a, V.mul(u, t)) };
    }
  }
  const p = vis.enPlano(x, y), w = vis.pantallaBajo(x, y, p), h = w && puntoEnPantalla(w, vis.rayo(x, y), s, p); if (h) return { tipo: 'pantalla', id: M.pieza(w.b.id).id, p: h.p };
  return p && { tipo: 'plano', p: s ? vis.ajustar(p, s) : p };
}
function apuntar(x, y) {
  if (herr === 'reparto') return apuntarReparto(x, y);
  if (herr === 'copia') return apuntarCopia(x, y);
  if (herr === 'cercha') return apuntarCercha(x, y);
  if (herr === 'pantalla') return apuntarPantalla(x, y);
  if (herr === 'nave') return;
  if (herr === 'vista') return apuntarVista(x, y);
  if (herr === 'cruz') return apuntarCruz(x, y);
  if (herr === 'extremo') return apuntarExtremo(x, y);
  if (herr === 'sel') capa.style.cursor = asaBajo(x, y) ? 'grab' : 'default';
  if (herr === 'tomar') { const b = vis.barraBajo(x, y, true); vis.previo = null; vis.resalte = b ? b.id : null; $('#cursor').textContent = b ? `${M.nombreBarra(b.id)}   ${nombreSeccion(b.sec)}, ${b.sec.grado}` : ''; return vis.pedir(); }
  const q = herr === 'sel' ? null : puntoBajo(x, y);
  vis.previo = q ? { ...q, desde: herr === 'barra' && desde ? M.pos(desde) : null } : null;
  $('#cursor').textContent = q ? `X ${fix(q.p[0])}   Y ${fix(q.p[1])}   Z ${fix(q.p[2])}${q.tipo === 'nudo' ? '   N' + q.id : q.tipo === 'barra' ? '   sobre B' + q.id : q.tipo === 'pantalla' ? '   en el muro B' + q.id : ''}` : ''; vis.pedir();
}
capa.addEventListener('contextmenu', e => e.preventDefault());
capa.addEventListener('pointerdown', e => {
  e.preventDefault(); capa.focus({ preventScroll: true }); try { capa.setPointerCapture(e.pointerId); } catch { /* puntero sintético */ }
  const [x, y] = xy(e); arr = { x, y, x0: x, y0: y, modo: e.button === 2 && !e.shiftKey ? 'girar' : e.button === 0 ? 'clic' : 'mover', movido: false, asa: e.button === 0 ? asaBajo(x, y) : null };
});
capa.addEventListener('pointermove', e => {
  const [x, y] = xy(e); if (!arr) return apuntar(x, y);
  if (Math.hypot(x - arr.x0, y - arr.y0) > 4) arr.movido = true;
  if (arr.modo === 'girar' && !arr.movido) return; // aún puede ser un clic derecho
  if (arr.modo === 'girar') vis.orbitar(x - arr.x, y - arr.y); else if (arr.modo === 'mover') vis.desplazar(x - arr.x, y - arr.y);
  else if (arr.asa) { const w = arr.movido && muroSel(); if (w) { capa.style.cursor = 'grabbing'; previoExtremo(w, arr.asa, x, y); } } else if (herr !== 'sel' && !(herr === 'copia' && cop.pick === 'parte')) apuntar(x, y); else if (arr.movido) { vis.ventana = [arr.x0, arr.y0, x, y]; vis.pedir(); }
  arr.x = x; arr.y = y;
});
function dejarAsa() { if (arr && arr.asa) { vis.guia = null; mur.L = null; $('#cursor').textContent = ''; capa.style.cursor = 'default'; } arr = null; vis.pedir(); }
capa.addEventListener('pointercancel', () => { vis.ventana = null; dejarAsa(); });
capa.addEventListener('pointerleave', () => { if (!arr) { vis.previo = vis.resalte = null; $('#cursor').textContent = ''; vis.pedir(); } });
capa.addEventListener('pointerup', e => {
  const a = arr; arr = null; if (!a) return; const [x, y] = xy(e);
  if (a.modo === 'girar' && !a.movido) return clicDerecho(x, y, e.clientX, e.clientY);
  if (a.modo !== 'clic') return; const sumar = e.ctrlKey || e.shiftKey;
  if (a.asa && muroSel()) { capa.style.cursor = 'default'; if (a.movido) return soltarExtremo(muroSel(), a.asa); if (!sumar && !vis.nudoElegido(x, y)) return empezarExtremo(a.asa); }
  if (herr === 'sel') {
    if (vis.ventana) { const v = vis.enVentana(vis.ventana); vis.ventana = null; if (!sumar) { sel.nudos.clear(); sel.barras.clear(); } v.nudos.forEach(i => sel.nudos.add(i)); v.barras.forEach(i => sel.barras.add(i)); return refrescar(); }
    const n = vis.nudoElegido(x, y), b = !n && vis.barraBajo(x, y, true);
    const z = !n && !b && zapataBajo(x, y); if (n) elegir('nudos', n.id, sumar); else if (b) elegir('barras', b.id, sumar); else if (z) elegir('nudos', z, sumar); else if (!sumar) { sel.nudos.clear(); sel.barras.clear(); refrescar(); }
    return;
  }
  if (herr === 'reparto') return pincharReparto(x, y);
  if (herr === 'cercha') return pincharCercha(x, y);
  if (herr === 'pantalla') return pincharPantalla(x, y);
  if (herr === 'nave') return;
  if (herr === 'vista') return pincharVista(x, y);
  if (herr === 'cruz') return pincharCruz(x, y);
  if (herr === 'extremo') return pincharExtremo(x, y);
  if (herr === 'copia') { if (vis.ventana) { const v = vis.ventana; vis.ventana = null; return ventanaCopia(v); } return pincharCopia(x, y); }
  if (herr === 'tomar') { const b = vis.barraBajo(x, y, true); if (!b) return pista('Ahí no hay ninguna barra. Pincha sobre una.', true); if (edSec) hacer(() => M.asignar([...sel.barras], clon(b.sec))); else tomarSeccion(b); return salirTomar(); }
  const q = puntoBajo(x, y); if (!q) return pista('El plano de trabajo se ve de canto. Gira la vista o cambia de plano.', true);
  hacer(() => {
    const sn = M.sn, n = q.tipo === 'nudo' ? M.nudo(q.id) : nudoConectado(q.p);
    if (herr === 'barra') extremoBarra(n, n.id >= sn);
    ultimo = n.id;
  });
  apuntar(x, y);
});
capa.addEventListener('wheel', e => { e.preventDefault(); vis.zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode ? 30 : 1))) * 0.0015), ...xy(e)); }, { passive: false });

/* ---------- Órdenes ---------- */
const cruzActiva = () => typeof cru !== 'undefined' && cru !== null;
function usar(h, conservar) { if (h !== 'sel' && h !== 'tomar') finEdicion(); if (!conservar) soltarBarra(); if (herr !== h && h !== 'tomar' && cruzActiva()) dejarCruz(); herr = h; if (h !== 'sel' && h !== 'vista' && modo !== 'geo') ponerModo('geo'); if (h === 'nave') dejarVista(); desde = null; vis.previo = vis.resalte = vis.reparto = vis.guia = null; vis.trio = h === 'vista' ? [] : null; $('#cursor').textContent = ''; capa.style.cursor = h === 'sel' ? 'default' : 'crosshair'; $('#pista').classList.remove('err'); refrescar(); }
$$('[data-herr]').forEach(b => { b.onclick = () => usar(b.dataset.herr); });
$$('[data-vista]').forEach(b => { b.onclick = () => { const v = b.dataset.vista, t = { planta: 'XY', alzado: 'XZ', perfil: 'YZ' }[v]; vis.vista(v); if (t && t !== vis.plano.tipo) ponerPlano(t, 0); refrescar(); }; });
$('#encuadrar').onclick = () => vis.encuadrar();
$$('[data-op]').forEach(c => { c.checked = vis.op[c.dataset.op]; c.onchange = () => { vis.op[c.dataset.op] = c.checked; vis.refrescar(); }; });
$('#deshacer').onclick = deshacer; $('#rehacer').onclick = () => M.rehacer();
$('#nombre').onchange = e => { const v = e.target.value.trim() || 'Sin nombre'; hacer(() => { M.nombre = v; }); };
$('#nuevo').onclick = () => { soltarBarra(); hacer(() => M.vaciar()); usar('sel'); ponerPlano('XY', 0); vis.vista('3D'); };
function guardar() {
  if (provisional) soltarBarra();
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(M.datos(), null, 1)], { type: 'application/json' }));
  a.download = M.nombre.replace(/[\\/:*?"<>|]/g, '_') + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
$('#guardar').onclick = guardar;
$('#abrir').onclick = () => $('#archivo').click();
$('#archivo').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const t = await f.text(); soltarBarra(); M.cambiar(() => M.cargar(t)); sel.nudos.clear(); sel.barras.clear(); usar('sel'); vis.vista('3D');
  } catch (x) { pista('No se puede abrir: ' + (x instanceof SyntaxError ? 'el archivo no es válido' : x.message) + '.', true); }
  e.target.value = '';
};

function dialogo(id, alAceptar) {
  const d = $(id), err = d.querySelector('.err'); d.querySelector('[data-cerrar]').onclick = () => d.close();
  d.querySelector('form').onsubmit = e => { e.preventDefault(); try { alAceptar(); d.close(); } catch (x) { err.textContent = x.message; } };
  return () => { err.textContent = ''; d.showModal(); };
}
function vanos(t, nombre, vacio) {
  const R = [];
  for (const q of t.trim().split(/[\s;]+/).filter(Boolean)) {
    const m = q.split(/[x×*]/i), n = m.length === 2 ? num(m[0]) : 1, l = num(m[m.length - 1]);
    if (m.length > 2 || !Number.isInteger(n) || n < 1 || n > 50 || !(l > 0 && l <= 1000)) throw new Error(`${nombre}: no se entiende «${q}». Ejemplo válido: 3×5 4,5`);
    for (let i = 0; i < n; i++) R.push(l);
  }
  if (!R.length && !vacio) throw new Error(`${nombre}: escribe al menos una medida.`); return R;
}
$('#bEntramado').onclick = dialogo('#dEntramado', () => {
  const X = vanos($('#eX').value, 'Vanos en X', true), Y = vanos($('#eY').value, 'Vanos en Y', true), Z = vanos($('#eZ').value, 'Alturas en Z'), o = $('#eO').value.trim().split(/[\s;]+/).map(num);
  if (o.length !== 3 || o.some(Number.isNaN)) throw new Error('Origen: escribe tres números separados por espacios.');
  if ((X.length + 1) * (Y.length + 1) * (Z.length + 1) > 1000) throw new Error('El entramado supera los 1.000 nudos. Reduce los vanos.');
  const s = activa(); if (esTirante(s)) throw new Error('La sección del panel es un tirante. Elige antes un perfil para pilares y vigas.'); M.cambiar(() => M.entramado(o, X, Y, Z, s, s, $('#eA').value)); vis.vista('3D');
});
const abrirMover = dialogo('#dMover', () => {
  const v = ['#mX', '#mY', '#mZ'].map(s => num($(s).value)); if (v.some(Number.isNaN)) throw new Error('Los desplazamientos deben ser números en metros.'); if (!v.some(Boolean)) throw new Error('Escribe algún desplazamiento distinto de cero.');
  if ($('[name=mc]:checked').value === 'mover') return M.cambiar(() => M.mover(sel.nudos, sel.barras, v));
  const n = num($('#mN').value), unir = $('#mU').checked; if (!Number.isInteger(n) || n < 1 || n > 100) throw new Error('El número de copias debe ser un entero entre 1 y 100.');
  const s = unir ? activa() : null; M.cambiar(() => M.copiar(sel.nudos, sel.barras, v, n, unir, s));
});
$$('[name=mc]').forEach(r => { r.onchange = () => { $('#soloCopia').hidden = $('[name=mc]:checked').value === 'mover'; }; });

document.addEventListener('keydown', e => {
  if ($('dialog[open]')) return; const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey, enCampo = e.target.matches('input:not([type=checkbox]),select');
  if (c && k === 's') { e.preventDefault(); if (enCampo) e.target.blur(); return guardar(); }
  if (enCampo) return;
  if (c && k === 'z') { e.preventDefault(); e.shiftKey ? M.rehacer() : deshacer(); } else if (c && k === 'y') { e.preventDefault(); M.rehacer(); }
  else if (c && k === 'a') { e.preventDefault(); todo(); }
  else if (c || e.altKey) return;
  else if (k === 'escape') { if (arr && arr.asa) dejarAsa(); else if (herr === 'tomar') salirTomar(); else if (desde) soltarBarra(); else if (herr !== 'sel') usar('sel'); else { sel.nudos.clear(); sel.barras.clear(); refrescar(); } }
  else if (k === 'delete') borrarSel(); else if (k === 's') usar('sel'); else if (k === 'n') usar('nudo'); else if (k === 'b') usar('barra'); else if (k === 'f') vis.encuadrar();
});

/* ---------- Arranque ---------- */
let errIni = '';
try { const t = localStorage.getItem(CLAVE); if (t) M.cargar(t); } catch { errIni = 'La copia automática anterior no se ha podido leer.'; }
$('#nombre').value = M.nombre; avisos = [...M.comprobar(), ...M.comprobarCargas()]; panelSeccion(); usar('sel'); ponerPlano('XY', 0); vis.vista('3D');
if (!vis.gl) errIni = 'Este navegador no ofrece WebGL: se muestran solo los ejes de las barras.';
if (errIni) pista(errIni, true);
