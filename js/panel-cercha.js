/* Catálogo de cerchas: elección del tipo, de los apoyos y vista previa */
'use strict';
let cer = null;
const ultCer = { tipo: 'pratt', h: '1', h0: '0,5', paso: '1', lado: '0', art: true, secs: null };
const PARTES = { sup: 'Cordón superior', inf: 'Cordón inferior', mon: 'Montantes', dia: 'Diagonales' };

function miniCercha(tipo) {
  const c = CERCHAS[tipo], plana = ['pratt', 'howe', 'warren', 'warrenM', 'cruz', 'vierendeel'].includes(tipo), h = plana ? 22 : 34, g = c.gen(c.par ? Math.max(c.min, 6) : 0, h, 14), P = g.nodos.map(([s, y]) => [6 + s * 128, 42 - y]);
  return `<svg viewBox="0 0 140 50" aria-hidden="true"><path d="${g.barras.map(([i, j]) => `M${P[i].map(v => v.toFixed(1)).join(' ')}L${P[j].map(v => v.toFixed(1)).join(' ')}`).join('')}"/><path class="ap" d="M6 42l4 6h-8zM134 42l4 6h-8z"/></svg>`;
}
$('#catCerchas').innerHTML = Object.entries(CERCHAS).map(([k, c]) => `<button type="button" data-cercha="${k}">${miniCercha(k)}<span>${c.nombre}</span></button>`).join('');
const dCer = $('#dCercha');
function abrirCatalogo() { $$('[data-cercha]').forEach(b => b.setAttribute('aria-pressed', !!cer && herr === 'cercha' && b.dataset.cercha === cer.tipo)); dCer.showModal(); }
dCer.querySelector('[data-cerrar]').onclick = () => dCer.close();
$('#catCerchas').addEventListener('click', e => {
  const b = e.target.closest('[data-cercha]'); if (!b) return; dCer.close();
  if (herr === 'cercha') { cer.tipo = b.dataset.cercha; panelCercha(); return ayuda(); }
  if (errSec && !ultCer.secs) return pista('Corrige antes la sección del panel: la cercha parte de ella.', true);
  const s = ultCer.secs || Object.fromEntries(Object.keys(PARTES).map(k => [k, clon(activa())]));
  cer = { ...ultCer, tipo: b.dataset.cercha, secs: { ...s }, A: null, B: null };
  if (sel.nudos.size === 2) [cer.A, cer.B] = [...sel.nudos].map(i => M.pos(i)); // dos nudos ya seleccionados son los apoyos
  sel.nudos.clear(); sel.barras.clear(); usar('cercha');
});
$('#bCercha').onclick = abrirCatalogo;

