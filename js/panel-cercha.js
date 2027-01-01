/* Catálogo de cerchas: elección del tipo, de los apoyos y vista previa */
'use strict';
let cer = null;
const ultCer = { tipo: 'pratt', h: '1', h0: '0,5', paso: '1', lado: '0', art: true, secs: null, vuelo: '3', rumbo: '0' };
const PARTES = { sup: 'Cordón superior', inf: 'Cordón inferior', mon: 'Montantes', dia: 'Diagonales' };

function miniCercha(tipo) {
  if (CERCHAS_VOL[tipo]) { // pared a la izquierda y canto hacia abajo
    const g = CERCHAS_VOL[tipo].gen(4, 30), P = g.nodos.map(([s, y]) => [14 + s * 118, 8 + y]); return `<svg viewBox="0 0 140 50" aria-hidden="true"><path d="${g.barras.map(([i, j]) => `M${P[i].map(v => v.toFixed(1)).join(' ')}L${P[j].map(v => v.toFixed(1)).join(' ')}`).join('')}"/><path class="ap" d="M6 1h8v48h-8z"/></svg>`;
  }
  const c = CERCHAS[tipo], plana = ['pratt', 'howe', 'warren', 'warrenM', 'cruz', 'vierendeel'].includes(tipo), h = plana ? 22 : 34, g = c.gen(c.par ? Math.max(c.min, 6) : 0, h, 14), P = g.nodos.map(([s, y]) => [6 + s * 128, 42 - y]);
  return `<svg viewBox="0 0 140 50" aria-hidden="true"><path d="${g.barras.map(([i, j]) => `M${P[i].map(v => v.toFixed(1)).join(' ')}L${P[j].map(v => v.toFixed(1)).join(' ')}`).join('')}"/><path class="ap" d="M6 42l4 6h-8zM134 42l4 6h-8z"/></svg>`;
}
$('#catCerchas').innerHTML = [['Entre dos apoyos', CERCHAS], ['En voladizo', CERCHAS_VOL]].map(([t, l]) => `<h3>${t}</h3>${Object.entries(l).map(([k, c]) => `<button type="button" data-cercha="${k}">${miniCercha(k)}<span>${c.nombre}</span></button>`).join('')}`).join('');
const dCer = $('#dCercha');
function abrirCatalogo() { $$('[data-cercha]').forEach(b => b.setAttribute('aria-pressed', !!cer && herr === 'cercha' && b.dataset.cercha === cer.tipo)); dCer.showModal(); }
dCer.querySelector('[data-cerrar]').onclick = () => dCer.close();
$('#catCerchas').addEventListener('click', e => {
  const b = e.target.closest('[data-cercha]'); if (!b) return; dCer.close();
  const vol = k => !!tipoCercha(k).vol, lado = (a, t) => vol(a) === vol(t) ? null : vol(t) ? '180' : '0'; // las de voladizo cuelgan de la línea; las demás suben
  if (herr === 'cercha') { const l = lado(cer.tipo, b.dataset.cercha); if (l !== null) cer.lado = l; cer.tipo = b.dataset.cercha; if (vol(cer.tipo)) medirVuelo(); panelCercha(); return ayuda(); }
  if (errSec && !ultCer.secs) return pista('Corrige antes la sección del panel: la cercha parte de ella.', true);
  const s = ultCer.secs || Object.fromEntries(Object.keys(PARTES).map(k => [k, clon(activa())]));
  cer = { ...ultCer, tipo: b.dataset.cercha, lado: lado(ultCer.tipo, b.dataset.cercha) ?? ultCer.lado, secs: { ...s }, A: null, B: null };
  if (sel.nudos.size === 2) [cer.A, cer.B] = [...sel.nudos].map(i => M.pos(i)); // dos nudos ya seleccionados son los apoyos
  if (vol(cer.tipo)) { if (cer.B && !haySoporte(M, cer.A) && haySoporte(M, cer.B)) [cer.A, cer.B] = [cer.B, cer.A]; if (!cer.A && sel.nudos.size === 1) cer.A = M.pos([...sel.nudos][0]); medirVuelo(); }
  sel.nudos.clear(); sel.barras.clear(); usar('cercha');
});
$('#bCercha').onclick = abrirCatalogo;

