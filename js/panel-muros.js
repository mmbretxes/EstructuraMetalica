/* Extremos de un muro (pantalla): se alargan o recortan arrastrando los círculos A y B del dibujo, pinchando hasta dónde llegan o escribiendo el largo.
   También señala en el dibujo los pilares que han quedado metidos en un muro */
'use strict';
const mur = { ext: 'B', id: 0, letra: '', L: null }; // ext: el que se mueve al escribir el largo; id y letra: el que se está moviendo en el dibujo, y L, el largo que tendría

/* El muro seleccionado, si es uno solo */
const muroSel = () => { const l = sel.barras.size && !sel.nudos.size ? piezasSel() : []; return l.length === 1 && esPantalla(l[0].sec) ? pantallas(M).find(w => w.z.pz === l[0].pz) || null : null; };
const asaPunto = (w, letra) => extremoMuro(w, ladoExtremo(w, letra), (w.z0 + w.z1) / 2);
/* Círculo de un extremo bajo el ratón: 'A', 'B' o null */
function asaBajo(x, y) { const w = modo === 'geo' && herr === 'sel' ? muroSel() : null; if (!w) return null; return ['A', 'B'].find(k => { const p = vis.proyectar(asaPunto(w, k)); return p && Math.hypot(p[0] - x, p[1] - y) <= 11; }) || null; }

/* Pilar que pasa por un nudo o por una barra, a la altura del muro */
const pilarDe = (w, z) => { if (esPantalla(z.sec) || esTirante(z.sec)) return false; const a = M.pos(z.i), b = M.pos(z.j); return Math.abs(b[2] - a[2]) > 0.7 * V.len(V.sub(b, a)) && Math.min(w.z1, Math.max(a[2], b[2])) - Math.max(w.z0, Math.min(a[2], b[2])) > 0.02; };
/* Hasta dónde llegaría el extremo: la cara de un pilar, un nudo o el punto del eje del muro más cercano al ratón, ajustado al paso */
function destinoExtremo(w, letra, x, y) {
  const s = ladoExtremo(w, letra), n0 = vis.nudoBajo(x, y), n = n0 && !w.eje.has(n0.id) ? n0 : null, b = n ? null : vis.barraBajo(x, y, true, q => pilarDe(w, M.pieza(q.id))), z = n ? M.piezas().find(q => q.bs.some(t => t.i === n.id || t.j === n.id) && pilarDe(w, q)) : b && M.pieza(b.id); let t = null, txt = '';
  const h = z && huellaPilar(M, w, z, (q => q ? q.p.Bx / 1000 : 0)(typeof placaDe === 'function' && [z.i, z.j].map(placaDe).find(Boolean))); if (h) { t = s > 0 ? h[0] : h[1]; txt = `hasta el pilar ${M.nombreBarra(z.bs[0].id)}`; } else if (n) { t = V.dot(V.sub(M.pos(n.id), w.c), w.u); txt = `hasta N${n.id}`; }
  if (t === null) { const o = [w.c[0], w.c[1], (w.z0 + w.z1) / 2], R = vis.rayo(x, y), q = distSegmentos(o, V.add(o, w.u), R.o, V.add(R.o, R.d)); if (!q) return null; t = q.s; }
  let L = largoHasta(w, s, t); const p = paso(), [mn, mx] = PAN_LIM.largo; if (!txt && p) L = Math.round(L / p) * p; if (txt && L < mn) return { mal: `El muro quedaría de menos de ${fmt(mn)} m ${txt}.` }; L = Math.max(mn, Math.min(mx, Math.round(L * 1000) / 1000)); return { L, txt };
}
/* Vista previa: el muro como quedaría */
function previoExtremo(w, letra, x, y) {
  const d = destinoExtremo(w, letra, x, y); mur.L = null; vis.guia = null; $('#cursor').textContent = d && d.mal || '';
  if (d && !d.mal) {
    const s = ladoExtremo(w, letra), dif = d.L - 2 * w.hl, W = { ...w, c: V.add(w.c, V.mul(w.u, s * dif / 2)), hl: d.L / 2 }, P = esquinasPan(W, w.z0), Q = esquinasPan(W, w.z1), l = []; P.forEach((p, i) => { const j = (i + 1) % 4; l.push([p, P[j]], [Q[i], Q[j]], [p, Q[i]]); }); mur.L = d.L;
    vis.guia = { lineas: l, eje: null, centro: extremoMuro(W, s, (w.z0 + w.z1) / 2) }; $('#cursor').textContent = `Largo ${fix(d.L, 3)} m   ${dif > 5e-4 ? `se alarga ${fix(dif, 3)}` : dif < -5e-4 ? `se recorta ${fix(-dif, 3)}` : 'igual que ahora'}${d.txt ? `   ${d.txt}` : ''}`;
  }
  vis.pedir();
}
/* Aplica el largo y avisa de lo que se queda sin sujetar */
function ponerLargoMuro(id, s, L) {
  const r = hacer(() => largoMuro(M, id, s, L)); if (!r) { refrescar(); return false; }
  const l = r.fuera.filter(i => !M.nudo(i).ap.some(Boolean) && !M.barras.some(b => (b.i === i || b.j === i) && Math.abs(M.pos(b.i)[2] - M.pos(b.j)[2]) > 0.7 * M.largo(b)));
  if (l.length && !$('#pista').classList.contains('err')) pista(`${l.length === 1 ? `N${l[0]} ha quedado fuera del muro: ya no se apoya` : `${l.map(i => 'N' + i).join(', ')} han quedado fuera del muro: ya no se apoyan`} en él. Si no lo querías, pulsa Deshacer.`, true); return true;
}
function soltarExtremo(w, letra) { const L = mur.L; mur.L = null; vis.guia = null; $('#cursor').textContent = ''; if (L === null) return vis.pedir(); if (Math.abs(L - 2 * w.hl) < 5e-4) return vis.pedir(); ponerLargoMuro(w.z.bs[0].id, ladoExtremo(w, letra), L); }
/* Con dos clics: primero el extremo (en el panel, el botón derecho o su círculo) y luego hasta dónde */
function empezarExtremo(letra) { const w = muroSel(); if (!w) return; mur.id = w.z.bs[0].id; mur.letra = letra; usar('extremo'); }
const muroEnCurso = () => M.barra(mur.id) && pantallas(M).find(w => w.z.pz === M.barra(mur.id).pz);
const ayudaExtremo = () => `Pincha hasta dónde llega el extremo ${mur.letra} del muro: un nudo, un pilar (termina en su cara) o cualquier punto. Clic derecho o Esc para cancelar.`;
function apuntarExtremo(x, y) { const w = muroEnCurso(); if (w) previoExtremo(w, mur.letra, x, y); }
function pincharExtremo(x, y) { const w = muroEnCurso(); if (!w) return usar('sel'); const d = destinoExtremo(w, mur.letra, x, y); if (!d) return pista('El muro se ve de punta desde aquí. Gira la vista.', true); if (d.mal) return pista(d.mal, true); previoExtremo(w, mur.letra, x, y); const letra = mur.letra; usar('sel'); mur.L = d.L; soltarExtremo(w, letra); }

