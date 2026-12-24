/* Cartelas bajo las vigas: datos en el editor del nudo, sugerencia automática y dibujo en el modelo */
'use strict';
/* Hace un cambio y, si había resultados y dejan de valer, repite el cálculo */
function recalculando(f) { const era = valido(); f(); if (era && claveEstructura() !== cal.clave) lanzarCalculo(); }
/* Extremos de viga que admiten cartela en los nudos que se editan */
const vigasEditadas = () => une.ids.flatMap(i => (geoUnion(i) || { vigas: [] }).vigas.map(v => ({ b: v.b.id, lado: v.lado, v }))), claveCart = q => q.b + '-' + q.lado;
function ponerCartelas(l, f) { recalculando(() => hacer(() => l.forEach(({ b, lado }) => { const B = M.barra(b), k = lado ? 'caj' : 'cai', c = validarCartela(f(B[k] ? { ...B[k] } : null)); if (c) B[k] = c; else delete B[k]; }))); }
const CAJAS_CART = [['l', 'Largo', 'L'], ['h', 'Alto', 'h'], ['tw', 'Alma', 'tw'], ['tf', 'Ala', 'tf']];
function bloqueCartela(l, titulo, clave) {
  const cs = l.map(q => q.v.cart || cartelaDe(q.v.b, q.lado)) /* v.cart: la de las dos vigas de un empalme */, hay = comun(cs, c => c ? 1 : 0), con = cs.filter(Boolean), k = (l.find(q => q.v.ca) || { v: {} }).v.ca, dat = (c, t) => `data-uc="${c}" data-uv="${clave}" data-k="uc${c}${clave}"${t ? ` aria-label="${t} de la cartela, ${titulo}"` : ''}`;
  let H = campo(titulo, `<select ${dat('s')}>${hay === null ? '<option value="*" selected>Unas sí y otras no</option>' : ''}${opc([[0, 'Sin cartela'], [1, 'Con cartela']], hay ?? '')}</select>`); if (!con.length || !k) return H;
  H += `<div class="tres cuatro">${CAJAS_CART.map(([c, t, m]) => { const x = comun(con, q => q[c] ?? null), auto = comun(l.filter(q => q.v.ca), q => q.v.ca[m]); return `<label class="campo cota"><span>${t} (mm)</span><input ${dat(c)} inputmode="decimal" value="${x === null ? '' : fmt(x, 1)}" placeholder="${auto === null ? 'varios' : fmt(auto, 1)}"></label>`; }).join('')}</div>`;
  return H + (l.length === 1 || (une.ids.length === 1 && l[0].v.cart) ? `<p class="sv">Ángulo con la viga: ${fix(Math.atan(k.tan) * 180 / Math.PI, 0)}°. Su alma va soldada a la viga y a su ala con cordones de garganta ${fmt(k.al, 1)} mm por las dos caras.</p>` : '');
}
function bloquesCartela(uno) {
  const l = vigasEditadas(), algo = l.some(q => q.v.ca), emp = une.ids.filter(i => geoUnion(i).emp).length, desde = !emp ? 'la cara del pilar' : emp === une.ids.length ? 'el corte entre las dos vigas' : 'la cara del pilar o el corte entre las dos vigas'; let H = uno && emp ? bloqueCartela(l, 'En las dos', '*') : uno ? l.map(q => bloqueCartela([q], `Bajo ${q.v.nombre}`, claveCart(q))).join('') : bloqueCartela(l, 'En todas', '*');
  return H + (algo ? `<p class="sv">El largo se mide desde ${desde}, y el alto es lo que baja por debajo de la viga. Mismo acero y mismo ancho que la viga. El cálculo cuenta con que ese tramo es más rígido, y se repite al cambiarla. Su peso no se suma.</p>` : '');
}
function editarCartela(n) {
  const k = n.dataset.uc, x = n.value.trim(), l = vigasEditadas().filter(q => n.dataset.uv === '*' || claveCart(q) === n.dataset.uv); if (x === '*') return; une.error = '';
  if (k === 's') return ponerCartelas(l, c => +x ? c || { s: 1 } : null); const v = x === '' ? null : num(x), [a, b] = RANGO_CART[k];
  if (v !== null && !(v >= a && v <= b)) { une.error = `Escribe un valor entre ${a} y ${b} mm, o déjalo vacío para que lo ponga el programa.`; return pintarUnion(); }
  ponerCartelas(l, c => { if (c) { if (v === null) delete c[k]; else c[k] = v; } return c; });
}
/* Copia los refuerzos y las cartelas de un nudo a los que son iguales; cada viga recibe la de la viga equivalente, por su dirección */
function copiarUnion(J) {
  const f = firmaUnion(J), o = M.nudo(J.id).uni, dir = (Q, v) => V.mul(Q.zc, v.s), l = nudosUnion(M).lista.filter(q => q.id !== J.id && firmaUnion(q) === f);
  recalculando(() => hacer(() => l.forEach(Q => {
    const n = M.nudo(Q.id); if (o) n.uni = { ...o }; else delete n.uni; const libres = [...J.vigas];
    for (const w of Q.vigas) { const s = firmaViga(w), v = libres.filter(q => firmaViga(q) === s).sort((a, b) => V.dot(dir(J, b), dir(Q, w)) - V.dot(dir(J, a), dir(Q, w)))[0]; if (!v) continue; libres.splice(libres.indexOf(v), 1); const c = cartelaDe(v.b, v.lado), B = M.barra(w.b.id), k = w.lado ? 'caj' : 'cai'; if (c) B[k] = { ...c }; else delete B[k]; }
  })));
}
/* Cartelas puestas en extremos donde no cuentan, porque la viga ya no llega al ala de un pilar ni a otra viga que la continúe */
function cartelasSueltas() {
  if (!M.barras.some(b => b.cai || b.caj)) return []; const van = new Set(nudosUnion(M).lista.flatMap(J => J.vigas.filter(v => v.ca).map(v => v.b.id + '-' + v.lado))); return M.barras.flatMap(b => [0, 1].filter(l => cartelaDe(b, l) && !van.has(b.id + '-' + l)).map(lado => ({ b: b.id, lado })));
}
$('#pCal').addEventListener('click', e => { if (e.target.closest('[data-carquita]')) ponerCartelas(cartelasSueltas(), () => null); });

