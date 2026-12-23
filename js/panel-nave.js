/* Generador de naves: panel y vista previa */
'use strict';
let nav = null, navT = 0;
const ultNave = { n: '1', luz: '15', alt: '5', cub: 'v2', h: '1,5', h0: '0,8', paso: '1,5', porticos: '5', sep: '5', correas: true, intereje: '1,5', cruces: true, planos: true, apoyo: 'empotrado', origen: '0 0 0', esc: false, filas: [], secs: null };
const CUB_VANO = { v2: 'Viga a dos aguas', v0: 'Viga recta (horizontal o a un agua)' };
/* Datos de cada vano, completados hasta el número pedido con los del último */
function filasNave() {
  const n = num(nav.n), L = nav.luz.trim().split(/[\s;]+/), A = nav.alt.trim().split(/[\s;]+/); if (!Number.isInteger(n) || n < 1 || n > 20) return nav.filas;
  while (nav.filas.length < n) { const i = nav.filas.length, u = nav.filas[i - 1]; nav.filas.push(u ? { ...u } : { luz: L[i] || L[0], hi: A[i] || A[0], hd: A[i + 1] || A[0], cub: nav.cub === 'v2t' ? 'v2' : nav.cub === 'v1t' || nav.cub === 'v1' ? 'v0' : nav.cub, h: nav.h, h0: nav.h0, paso: nav.paso }); }
  return nav.filas.slice(0, n);
}
function empezarNave() { nav = { ...ultNave, filas: clon(ultNave.filas), secs: clon(ultNave.secs || SECS_NAVE()) }; sel.nudos.clear(); sel.barras.clear(); usar('nave'); previoNave(true); }
$('#bNave').onclick = empezarNave;

