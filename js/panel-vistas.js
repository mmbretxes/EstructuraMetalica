/* Vistas por tres nudos: elegirlos con el ratón, colocarse de frente al plano y ver solo lo que hay en él.
   vis.vp: vista activa {id, n, p, yaw, pitch}; vis.aisla: plano al que se limita el dibujo, o null; vis.trio: nudos pinchados para una vista nueva */
'use strict';
vis.soloVista = true;
const vistaDe = id => M.vistas.find(v => v.id === id);

/* Deja la vista por tres nudos y vuelve a dibujar toda la estructura, sin mover la cámara */
function dejarVista() {
  if (!vis.vp) return; vis.vp = vis.aisla = null; if (vis.plano.tipo === 'libre') ponerPlano('XY', 0); vis.sucio = true; pintarVista();
}
/* Lleva el plano de trabajo al de la vista y limita a él lo que se dibuja */
function aplicarVista(v, pl) {
  const m = miraPlano(pl.n, v.inv), k = ejeDePlano(m.n); vis.vp = { id: v.id, n: m.n, p: pl.p, yaw: m.yaw, pitch: m.pitch }; vis.aisla = vis.soloVista ? { p: pl.p, n: m.n } : null;
  if (k >= 0) ponerPlano(['YZ', 'XZ', 'XY'][k], pl.p[k]); else ponerPlanoLibre(ejesPlano({ p: pl.p, n: m.n }));
  soltarOcultos(); return m;
}
/* Lo que deja de verse deja también de estar seleccionado: no se puede borrar sin querer */
function soltarOcultos() { if (!vis.aisla) return; for (const i of [...sel.nudos]) if (!vis.veNudo(i)) sel.nudos.delete(i); for (const i of [...sel.barras]) if (!vis.veBarra(i)) sel.barras.delete(i); }
function verVista(id) { if (herr === 'vista') usar('sel'); const v = vistaDe(id), pl = v && M.planoDe(v.n); if (!pl) return dejarVista(); const m = aplicarVista(v, pl); pintarVista(); vis.mirar(m.yaw, m.pitch); refrescar(); }
/* Tras cada cambio del modelo: la vista sigue a sus nudos, y se deja si ya no existe */
function sincVista() {
  if (!vis.vp) return; const v = vistaDe(vis.vp.id), pl = v && M.planoDe(v.n); if (!pl) return dejarVista();
  const m = miraPlano(pl.n, v.inv), a = vis.vp; if (V.len(V.sub(m.n, a.n)) < 1e-9 && V.len(V.sub(pl.p, a.p)) < 1e-9) return;
  const q = vis.cam, frente = q.orto && q.yaw === a.yaw && q.pitch === a.pitch; aplicarVista(v, pl); if (frente) { q.yaw = m.yaw; q.pitch = m.pitch; } // si se miraba de frente, se sigue de frente
}

/* ---------- Vista nueva ---------- */
function nuevaVista(ids) {
  const pl = M.planoDe(ids); if (!pl) return; const ya = M.vistas.find(v => mismoPlano(M.planoDe(v.n), pl)); if (ya) return verVista(ya.id);
  if (M.vistas.length >= VISTAS_MAX) { if (herr === 'vista') usar('sel'); return pista(`Ya hay ${VISTAS_MAX} vistas guardadas. Borra alguna para añadir otra.`, true); }
  const id = Math.max(0, ...M.vistas.map(v => v.id)) + 1; hacer(() => { M.vistas.push({ id, n: [...ids] }); }); verVista(id);
}
function empezarVista() {
  if (M.nudos.length < 3) return pista('Hacen falta al menos tres nudos para definir un plano.', true);
  if (vis.aisla) vis.vista('3D'); usar('vista'); // hay que ver toda la estructura para elegir los nudos
}
/* El plano de lo seleccionado, si lo define */
function planoSel() { const s = new Set(sel.nudos); piezasSel().forEach(p => { s.add(p.i); s.add(p.j); }); return tresNudos(M, s); }
const opVista = () => { const t = planoSel(); return t ? [{ t: 'Ver su plano de frente', f: () => nuevaVista(t) }] : []; };
const ayudaVista = () => `Pincha ${['tres nudos', 'el segundo nudo', 'el tercer nudo'][(vis.trio || []).length] || 'tres nudos'} del plano que quieras ver. Clic derecho o Esc para cancelar.`;
function apuntarVista(x, y) { const n = vis.nudoBajo(x, y); vis.previo = n ? { tipo: 'nudo', p: M.pos(n.id) } : null; $('#cursor').textContent = n ? 'N' + n.id : ''; vis.pedir(); }
function pincharVista(x, y) {
  const n = vis.nudoBajo(x, y), t = vis.trio; if (!n) return pista('Ahí no hay ningún nudo. Pincha sobre uno.', true);
  if (t.includes(n.id)) t.splice(t.indexOf(n.id), 1); else t.push(n.id); // pinchar otra vez un nudo lo quita
  if (t.length === 3) { if (M.planoDe(t)) return nuevaVista(t); t.pop(); vis.pedir(); return pista('Esos tres nudos están en línea y no definen un plano. Pincha otro que no lo esté.', true); }
  $('#pista').classList.remove('err'); ayuda(); vis.pedir();
}