/* ---------- Sugerencia ---------- */
const sug = { R: null, memo: null, de: new Map(), cola: [], va: false };
/* Hueco para la sugerencia de un nudo. Si hace falta probar, empieza y se rellena al acabar */
const huecoSug = id => `<div data-sug="${id}" aria-live="polite">${htmlSug(id)}</div>`;
function htmlSug(id) {
  if (!valido()) return ''; if (sug.R !== cal.R || sug.memo !== M._memo) { sug.R = cal.R; sug.memo = M._memo; sug.de.clear(); sug.cola = []; }
  const r = resUniones().de.get(id); if (!r) return ''; let q = sug.de.get(id);
  if (!q) { q = vigasConCartela(M, cal.R, r, resAcero()).length ? { va: true } : {}; sug.de.set(id, q); if (q.va) { sug.cola.push(id); trabajarSug(); } }
  return q.va ? '<div class="sug"><p>Probando si una cartela bajo la viga lo resolvería…</p></div>' : q.v ? `<div class="sug">${textoSug(id, q.v)}</div>` : '';
}
function trabajarSug() {
  if (sug.va || !sug.cola.length) return; const id = sug.cola.shift(), R = sug.R, memo = sug.memo; sug.va = true; let g = null;
  const paso = () => {
    if (sug.R !== R || sug.memo !== memo || cal.R !== R || !valido()) { sug.va = false; return trabajarSug(); }
    let x; try { g = g || buscarCartela(M, R, resUniones(), resAcero(), id, casosCalculo()); x = g.next(); } catch (e) { console.error(e); x = { done: true, value: null }; } if (!x.done) return setTimeout(paso, 0);
    sug.va = false; sug.de.set(id, { v: x.value }); document.querySelectorAll(`[data-sug="${id}"]`).forEach(n => { n.innerHTML = htmlSug(id); }); trabajarSug();
  };
  setTimeout(paso, 30);
}
const yLista = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1];
/* «700 × 150 mm bajo B3, en N3 y N4» */
function textoExtremos(ext) {
  const g = new Map(); for (const e of ext) { const k = `${fix(e.l, 0)} × ${fix(e.h, 0)} mm`; if (!g.has(k)) g.set(k, new Map()); const b = g.get(k); if (!b.has(e.v.nombre)) b.set(e.v.nombre, []); b.get(e.v.nombre).push('N' + e.id); }
  return [...g].map(([k, b]) => `${k} bajo ${yLista([...b].map(([n, l]) => `${n} (en ${yLista(l)})`))}`).join('; ');
}
function textoSug(id, v) {
  const junto = (geoUnion(id) || {}).emp ? 'junto a la unión' : 'junto al pilar', mias = [...new Set(v.ext.filter(e => e.id === id).map(e => e.v.nombre))], una = v.ext.length === 1, n = mias.length > 1, ini = v.viga ? `${yLista(mias)} no ${n ? 'cumplen' : 'cumple'}${v.viga > 1 ? ' ' + junto : `, con ${n ? 'sus momentos mayores' : 'su momento mayor'} ${junto}`}` : 'Esta unión no cumple ni con los refuerzos automáticos';
  if (v.bien) return `<p><b>${ini} (${pctAcero(v.antes)} %).</b> Con ${una ? 'una cartela' : `${v.ext.length} cartelas`} de ${textoExtremos(v.ext)} ${v.ext.length > 1 ? 'cumplirían' : 'cumpliría'} ${yLista([...new Set(v.ext.map(e => e.v.nombre)), v.ext.length > 1 ? 'sus nudos' : 'su nudo'])}, con un máximo del ${pctAcero(v.despues)} %.</p><button type="button" class="pri" data-sugap="${id}">${una ? 'Poner la cartela' : `Poner las ${v.ext.length} cartelas`}</button>`;
  return `<p><b>${ini} (${pctAcero(v.antes)} %)</b>, y una cartela no basta. Con las de ${textoExtremos(v.ext)}:</p><ul>${motivosSug(v).map(t => `<li>${esc(t)}</li>`).join('')}</ul>`;
}
/* Por qué no basta: lo peor de cada barra y de cada nudo, con lo que haría falta */
function motivosSug(v) {
  const g = new Map(); for (const f of v.fallos) { const k = f.t === 'union' ? 'N' + f.id : f.nombre || ''; if (!g.has(k) || g.get(k).eta < f.eta) g.set(k, f); }
  return [...g].sort((a, b) => b[1].eta - a[1].eta).slice(0, 4).map(([k, f]) => {
    if (f.t === 'calculo') return 'el cálculo no se puede completar.'; const p = pctAcero(f.eta) + ' %', q = f.c;
    if (f.t === 'union') return f.suya ? `la unión de ${k} sigue sin cumplir (${q.nombre.toLowerCase()}, ${p}).` : `la unión de ${k} deja de cumplir (${q.nombre.toLowerCase()}, ${p}).`;
    if (f.pilar) return `el pilar ${k} no cumple (${p}), porque la viga, más rígida, le pasa más momento.`; if (!f.suya) return `${k} no cumple (${q.nombre.toLowerCase()}, ${p}).`;
    if (/^(vue|est|esb|pan)$/.test(q.id)) return `${k} no cumple a pandeo o vuelco (${p}): hace falta sujetarla en más puntos o un perfil mayor.`;
    if (q.id === 'sec' && q.x !== null) return q.x > 0.25 * f.L && q.x < 0.75 * f.L ? `${k} también falla en el centro del vano (${p}): hace falta un perfil mayor.` : `${k} no cumple donde acaba la cartela (${p}): hace falta un perfil mayor.`;
    return `${k} no cumple (${q.nombre.toLowerCase()}, ${p}): hace falta un perfil mayor.`;
  });
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-sugap]'); if (!b) return; const q = sug.de.get(+b.dataset.sugap); if (!q || !q.v || !q.v.bien) return; recalculando(() => hacer(() => q.v.ext.forEach(x => { M.barra(x.b)[x.lado ? 'caj' : 'cai'] = { s: 1, l: x.l, h: x.h }; })));
});

/* ---------- En el modelo ---------- */
function cartelasVisor() {
  if (!M.barras.some(b => b.cai || b.caj)) return []; return nudosUnion(M).lista.flatMap(J => J.vigas.filter(v => v.ca && vis.veBarra(v.b.id)).flatMap(v => { const z = M.pieza(v.b.id), col = vis.sel.barras.has(z.id) ? NARANJA : (vis.colorDe && vis.colorDe(z)) || colorSeccion(z.sec); return solidosCartela(J, v).map(s => ({ ...s, col })); }));
}