const puntoTxt = p => { if (!p) return 'sin elegir'; const n = M.nudoEn(p); return (n ? `N${n.id} ` : '') + `(${p.map(v => fmt(v, 2)).join('; ')})`; };
function panelCercha() {
  const c = CERCHAS[cer.tipo], usa = new Set(c.gen(c.min || 0, 1, 1).barras.map(b => b[2])), ent = (t, k) => campo(t, `<input data-z="${k}" inputmode="decimal" value="${esc(cer[k])}">`);
  $('#pSel').innerHTML = `<h2>Cercha: ${c.nombre}</h2><div class="mini">${miniCercha(cer.tipo)}</div><p class="sv">${c.nota}</p><button type="button" data-cer="catalogo">Cambiar de tipo…</button>
    <dl style="margin-top:10px"><dt>Primer apoyo</dt><dd>${puntoTxt(cer.A)}</dd><dt>Segundo apoyo</dt><dd>${puntoTxt(cer.B)}</dd></dl>${cer.A ? '<button type="button" data-cer="reapoyar">Elegir otros apoyos</button>' : ''}<div style="height:8px"></div>` +
    ent(c.h0 ? 'Altura centro (m)' : 'Altura (m)', 'h') + (c.h0 ? ent('En apoyos (m)', 'h0') : '') + (c.par ? ent('Paso (m)', 'paso') : '') +
    campo('Canto hacia', `<select data-z="lado">${opc([['0', 'Arriba'], ['180', 'Abajo'], ['90', 'Un lado'], ['-90', 'El otro lado']], cer.lado)}</select>`) +
    (c.rigida ? '' : campo('Barras interiores', `<select data-z="art">${opc([['1', 'Articuladas'], ['', 'Empotradas']], cer.art ? '1' : '')}</select>`)) +
    `<h3>Secciones</h3>${Object.entries(PARTES).filter(([k]) => usa.has(k)).map(([k, t]) => `<div class="parte"><span>${t}<br><b>${esc(nombreSeccion(cer.secs[k]))}</b></span><button type="button" data-parte="${k}" title="Usar la sección elegida en el panel de abajo">Poner la del panel</button></div>`).join('')}
    <div id="resCer" role="status"></div><div class="acc"><button class="pri" data-cer="crear">Crear cercha</button><button data-cer="cancelar">Cancelar</button></div>`;
  previoCercha();
}
function calcularCercha() {
  if (!cer.A) throw new Error('Pincha el primer apoyo en el dibujo.'); if (!cer.B) throw new Error('Pincha el segundo apoyo.');
  return situarCercha(cer.tipo, cer.A, cer.B, { h: num(cer.h), h0: num(cer.h0), paso: num(cer.paso), lado: Number(cer.lado) });
}
function previoCercha() {
  const d = $('#resCer'), b = $('[data-cer=crear]'); if (!d) return; let r = null, err = '';
  try { r = calcularCercha(); } catch (e) { err = e.message; }
  vis.guia = { lineas: r ? r.barras.map(([i, j]) => [r.puntos[i], r.puntos[j]]) : [], eje: null, centro: cer.B ? null : cer.A }; b.disabled = !r;
  d.innerHTML = r ? `<p style="margin-top:8px"><b>Luz ${fix(r.L)} m</b>${r.n ? `, ${cuenta(r.n, 'tramo', 'tramos')} de ${fix(r.paso, 3)} m.${Math.abs(r.paso - num(cer.paso)) > 0.0005 ? ' El paso se ajusta para repartir la luz en partes iguales.' : ''}` : '.'}</p>` : `<p class="err" style="margin-top:8px">${esc(err)}</p>`;
  vis.pedir();
}
function aplicarCercha() {
  let r; try { r = calcularCercha(); } catch { return; }
  const ids = hacer(() => crearCercha(M, r, cer.secs, cer.art && !CERCHAS[cer.tipo].rigida)); if (!ids) return;
  for (const k in ultCer) ultCer[k] = cer[k]; sel.nudos.clear(); sel.barras = new Set(ids); usar('sel');
}
const ayudaCercha = () => (!cer.A ? 'Pincha el primer apoyo de la cercha: un nudo, una barra o un punto del plano de trabajo.' : !cer.B ? 'Pincha el segundo apoyo.' : 'Ajusta los datos en el panel y pulsa Crear cercha.') + ' Clic derecho o Esc para cancelar.';
function pincharCercha(x, y) {
  if (cer.A && cer.B) return; const q = puntoBajo(x, y); if (!q) return pista('El plano de trabajo se ve de canto. Gira la vista o cambia de plano.', true);
  if (cer.A && V.len(V.sub(q.p, cer.A)) < 0.05) return pista('El segundo apoyo debe ser distinto del primero.', true);
  if (!cer.A) cer.A = q.p; else cer.B = q.p; vis.previo = null; $('#pista').classList.remove('err'); panelCercha(); ayuda();
}
function apuntarCercha(x, y) {
  const q = cer.A && cer.B ? null : puntoBajo(x, y); vis.previo = q ? { ...q, desde: cer.A } : null;
  $('#cursor').textContent = q ? `X ${fix(q.p[0])}   Y ${fix(q.p[1])}   Z ${fix(q.p[2])}${q.tipo === 'nudo' ? '   N' + q.id : ''}` : ''; vis.pedir();
}
$('#pSel').addEventListener('input', e => { const k = e.target.dataset.z; if (!k) return; cer[k] = k === 'art' ? !!e.target.value : e.target.value; previoCercha(); });
$('#pSel').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || herr !== 'cercha') return; const a = b.dataset.cer;
  if (b.dataset.parte) { if (errSec) return pista(errSec, true); cer.secs[b.dataset.parte] = clon(activa()); panelCercha(); }
  else if (a === 'crear') aplicarCercha(); else if (a === 'cancelar') usar('sel'); else if (a === 'catalogo') abrirCatalogo(); else if (a === 'reapoyar') { cer.A = cer.B = null; panelCercha(); ayuda(); }
});
$('#pSel').addEventListener('keydown', e => { if (!e.target.dataset.z) return; if (e.key === 'Escape') usar('sel'); else if (e.key === 'Enter') { e.preventDefault(); aplicarCercha(); } });