const puntoTxt = p => { if (!p) return 'sin elegir'; const n = M.nudoEn(p); return (n ? `N${n.id} ` : '') + `(${p.map(v => fmt(v, 2)).join('; ')})`; };
/* Vuelo y rumbo de un voladizo a partir de su punta, o la punta a partir de ellos */
function medirVuelo() { if (!cer.A || !cer.B) return; const d = V.sub(cer.B, cer.A); cer.vuelo = fmt(Math.hypot(d[0], d[1]), 4); cer.rumbo = fmt(Math.atan2(d[1], d[0]) * 180 / Math.PI, 4); }
function ponerPunta() { const L = num(cer.vuelo), r = num(cer.rumbo) * Math.PI / 180; if (!cer.A || !(L > 0 && L <= 100) || !Number.isFinite(r)) { cer.B = null; return; } cer.B = [cer.A[0] + L * Math.cos(r), cer.A[1] + L * Math.sin(r), cer.B ? cer.B[2] : cer.A[2]]; }
function panelCercha() {
  const c = tipoCercha(cer.tipo), usa = new Set(c.gen(c.min || 0, 1, 1).barras.map(b => b[2])), ent = (t, k) => campo(t, `<input data-z="${k}" inputmode="decimal" value="${esc(cer[k])}">`);
  $('#pSel').innerHTML = `<h2>Cercha: ${c.nombre}</h2><div class="mini">${miniCercha(cer.tipo)}</div><p class="sv">${c.nota}</p><button type="button" data-cer="catalogo">Cambiar de tipo…</button>
    <dl style="margin-top:10px"><dt>${c.vol ? 'Arranque' : 'Primer apoyo'}</dt><dd>${puntoTxt(cer.A)}</dd><dt>${c.vol ? 'Punta' : 'Segundo apoyo'}</dt><dd id="finCer">${puntoTxt(cer.B)}</dd></dl>${cer.A ? `<button type="button" data-cer="reapoyar">${c.vol ? 'Elegir otro sitio' : 'Elegir otros apoyos'}</button>` : ''}<div style="height:8px"></div>` +
    (c.vol ? ent('Vuelo (m)', 'vuelo') + ent('Rumbo (°)', 'rumbo') + '<p class="sv">Rumbo: 0 hacia +X, 90 hacia +Y, 180 hacia −X.</p>' : '') + ent(c.vol ? (cer.tipo === 'volTri' ? 'Canto en el arranque (m)' : 'Canto (m)') : c.h0 ? 'Altura centro (m)' : 'Altura (m)', 'h') + (c.h0 ? ent('En apoyos (m)', 'h0') : '') + (c.par ? ent('Paso (m)', 'paso') : '') +
    campo('Canto hacia', `<select data-z="lado">${opc([['0', 'Arriba'], ['180', 'Abajo'], ['90', 'Un lado'], ['-90', 'El otro lado']], cer.lado)}</select>`) +
    (c.rigida ? '' : campo('Barras interiores', `<select data-z="art">${opc([['1', 'Articuladas'], ['', 'Empotradas']], cer.art ? '1' : '')}</select>`)) +
    `<h3>Secciones</h3>${Object.entries(PARTES).filter(([k]) => usa.has(k)).map(([k, t]) => `<div class="parte"><span>${t}<br><b>${esc(nombreSeccion(cer.secs[k]))}</b></span><button type="button" data-parte="${k}" title="Usar la sección elegida en el panel de abajo">Poner la del panel</button></div>`).join('')}
    <div id="resCer" role="status"></div><div class="acc"><button class="pri" data-cer="crear">Crear cercha</button><button data-cer="cancelar">Cancelar</button></div>`;
  previoCercha();
}
function calcularCercha() {
  const vol = tipoCercha(cer.tipo).vol; if (!cer.A) throw new Error(vol ? 'Pincha el arranque en el dibujo: un punto de un pilar o de un muro.' : 'Pincha el primer apoyo en el dibujo.'); if (!cer.B) throw new Error(vol ? 'Pincha la punta, o escribe el vuelo y el rumbo.' : 'Pincha el segundo apoyo.');
  const o = { h: num(cer.h), h0: num(cer.h0), paso: num(cer.paso), lado: Number(cer.lado) }, r = situarCercha(cer.tipo, cer.A, cer.B, o); if (!vol) return r;
  const a = haySoporte(M, cer.A), b = haySoporte(M, r.otro); return Object.assign(b ? r : situarCercha(cer.tipo, cer.A, cer.B, { ...o, arranque: true }), { aviso: a && b ? '' : `${a ? 'El segundo cordón' : b ? 'El arranque' : 'Ninguno de los dos cordones'} no tiene a qué agarrarse${a || b ? `: en (${(a ? r.otro : cer.A).map(v => fmt(v, 2)).join('; ')}) no hay pilar, muro ni apoyo` : ' en el arranque'}. Un voladizo necesita sujetar los dos.` });
}
function previoCercha() {
  const d = $('#resCer'), b = $('[data-cer=crear]'); if (!d) return; let r = null, err = '';
  try { r = calcularCercha(); } catch (e) { err = e.message; }
  vis.guia = { lineas: r ? r.barras.map(([i, j]) => [r.puntos[i], r.puntos[j]]) : [], eje: null, centro: cer.B ? null : cer.A }; b.disabled = !r;
  d.innerHTML = r ? `<p style="margin-top:8px"><b>${tipoCercha(cer.tipo).vol ? 'Vuelo' : 'Luz'} ${fix(r.L)} m</b>${r.n ? `, ${cuenta(r.n, 'tramo', 'tramos')} de ${fix(r.paso, 3)} m.${Math.abs(r.paso - num(cer.paso)) > 0.0005 ? ` El paso se ajusta para repartir ${tipoCercha(cer.tipo).vol ? 'el vuelo' : 'la luz'} en partes iguales.` : ''}` : '.'}</p>${r.aviso ? `<p class="err">${esc(r.aviso)}</p>` : ''}` : `<p class="err" style="margin-top:8px">${esc(err)}</p>`;
  vis.pedir();
}
function aplicarCercha() {
  let r; try { r = calcularCercha(); } catch { return; }
  const ids = hacer(() => crearCercha(M, r, cer.secs, cer.art && !tipoCercha(cer.tipo).rigida)); if (!ids) return;
  for (const k in ultCer) ultCer[k] = cer[k]; sel.nudos.clear(); sel.barras = new Set(ids); usar('sel');
}
const ayudaCercha = () => (tipoCercha(cer.tipo).vol && !(cer.A && cer.B) ? !cer.A ? 'Pincha el arranque del voladizo: un punto de un pilar, de un muro o de una viga.' : 'Pincha la punta, o escribe el vuelo y el rumbo en el panel.' : !cer.A ? 'Pincha el primer apoyo de la cercha: un nudo, una barra o un punto del plano de trabajo.' : !cer.B ? 'Pincha el segundo apoyo.' : 'Ajusta los datos en el panel y pulsa Crear cercha.') + ' Clic derecho o Esc para cancelar.';
function pincharCercha(x, y) {
  if (cer.A && cer.B) return; const q = puntoBajo(x, y); if (!q) return pista('El plano de trabajo se ve de canto. Gira la vista o cambia de plano.', true);
  if (cer.A && V.len(V.sub(q.p, cer.A)) < 0.05) return pista(tipoCercha(cer.tipo).vol ? 'La punta debe estar separada del arranque.' : 'El segundo apoyo debe ser distinto del primero.', true);
  if (!cer.A) cer.A = q.p; else cer.B = q.p; if (tipoCercha(cer.tipo).vol) medirVuelo(); vis.previo = null; $('#pista').classList.remove('err'); panelCercha(); ayuda();
}
function apuntarCercha(x, y) {
  const q = cer.A && cer.B ? null : puntoBajo(x, y); vis.previo = q ? { ...q, desde: cer.A } : null;
  $('#cursor').textContent = q ? `X ${fix(q.p[0])}   Y ${fix(q.p[1])}   Z ${fix(q.p[2])}${q.tipo === 'nudo' ? '   N' + q.id : ''}` : ''; vis.pedir();
}
$('#pSel').addEventListener('input', e => { const k = e.target.dataset.z; if (!k) return; cer[k] = k === 'art' ? !!e.target.value : e.target.value; if (k === 'vuelo' || k === 'rumbo') { ponerPunta(); $('#finCer').textContent = puntoTxt(cer.B); } previoCercha(); });
$('#pSel').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || herr !== 'cercha') return; const a = b.dataset.cer;
  if (b.dataset.parte) { if (errSec) return pista(errSec, true); cer.secs[b.dataset.parte] = clon(activa()); panelCercha(); }
  else if (a === 'crear') aplicarCercha(); else if (a === 'cancelar') usar('sel'); else if (a === 'catalogo') abrirCatalogo(); else if (a === 'reapoyar') { cer.A = cer.B = null; panelCercha(); ayuda(); }
});
$('#pSel').addEventListener('keydown', e => { if (!e.target.dataset.z) return; if (e.key === 'Escape') usar('sel'); else if (e.key === 'Enter') { e.preventDefault(); aplicarCercha(); } });