/* Parte del panel del muro seleccionado */
const panelExtremoMuro = w => `<h3>Alargar o recortar</h3><div class="seg" role="group" aria-label="Extremo que se mueve">${[['A', 'Extremo A'], ['B', 'Extremo B'], ['0', 'Los dos']].map(([k, t]) => `<button type="button" data-mue="${k}" aria-pressed="${mur.ext === k}">${t}</button>`).join('')}</div>
  ${campo('Largo (m)', `<input data-k="muLargo" inputmode="decimal" value="${fmt(2 * w.hl, 3)}">`)}<p class="sv">${mur.ext === '0' ? 'El muro crece o mengua igual por los dos lados.' : `Se mueve el extremo ${mur.ext}, marcado en el dibujo; el otro no cambia.`} También puedes arrastrar los círculos A y B del dibujo.</p>
  ${mur.ext === '0' ? '' : `<button type="button" data-mud="${mur.ext}">Marcar en el dibujo hasta dónde llega ${mur.ext}</button>`}`;
$('#pSel').addEventListener('click', e => { const d = e.target.dataset; if (d.mue) { mur.ext = d.mue; refrescar(); } else if (d.mud) empezarExtremo(d.mud); });
$('#pSel').addEventListener('change', e => {
  if (e.target.dataset.k !== 'muLargo') return; const w = muroSel(), v = num(e.target.value); if (!w) return; if (!(v > 0)) { e.target.classList.add('mal'); return pista('Escribe el largo en metros, por ejemplo 3,50.', true); }
  ponerLargoMuro(w.z.bs[0].id, mur.ext === '0' ? 0 : ladoExtremo(w, mur.ext), v);
});
/* Opciones del botón derecho sobre un muro */
const menuMuro = z => { const w = pantallas(M).find(q => q.z.pz === z.pz); return w ? [{ titulo: `Muro B${z.id}` }, ...['A', 'B'].map(k => ({ t: `Alargar o recortar por el extremo ${k}…`, f: () => empezarExtremo(k) })), ...(M.nudo(w.pie).ap[2] ? [{ t: 'Editar su zapata…', f: () => irAZapata(w.pie) }] : []), { sep: 1 }] : []; };

/* ---------- Dibujo ---------- */
const _capaMuros = vis.capaCalculo;
vis.capaCalculo = function (g, lin, txt) {
  _capaMuros.call(this, g, lin, txt);
  for (const { z, w, z0, z1 } of pilaresEnMuro(M)) { // el tramo de pilar metido en el muro, en rojo
    if (!this.veBarra(z.bs[0].id) && !this.veBarra(w.b.id)) continue; const a = M.pos(z.i), d = V.sub(M.pos(z.j), a), en = h => V.add(a, V.mul(d, (h - a[2]) / d[2])), P = esquinasPan(plantaPilar(M, z, en(z0)), z0), Q = esquinasPan(plantaPilar(M, z, en(z1)), z1);
    P.forEach((p, i) => { const j = (i + 1) % 4; lin(p, P[j], '#c62828', 2); lin(Q[i], Q[j], '#c62828', 2); lin(p, Q[i], '#c62828', 2); }); const c = this.proyectar(en((z0 + z1) / 2)); if (c) txt(`Pilar ${M.nombreBarra(z.bs[0].id)} dentro del muro`, c[0] + 14, c[1], '#c62828', 'left');
  }
  const w = modo === 'geo' && (herr === 'sel' || herr === 'extremo') ? (herr === 'extremo' ? muroEnCurso() : muroSel()) : null; if (!w) return;
  for (const k of ['A', 'B']) { const p = this.proyectar(asaPunto(w, k)); if (!p) continue; const act = herr === 'extremo' ? mur.letra === k : mur.ext === k || mur.ext === '0'; g.beginPath(); g.arc(p[0], p[1], 10, 0, 7); g.fillStyle = act ? '#1565c0' : '#fff'; g.fill(); g.strokeStyle = '#1565c0'; g.lineWidth = 2; g.stroke(); g.save(); g.font = 'bold 12px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = act ? '#fff' : '#1565c0'; g.fillText(k, p[0], p[1] + 0.5); g.restore(); }
};
