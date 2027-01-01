/* Menú contextual del botón derecho */
'use strict';
const menu = $('#menu'); let accMenu = [];
const cuenta = (n, s, p) => `${n} ${n === 1 ? s : p}`;

function cerrarMenu(foco) { if (menu.hidden) return; menu.hidden = true; if (foco) capa.focus({ preventScroll: true }); }
/* lista: {titulo} | {sep} | {t, f, on, tecla, no}; «on» definido = opción excluyente */
function abrirMenu(lista, x, y) {
  accMenu = lista;
  menu.innerHTML = lista.map((o, i) => o.sep ? '<hr>' : o.titulo ? `<div class="tit">${esc(o.titulo)}</div>`
    : `<button type="button" data-i="${i}" ${o.on === undefined ? 'role="menuitem"' : `role="menuitemradio" aria-checked="${o.on}"`}${o.no ? ' disabled' : ''}><span class="marca">${o.on ? '✓' : ''}</span><span>${esc(o.t)}</span><kbd>${o.tecla || ''}</kbd></button>`).join('');
  menu.hidden = false; menu.scrollTop = 0;
  menu.style.left = Math.max(4, Math.min(x, innerWidth - menu.offsetWidth - 4)) + 'px';
  menu.style.top = Math.max(4, Math.min(y, innerHeight - menu.offsetHeight - 4)) + 'px';
  menu.focus({ preventScroll: true });
}

/* Deja seleccionado lo señalado; si ya formaba parte de la selección, la conserva entera */
function señalado(k, id) { if (!sel[k].has(id)) { sel.nudos.clear(); sel.barras.clear(); sel[k].add(id); } refrescar(); }