/* ---------- Botón, menú y barra de la vista activa ---------- */
$('#bVistas').onclick = () => {
  const r = $('#bVistas').getBoundingClientRect(), t = sel.nudos.size > 2 ? planoSel() : null; if (!M.vistas.length) return t ? nuevaVista(t) : empezarVista();
  abrirMenu([{ titulo: 'Vistas por tres nudos' }, ...M.vistas.map(v => ({ t: nombrePlano(M, v), on: !!vis.vp && vis.vp.id === v.id, f: () => verVista(v.id) })), { sep: 1 },
    ...(t ? [{ t: 'Nueva, con los nudos seleccionados', f: () => nuevaVista(t) }] : []), { t: 'Nueva, pinchando tres nudos…', f: empezarVista }], r.left, r.bottom + 3);
};
const deVista = v => JSON.stringify([v, nombrePlano(M, v), vis.soloVista]);
function pintarVista() {
  const c = $('#barraVista'), v = vis.vp && vistaDe(vis.vp.id); $('#bVistas').setAttribute('aria-pressed', !!v || herr === 'vista'); c.hidden = !v; if (!v) { c.dataset.de = ''; return; }
  const de = deVista(v); if (c.dataset.de === de) return; c.dataset.de = de;
  c.innerHTML = `<input data-v="nom" aria-label="Nombre de la vista" title="Nombre de la vista" maxlength="60" value="${esc(nombrePlano(M, v))}"><label><input type="checkbox" data-v="solo"${vis.soloVista ? ' checked' : ''}>Solo este plano</label><button type="button" data-v="inv" title="Mirar el plano por el otro lado">Por detrás</button><button type="button" data-v="borrar" title="Quita esta vista de la lista; la estructura no cambia">Borrar vista</button><button type="button" data-v="salir" title="Vuelve a la vista 3D con toda la estructura">Salir</button>`;
}
$('#barraVista').addEventListener('click', e => {
  const k = e.target.dataset.v, v = vis.vp && vistaDe(vis.vp.id); if (!v || e.target.tagName !== 'BUTTON') return;
  if (k === 'inv') { hacer(() => { if (v.inv) delete v.inv; else v.inv = 1; }); verVista(v.id); } else if (k === 'borrar') { hacer(() => { M.vistas = M.vistas.filter(q => q.id !== v.id); }); vis.vista('3D'); refrescar(); } else if (k === 'salir') { vis.vista('3D'); refrescar(); }
});
$('#barraVista').addEventListener('change', e => {
  const k = e.target.dataset.v, v = vis.vp && vistaDe(vis.vp.id); if (!v) return;
  if (k === 'solo') { vis.soloVista = e.target.checked; aplicarVista(v, M.planoDe(v.n)); refrescar(); }
  else if (k === 'nom') { const t = e.target.value.trim(); hacer(() => { delete v.nom; if (t && t !== nombrePlano(M, v)) v.nom = t; }); e.target.value = nombrePlano(M, v); $('#barraVista').dataset.de = deVista(v); } // sin rehacer la barra: si no, se pierde el clic en el botón con el que se sale del nombre
});
$('#barraVista').addEventListener('keydown', e => { if (e.target.dataset.v === 'nom' && (e.key === 'Enter' || e.key === 'Escape')) { e.preventDefault(); if (e.key === 'Escape') e.target.value = nombrePlano(M, vistaDe(vis.vp.id)); e.target.blur(); } });

/* Las vistas de siempre (3D, planta y alzados) muestran toda la estructura */
const _vistaFija = vis.vista;
vis.vista = function (v) { dejarVista(); return _vistaFija.call(this, v); };
/* Aviso si algo nuevo no se ve porque queda fuera del plano. Espera a que termine la orden, que puede cambiar de herramienta o de vista */
const _alCambiar = M.alCambiar; let _numVista = [M.sn, M.sb];
M.alCambiar = () => {
  const [n, b] = _numVista; _alCambiar(); _numVista = [M.sn, M.sb]; if (vis.aisla && (M.sn > n || M.sb > b)) setTimeout(() => {
    if (!vis.aisla) return; const f = M.nudos.filter(q => q.id >= n && !vis.veNudo(q.id)).length + M.barras.filter(q => q.id >= b && !vis.veBarra(q.id)).length; if (f) pista('Parte de lo nuevo queda fuera del plano que estás viendo. Desmarca «Solo este plano» para verlo.', true);
  }, 0);
};
pintarVista();