function leerNave() {
  const n = num(nav.n), N = num(nav.porticos); if (!Number.isInteger(n) || n < 1 || n > 20) throw new Error('Número de vanos: escribe un entero entre 1 y 20.'); if (!Number.isInteger(N) || N < 1 || N > 60) throw new Error('Número de pórticos: escribe un entero entre 1 y 60.');
  const lista = (t, k, nombre, que) => { const l = t.trim().split(/[\s;]+/).filter(Boolean).map(num); if (!l.length || l.some(v => !(v > 0 && v <= 200))) throw new Error(`${nombre}: escribe números mayores que cero.`); if (l.length === 1) return Array(k).fill(l[0]); if (l.length !== k) throw new Error(`${nombre}: escribe un valor para todos, o ${k} separados por espacios (${que}).`); return l; };
  const pos = (k, nombre) => { const v = num(nav[k]); if (!(v > 0)) throw new Error(`${nombre}: escribe un número mayor que cero.`); return v; }, cer = nav.cub.startsWith('c:') && CERCHAS[nav.cub.slice(2)], o = nav.origen.trim().split(/[\s;]+/).map(num);
  if (o.length !== 3 || o.some(Number.isNaN)) throw new Error('Origen: escribe tres números separados por espacios.');
  if (nav.esc) {
    const vanos = filasNave().map((f, i) => { const v = (k, t) => { const x = num(f[k]); if (!(x > 0 && x <= 200)) throw new Error(`Vano ${i + 1}, ${t}: escribe un número mayor que cero.`); return x; }, c = f.cub.startsWith('c:') && CERCHAS[f.cub.slice(2)]; return { luz: v('luz', 'luz'), hi: v('hi', 'altura izquierda'), hd: v('hd', 'altura derecha'), cub: f.cub, h: f.cub === 'v0' ? 0 : v('h', 'altura de la cubierta'), h0: c && c.h0 ? v('h0', 'altura en apoyos') : 0, paso: c && c.par ? v('paso', 'paso') : 1 }; });
    return { vanos, cub: 'v2', h: 0, porticos: N, sep: N > 1 ? pos('sep', 'Separación entre pórticos') : 1, intereje: nav.correas && N > 1 && vanos.some(v => !v.cub.startsWith('c:')) ? pos('intereje', 'Separación entre correas') : 1, correas: nav.correas, cruces: nav.cruces, planos: nav.planos, apoyo: nav.apoyo, origen: o };
  }
  return { luces: lista(nav.luz, n, 'Luz de los vanos', 'uno por vano'), alturas: lista(nav.alt, n + 1, 'Altura de los pilares', 'uno por fila de pilares'), cub: nav.cub, h: nav.cub === 'v0' ? 0 : pos('h', 'Altura de la cubierta'), h0: cer && cer.h0 ? pos('h0', 'Altura en los apoyos') : 0, paso: cer && cer.par ? pos('paso', 'Paso de la cercha') : 1,
    porticos: N, sep: N > 1 ? pos('sep', 'Separación entre pórticos') : 1, intereje: nav.correas && !cer && N > 1 ? pos('intereje', 'Separación entre correas') : 1, correas: nav.correas, cruces: nav.cruces, planos: nav.planos, apoyo: nav.apoyo, origen: o };
}
function panelVanos() {
  return filasNave().map((f, i) => {
    const c = f.cub.startsWith('c:') && CERCHAS[f.cub.slice(2)], e = (t, k) => `<label>${t}<input data-fi="${i}" data-fk="${k}" inputmode="decimal" value="${esc(f[k])}"></label>`;
    return `<fieldset class="vano"><legend>Vano ${i + 1}</legend><div class="tres">${e('Luz (m)', 'luz')}${e('Altura izq.', 'hi')}${e('Altura der.', 'hd')}</div><select data-fi="${i}" data-fk="cub" aria-label="Cubierta del vano ${i + 1}"><optgroup label="Vigas">${opc(Object.entries(CUB_VANO), f.cub)}</optgroup><optgroup label="Cerchas">${opc(Object.entries(CERCHAS).map(([k, q]) => ['c:' + k, q.nombre]), f.cub)}</optgroup></select>${f.cub === 'v0' ? '' : `<div class="tres">${e(c ? 'Alto cercha' : 'A cumbrera', 'h')}${c && c.h0 ? e('En apoyos', 'h0') : ''}${c && c.par ? e('Paso', 'paso') : ''}</div>`}</fieldset>`;
  }).join('') + '<p class="sv">Alturas en metros desde la base. Si un vano acaba a 5 m y el siguiente empieza a 8 m, el pilar común sube a 8 y la cubierta baja se apoya en él a 5.</p>';
}
function panelNave() {
  if (nav.esc) filasNave();
  const cer = !nav.esc && nav.cub.startsWith('c:') && CERCHAS[nav.cub.slice(2)], varios = num(nav.porticos) !== 1, e = (t, k) => campo(t, `<input data-y="${k}" inputmode="decimal" value="${esc(nav[k])}">`), tk = (k, t) => `<label class="op"><input type="checkbox" data-y="${k}"${nav[k] ? ' checked' : ''}>${t}</label>`;
  $('#pSel').innerHTML = `<h2>Generador de naves</h2>` + e('Número de vanos', 'n') + tk('esc', 'Definir cada vano por separado (escalonados)') + (nav.esc ? panelVanos() : e('Luz (m)', 'luz') + e('Altura de pilares (m)', 'alt') + (num(nav.n) > 1 ? '<p class="sv">Un valor para todos, o varios separados por espacios: una luz por vano y una altura por fila de pilares.</p>' : '') +
    campo('Cubierta', `<select data-y="cub"><optgroup label="Vigas">${opc(Object.entries(CUB_VIGA), nav.cub)}</optgroup><optgroup label="Cerchas, una por vano">${opc(Object.entries(CERCHAS).map(([k, c]) => ['c:' + k, c.nombre]), nav.cub)}</optgroup></select>`) +
    (cer ? `<div class="mini">${miniCercha(nav.cub.slice(2))}</div>` : '') + (nav.cub === 'v0' ? '' : e(cer ? 'Altura de la cercha (m)' : nav.cub === 'v1t' ? 'Desnivel total (m)' : nav.cub === 'v1' ? 'Desnivel de cada vano (m)' : 'De alero a cumbrera (m)', 'h')) + (cer && cer.h0 ? e('Altura en apoyos (m)', 'h0') : '') + (cer && cer.par ? e('Paso de la cercha (m)', 'paso') : '')) +
    e('Número de pórticos', 'porticos') + (varios ? e('Separación (m)', 'sep') + tk('correas', cer || (nav.esc && filasNave().every(f => f.cub.startsWith('c:'))) ? 'Correas en los nudos de la cercha' : 'Correas') + (nav.correas && !cer && !(nav.esc && filasNave().every(f => f.cub.startsWith('c:'))) ? e('Cada (m)', 'intereje') : '') + tk('cruces', 'Cruces de San Andrés en los vanos extremos') + tk('planos', 'Crear los planos de carga') : '') +
    campo('Base de los pilares', `<select data-y="apoyo">${opc([['empotrado', 'Empotrada'], ['articulado', 'Articulada']], nav.apoyo)}</select>`) + e('Origen X Y Z', 'origen') +
    `<h3>Secciones</h3>${partesNave({ vanos: nav.esc ? filasNave() : null, cub: nav.cub, porticos: varios ? 2 : 1, correas: nav.correas, cruces: nav.cruces }).map(k => `<div class="parte"><span>${PARTES_NAVE[k]}<br><b>${esc(nombreSeccion(nav.secs[k]))}</b></span><button type="button" data-pn2="${k}" title="Usar la sección elegida en el panel de abajo">Poner la del panel</button></div>`).join('')}
    <div id="resNave" role="status"></div><div class="acc"><button class="pri" data-nave="crear">Crear nave</button><button data-nave="cancelar">Cancelar</button></div>`;
  previoNave();
}
function calcularNave() { const P = leerNave(), t = new Modelo(), r = construirNave(t, P, nav.secs); t.revisarPiezas(); return { P, t, ...r }; }
function previoNave(encuadre) {
  const d = $('#resNave'), b = $('[data-nave=crear]'); let r = null, err = ''; try { r = calcularNave(); } catch (e) { err = e.message; }
  const z = r ? r.t.piezas() : []; vis.guia = r ? { lineas: z.map(p => [r.t.pos(p.i), r.t.pos(p.j)]), eje: null, centro: null, marco: true } : null;
  if (d) { b.disabled = !r; d.innerHTML = r ? `<p style="margin-top:8px"><b>${r.P.porticos > 1 ? `${fix(r.W)} × ${fix(r.P.sep * (r.P.porticos - 1))} m` : `Pórtico de ${fix(r.W)} m`}, altura ${fix(r.alto)} m.</b> ${cuenta(z.length, 'barra', 'barras')} y ${cuenta(r.t.nudos.length, 'nudo', 'nudos')}${r.t.planos.length ? `, con ${cuenta(r.t.planos.length, 'plano', 'planos')} de carga` : ''}.</p>${r.avisos.map(a => `<p class="sv">${esc(a)}</p>`).join('')}` : `<p class="err" style="margin-top:8px">${esc(err)}</p>`; }
  if (encuadre && r) vis.encuadrar(); vis.refrescar();
}
function crearNave() {
  let P; try { P = calcularNave().P; } catch { return; } const r = hacer(() => construirNave(M, P, nav.secs)); if (!r) return;
  for (const k in ultNave) ultNave[k] = k === 'filas' ? clon(nav[k]) : nav[k]; usar('sel'); vis.vista('3D');
}
$('#pSel').addEventListener('input', e => {
  const i = e.target, k = i.dataset.y;
  if (i.dataset.fk) { nav.filas[+i.dataset.fi][i.dataset.fk] = i.value; clearTimeout(navT); if (i.tagName === 'SELECT') { panelNave(); $(`[data-fi="${i.dataset.fi}"][data-fk=cub]`).focus(); vis.encuadrar(); } else navT = setTimeout(() => { if (herr === 'nave') previoNave(true); }, 200); return; }
  if (!k) return; nav[k] = i.type === 'checkbox' ? i.checked : i.value; clearTimeout(navT);
  if (i.tagName === 'SELECT' || i.type === 'checkbox') { panelNave(); $(`[data-y=${k}]`).focus(); vis.encuadrar(); return; } navT = setTimeout(() => { if (herr === 'nave') previoNave(true); }, 200);
});
$('#pSel').addEventListener('change', e => { if (['n', 'porticos'].includes(e.target.dataset.y)) setTimeout(() => { if (herr !== 'nave') return; const a = document.activeElement.dataset.y; panelNave(); if (a) { const i = $(`[data-y=${a}]`); if (i) { i.focus(); if (i.select) i.select(); } } }, 0); });
$('#pSel').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || herr !== 'nave') return;
  if (b.dataset.pn2) { if (errSec) return pista(errSec, true); nav.secs[b.dataset.pn2] = clon(activa()); panelNave(); } else if (b.dataset.nave === 'crear') crearNave(); else if (b.dataset.nave === 'cancelar') { usar('sel'); vis.encuadrar(); }
});
$('#pSel').addEventListener('keydown', e => { if (!e.target.dataset.y && !e.target.dataset.fk) return; if (e.key === 'Escape') { usar('sel'); vis.encuadrar(); } else if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); clearTimeout(navT); crearNave(); } });