/* Orientaciones más usadas; el resto está en el panel */
function menuEje(ns) {
  if (!ns.every(n => n.ap.some(Boolean))) return []; const k = comun(ns, n => claveEje(n.ej)), o = ns.length === 1 ? opcionesEje(M, ns[0].id).filter(q => !q[0].startsWith('para')).slice(0, 6) : [['todas', 'Bisectriz de sus barras']];
  return [{ sep: 1 }, { titulo: 'Plano del apoyo' }, ...[['suelo', 'Suelo'], ...o].map(([c, t]) => ({ t, on: k === c, f: () => ponerEje(c) })), { t: 'Pared, techo o ángulo concreto…', f: () => { const e = $('[data-k=eje]'); if (e) { e.focus(); e.scrollIntoView({ block: 'center' }); } } }];
}
function menuNudo(id, x, y) {
  señalado('nudos', id);
  const [ns, bs] = marcados(), uno = ns.length === 1, t = comun(ns, n => tipoApoyo(n.ap));
  abrirMenu([
    { titulo: uno ? `Apoyo del nudo N${id}` : `Apoyo de ${ns.length} nudos` },
    ...Object.entries(APOYOS).map(([k, a]) => ({ t: nombreTipo(k, uno ? ns[0].ej : null), on: t === k, f: () => hacer(() => ns.forEach(n => { n.ap = [...a.gdl]; })) })),
    ...menuEje(ns),
    ...(l => menuExtremos(l, l.length === 1 ? `Apoyo de B${l[0].z.id} en el hormigón` : `Apoyo de ${l.length} barras en el hormigón`))(finalesEn(M, ns.map(n => n.id)).filter(q => q.hor)),
    ...(ns.some(n => encuentros(M).nudos.has(n.id)) ? [{ sep: 1 }, { titulo: 'Encuentro de barras' }, ...opcionesUnion(ns).map(([k, t]) => ({ t, on: comun(ns, n => n.un || '') === k, f: () => ponerUnion(ns, k) }))] : []),
    ...(ns.some(n => geoNudo(n.id)) ? [{ sep: 1 }, { t: uno ? 'Editar la unión…' : 'Editar las uniones…', f: () => abrirUnion(ns.map(n => n.id)) }, ...(ns.some(n => geoUnion(n.id)) && ns.some(n => geoCel(n.id)) ? [{ t: uno ? 'Editar el nudo de cercha…' : 'Editar los nudos de cercha…', f: () => abrirUnion(ns.map(n => n.id), true) }] : [])] : []),
    ...menuEmpalme(ns),
    ...(ns.some(n => geoArt(n.id)) ? [{ sep: 1 }, { t: uno ? 'Editar sus vigas articuladas al pilar…' : 'Editar las vigas articuladas a pilares…', f: () => abrirViguetas(ns.map(n => n.id), 'art') }] : []),
    ...(ns.some(n => geoVig(n.id)) ? [{ sep: 1 }, { t: uno ? 'Editar la unión de sus viguetas…' : 'Editar las uniones de las viguetas…', f: () => abrirViguetas(ns.map(n => n.id)) }] : []),
    ...(ns.some(n => geoAnc(n.id)) ? [{ t: 'Editar los anclajes de los tirantes…', f: () => abrirAnclajes(ns.map(n => n.id)) }] : []),
    ...(uno && nudosZapata(M).some(n => n.id === id) ? [{ sep: 1 }, { t: 'Editar su zapata…', f: () => irAZapata(id) }] : []),
    ...(ns.some(n => geoHor(n.id)) ? [{ t: 'Editar su placa sobre el hormigón…', f: () => abrirHor(ns.map(n => n.id)) }] : []),
    { sep: 1 },
    { t: 'Añadir carga…', f: () => { fc.t = 'nudo'; fc.ver = 'hip'; fc.edit = 0; ponerModo('cargas'); } },
    { t: `Empezar una barra en N${id}`, f: () => { usar('barra'); if (M.nudo(id)) desde = ultimo = id; refrescar(); } },
    ...(ns.length === 2 ? [{ t: 'Cercha entre los dos nudos…', f: abrirCatalogo }] : []),
    { t: 'Plano de trabajo en este nudo', f: () => planoEnNudo(id) }, ...opVista(),
    { t: 'Mover o copiar…', f: abrirMover }, { t: 'Copiar su plano…', f: () => empezarCopia() }, { sep: 1 }, opBorrar(ns, bs), ...opSalir(),
  ], x, y);
}
function menuBarra(id, x, y) {
  señalado('barras', id);
  const [ns] = marcados(), bs = piezasSel(), uno = bs.length === 1, b = M.pieza(id), e = comun(bs, q => `${q.ri}${q.rj}`);
  const ext = (t, ri, rj) => ({ t, on: e === `${ri}${rj}`, f: () => extremos(ri, rj) });
  const tir = bs.every(p => esTirante(p.sec));
  abrirMenu([
    ...(uno && esPantalla(b.sec) ? menuMuro(b) : []),
    ...(tir ? [{ titulo: uno ? `Tirante B${b.id}` : `${bs.length} tirantes` }] : [{ titulo: uno ? `Extremos de la barra B${b.id}${tramos(b)}` : `Extremos de ${bs.length} barras` },
    ext('Empotrada en los dos', 0, 0), ext('Rótula en los dos', 1, 1),
    ext(uno ? `Rótula solo en N${b.i}` : 'Rótula solo en el inicio', 1, 0), ext(uno ? `Rótula solo en N${b.j}` : 'Rótula solo en el final', 0, 1),
    ext(uno ? `Rótula en N${b.i} y deslizante en N${b.j}` : 'Rótula en el inicio y deslizante en el final', 1, 2), ext(uno ? `Deslizante en N${b.i} y rótula en N${b.j}` : 'Deslizante en el inicio y rótula en el final', 2, 1),
    { sep: 1 }]),
    { t: 'Cambiar su sección…', f: () => { ponerModo('geo'); setTimeout(() => { $('#pSec').scrollIntoView({ block: 'start' }); const c = $('#camposSec [data-s=perfil]') || $('#camposSec [data-s]'); if (c) c.focus({ preventScroll: true }); }, 30); } },
    { t: errNueva() ? 'Asignar la sección de barras nuevas' : `Asignar ${nombreSeccion(seccionNueva())}`, no: !!errNueva(), f: () => { const s = clon(seccionNueva()); hacer(() => M.asignar([...sel.barras], s)); } },
    ...(tir && bs.some(p => geoAnc(p.i) || geoAnc(p.j)) ? [{ t: uno ? 'Editar sus anclajes…' : 'Editar los anclajes…', f: () => abrirAnclajes([...new Set(bs.flatMap(p => [p.i, p.j]))], bs.flatMap(p => p.bs.map(q => q.id))) }] : []),
    ...(tir || !nudosVigSel('art').length ? [] : [{ t: !uno ? 'Editar las uniones articuladas con pilares…' : unionesVigSel('art').some(r => r.J.v.some(v => M.pieza(v.b.id).id === b.id)) ? 'Editar su unión articulada con el pilar…' : 'Editar sus vigas articuladas…', f: () => editarVigSel('art') }]),
    ...(tir || !nudosVigSel().length ? [] : [{ t: uno ? 'Editar su unión con otras vigas…' : 'Editar las uniones entre vigas…', f: () => editarVigSel('vig') }]),
    ...(tir ? [] : [{ t: 'Añadir carga…', f: () => { fc.t = 'bar'; fc.ver = 'hip'; fc.edit = 0; ponerModo('cargas'); } }]),
    { t: 'Usar su sección en barras nuevas', f: () => tomarSeccion(b) },
    { t: 'Girar la sección 90°', f: () => hacer(() => bs.forEach(p => p.bs.forEach(q => { q.giro = (q.giro + 90) % 360; }))) },
    ...(uno ? [] : [{ t: 'Cruz de San Andrés', f: empezarCruz }]),
    ...(tir ? [] : [{ t: 'Dividir por la mitad', f: () => dividirSel(2) }]),
    ...(uno ? [] : [{ t: 'Unir las alineadas en una barra', f: unirSel }]), ...(bs.some(p => p.bs.length > 1) ? [{ t: 'Separar en tramos', f: separarSel }] : []),
    { t: bs.length > 2 ? `Reparto de barras sobre B${b.id}…` : 'Reparto (selecciona 3 barras o más)', no: bs.length < 3, f: () => empezarReparto(id) },
    ...opVista(), { t: 'Mover o copiar…', f: abrirMover }, { t: 'Copiar su plano…', f: () => empezarCopia() }, { sep: 1 }, opBorrar(ns, bs), ...opSalir(),
  ], x, y);
}
function opBorrar(ns, bs) {
  bs = piezasSel(); // se cuentan barras completas; un nudo intermedio no las rompe
  const s = new Set(ns.map(n => n.id)), b = new Set(bs.map(q => q.id)), arrastra = M.piezas().filter(q => !b.has(q.id) && (s.has(q.i) || s.has(q.j))).length;
  const q = [ns.length && (ns.length === 1 ? `nudo N${ns[0].id}` : `${ns.length} nudos`), bs.length && (bs.length === 1 ? `barra B${bs[0].id}` : `${bs.length} barras`)].filter(Boolean).join(' y ');
  return { t: `Borrar ${q}${arrastra ? ` (y ${cuenta(arrastra, 'barra conectada', 'barras conectadas')})` : ''}`, tecla: 'Supr', f: borrarSel };
}
const opSalir = () => herr === 'sel' ? [] : [{ t: 'Dejar de dibujar', tecla: 'Esc', f: () => usar('sel') }];
function menuVacio(x, y) {
  const hay = sel.nudos.size + sel.barras.size, [ns, bs] = marcados();
  abrirMenu([
    ...opSalir(), ...(hay ? [{ t: 'Quitar la selección', tecla: herr === 'sel' ? 'Esc' : '', f: () => { sel.nudos.clear(); sel.barras.clear(); refrescar(); } }, opBorrar(ns, bs)] : []),
    ...(hay || herr !== 'sel' ? [{ sep: 1 }] : []),
    { t: 'Seleccionar', on: herr === 'sel', tecla: 'S', f: () => usar('sel') }, { t: 'Dibujar nudos', on: herr === 'nudo', tecla: 'N', f: () => usar('nudo') }, { t: 'Dibujar barras', on: herr === 'barra', tecla: 'B', f: () => usar('barra') },
    { sep: 1 },
    { t: 'Deshacer', tecla: 'Ctrl+Z', no: !M.pasado.length, f: deshacer }, { t: 'Rehacer', tecla: 'Ctrl+Y', no: !M.futuro.length, f: () => M.rehacer() },
    { t: 'Seleccionar todo', tecla: 'Ctrl+A', no: !M.nudos.length, f: todo }, { t: 'Encuadrar', tecla: 'F', f: () => vis.encuadrar() }, { t: 'Vista por tres nudos…', no: M.nudos.length < 3, f: empezarVista },
    { t: 'Nave…', f: empezarNave }, { t: 'Cercha…', f: abrirCatalogo }, { t: 'Muro de hormigón…', f: () => empezarPantalla() }, { t: 'Cruces de San Andrés…', no: M.nudos.length < 4, f: empezarCruz }, { t: 'Copiar plano…', no: !M.nudos.length, f: () => empezarCopia() },
  ], x, y);
}
/* Clic derecho en el dibujo: con una barra a medias la suelta; si no, abre el menú */
function clicDerecho(x, y, cx, cy) {
  if (herr === 'tomar') return salirTomar();
  if (['reparto', 'copia', 'cercha', 'pantalla', 'cruz', 'nave', 'vista', 'extremo'].includes(herr)) return usar('sel');
  if (desde) return soltarBarra();
  const n = vis.nudoElegido(x, y), b = !n && vis.barraBajo(x, y, true);
  const z = !n && !b && zapataBajo(x, y); if (n) menuNudo(n.id, cx, cy); else if (b) menuBarra(b.id, cx, cy); else if (z) menuNudo(z, cx, cy); else menuVacio(cx, cy);
}

menu.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; const o = accMenu[b.dataset.i]; cerrarMenu(true); o.f(); });
menu.addEventListener('contextmenu', e => e.preventDefault());
menu.addEventListener('keydown', e => {
  e.stopPropagation(); if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); return cerrarMenu(true); }
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; e.preventDefault();
  const l = [...menu.querySelectorAll('button:not(:disabled)')], i = l.indexOf(document.activeElement), d = e.key === 'ArrowDown' ? 1 : -1;
  l[i < 0 ? (d > 0 ? 0 : l.length - 1) : (i + d + l.length) % l.length].focus();
});
/* Pulsar fuera cierra el menú; el clic izquierdo en el dibujo solo cierra, no dibuja */
document.addEventListener('pointerdown', e => { if (menu.hidden || menu.contains(e.target)) return; cerrarMenu(); if (e.target === capa && e.button === 0) { e.preventDefault(); e.stopPropagation(); } }, true);
addEventListener('resize', () => cerrarMenu()); addEventListener('blur', () => cerrarMenu()); capa.addEventListener('wheel', () => cerrarMenu());
$('#tabla').addEventListener('contextmenu', e => {
  const tr = e.target.closest('tbody tr'); if (!tr || e.target.tagName === 'INPUT' || !(tr.dataset.n || tr.dataset.b)) return; e.preventDefault();
  if (tr.dataset.n) menuNudo(+tr.dataset.n, e.clientX, e.clientY); else menuBarra(+tr.dataset.b, e.clientX, e.clientY);
});
