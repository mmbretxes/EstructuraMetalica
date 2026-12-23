/* Cálculo: panel, dibujo de resultados y tablas */
'use strict';
const cal = { R: null, viejo: false, error: '', ver: 'env:ELU', mag: 'My', escala: 1, solo: false, cache: new Map() };
const MAGS = { def: ['Deformada', ''], N: ['Axil N', 'kN'], Vy: ['Cortante Vy', 'kN'], Vz: ['Cortante Vz', 'kN'], T: ['Torsor T', 'kN·m'], My: ['Flector My', 'kN·m'], Mz: ['Flector Mz', 'kN·m'], R: ['Reacciones', ''] }, IMAG = { N: 0, Vy: 1, Vz: 2, T: 3, My: 4, Mz: 5 };
const ENVS = { 'ELU': 'Envolvente de resistencia (ELU)', 'ELS característica': 'Envolvente de servicio (ELS característica)' };

function casosCalculo() {
  const C = combinaciones(M); if (!C.length) throw new Error('No hay cargas: define antes alguna hipótesis con cargas.');
  return [...hipotesisActivas(M).map(h => ({ clave: 'h' + h.id, nombre: h.nombre, tipo: 'Hipótesis', t: [[h.id, 1]] })), ...C.map((c, i) => ({ clave: 'c' + (i + 1), nombre: `${i + 1}. ${c.tipo}: ${textoComb(c)}`, tipo: c.tipo, t: c.t }))];
}
/* Lo que influye en los esfuerzos: todo el modelo menos la cimentación */
const claveEstructura = () => { const d = { ...M.datos() }; delete d.cim; delete d.nombre; delete d.ace; delete d.uni; delete d.vistas; d.nudos = d.nudos.map(({ uni, cel, vig, ...n }) => n); d.barras = d.barras.map(({ ac, ani, anj, ...b }) => b); return JSON.stringify(d); };
/* Lo que influye en la cimentación: todo menos los datos de la comprobación de perfiles y de las uniones */
const claveCimentacion = () => { const d = { ...M.datos() }; delete d.ace; delete d.uni; delete d.vistas; d.nudos = d.nudos.map(({ uni, cel, vig, ...n }) => n); d.barras = d.barras.map(({ ac, ani, anj, ...b }) => b); return JSON.stringify(d); };
function lanzarCalculo() {
  cal.error = ''; cal.R = null; cal.va = true; cal.cache.clear(); const bt = $('#pCal [data-cal=calcular]'), av = $('#estCal'); if (bt) bt.disabled = true; if (av) av.textContent = 'Calculando…'; // desde el editor de uniones, el panel puede no estar
  setTimeout(() => {
    try {
      cal.R = calcularEstructura(M, casosCalculo()); cal.viejo = false; cal.clave = claveEstructura(); if (!cal.R.casos.some(c => c.tipo === cal.ver.slice(4)) && !cal.R.casos.some(c => c.clave === cal.ver.slice(2))) cal.ver = 'env:ELU';
    } catch (e) { cal.error = e.message; }
    cal.va = false; refrescar(); vis.refrescar();
  }, 30);
}
const casoVer = () => cal.R && cal.ver.startsWith('k:') && cal.R.casos.find(c => c.clave === cal.ver.slice(2));
const casosEnv = () => cal.R && cal.ver.startsWith('env:') ? cal.R.casos.filter(c => c.tipo === cal.ver.slice(4)) : null;
const valido = () => cal.R && !cal.viejo;

/* Esfuerzos de cada tramo en la vista actual: {x, S} para un caso, o {x, max, min} para una envolvente */
function datosVista() {
  const k = cal.ver; if (cal.cache.has(k)) return cal.cache.get(k); const R = cal.R, c = casoVer(), env = casosEnv(); let D;
  if (c) D = R.P.E.map(e => diagramaTramo(R, e, c));
  else D = R.P.E.map(e => {
    const xs = new Set(Array.from({ length: 25 }, (_, i) => e.L * i / 24)); for (const [, g] of e.cargas) g.puntos.forEach(p => { xs.add(p.x); xs.add(Math.min(e.L, p.x + 1e-7)); }); const x = [...xs].sort((a, b) => a - b), max = x.map(() => Array(6).fill(-Infinity)), min = x.map(() => Array(6).fill(Infinity));
    for (const q of env) { const cg = _cargasCaso(e, q); x.forEach((s, i) => esfuerzosEn(e, q.F[e.k], cg, s).forEach((v, j) => { if (v > max[i][j]) max[i][j] = v; if (v < min[i][j]) min[i][j] = v; })); }
    return { x, max, min };
  });
  cal.cache.set(k, D); return D;
}
/* Máximos por barra completa: {pz: {max: [6], min: [6]}} */
function maximosPiezas() {
  const k = 'max' + cal.ver; if (cal.cache.has(k)) return cal.cache.get(k); const D = datosVista(), o = new Map();
  cal.R.P.E.forEach((e, i) => { const d = D[i], r = o.get(e.z.pz) || { max: Array(6).fill(-Infinity), min: Array(6).fill(Infinity) }; (d.S || d.max).forEach(f => f.forEach((v, j) => { r.max[j] = Math.max(r.max[j], v); })); (d.S || d.min).forEach(f => f.forEach((v, j) => { r.min[j] = Math.min(r.min[j], v); })); o.set(e.z.pz, r); });
  cal.cache.set(k, o); return o;
}
function despMax(c, ve = () => true) { let m = 0, n = null; for (const q of M.nudos) { if (!ve(q.id)) continue; const d = V.len([0, 1, 2].map(k => c.u[cal.R.P.dof(q.id, k)])); if (d > m) { m = d; n = q.id; } } return { m, n }; }
function flechaMax(c) { const k = 'fl' + c.clave; if (cal.cache.has(k)) return cal.cache.get(k); let r = { f: 0, L: 1, pz: null, rel: Infinity }; for (const z of M.piezas()) { if (esTirante(z.sec)) continue; const f = flechaPieza(cal.R, z.pz, c); if (f.f > 1e-9 && f.L / f.f < r.rel) r = { ...f, pz: z.pz, id: z.id, rel: f.L / f.f }; } cal.cache.set(k, r); return r; }

function panelCalculo() {
  if (cal.vista !== 'esf') { const p = $('#pCal'), y = p.scrollTop; p.innerHTML = cal.vista === 'ace' ? panelAcero() : panelUniones(); p.scrollTop = y; return; }
  const p = $('#pCal'), R = cal.R, mm = v => fix(v * 1000, 1) + ' mm'; let H = vistaCal() + `<h2>Cálculo de esfuerzos</h2><p class="sv">Análisis lineal de todas las hipótesis y combinaciones; en las ELU, con imperfecciones y en segundo orden si hace falta (abajo, «Análisis»). Los tirantes comprimidos se retiran en cada combinación.</p>
    <button class="pri ancho" data-cal="calcular">${R ? 'Volver a calcular' : 'Calcular'}</button><p id="estCal" role="status" class="sv" style="margin-top:6px">${cal.error ? '' : R ? (cal.viejo ? '' : `Calculado: ${cuenta(R.casos.length, 'caso', 'casos')} en ${R.ms < 1000 ? R.ms + ' ms' : fix(R.ms / 1000, 1) + ' s'}.`) : ''}</p>`;
  if (cal.error) H += `<p class="err" role="alert">${esc(cal.error)}</p>`;
  if (R && cal.viejo) H += `<p class="err" role="alert">Has cambiado el modelo: estos resultados ya no valen. Vuelve a calcular.</p>`;
  if (valido()) {
    const hs = R.casos.filter(c => c.tipo === 'Hipótesis'), cs = R.casos.filter(c => c.tipo !== 'Hipótesis'), c = casoVer();
    H += campo('Ver', `<select data-cv="ver"><optgroup label="Envolventes">${opc(Object.entries(ENVS).filter(([t]) => cs.some(q => q.tipo === t)).map(([t, n]) => ['env:' + t, n]), cal.ver)}</optgroup><optgroup label="Hipótesis">${opc(hs.map(q => ['k:' + q.clave, q.nombre]), cal.ver)}</optgroup><optgroup label="Combinaciones">${opc(cs.map(q => ['k:' + q.clave, q.nombre]), cal.ver)}</optgroup></select>`) +
      `<div class="mags">${Object.entries(MAGS).map(([k, [t]]) => `<button type="button" data-mag="${k}" aria-pressed="${cal.mag === k}"${k === 'def' && !c ? ' disabled title="Elige una hipótesis o una combinación"' : ''}>${t}</button>`).join('')}</div>` +
      campo('Escala', `<input type="range" data-cv="escala" min="-2" max="2" step="0.1" value="${Math.log10(cal.escala)}" aria-label="Escala del dibujo">`) +
      `<label class="chk"><input type="checkbox" data-cv="solo"${cal.solo ? ' checked' : ''}> Dibujar solo las barras seleccionadas</label>`;
    if (c) { const d = despMax(c), f = flechaMax(c); H += `<dl><dt>Desplazamiento máximo</dt><dd>${mm(d.m)}${d.n ? ` en N${d.n}` : ''}</dd>${f.pz ? `<dt>Flecha relativa mayor</dt><dd>B${f.id}: ${mm(f.f)}, L/${Math.round(f.rel)}</dd>` : ''}</dl>`; if (c.aviso) H += `<p class="err">${esc(c.aviso)}</p>`; if (c.activos.size || R.P.E.some(e => e.tir)) H += `<p class="sv">Tirantes activos en este caso: ${c.activos.size} de ${R.P.E.filter(e => e.tir).length}.</p>`; }
    else H += '<p class="sv">La envolvente dibuja, en cada sección, el máximo y el mínimo de todas sus combinaciones.</p>';
    { const L = c ? [c] : R.casos.filter(q => q.tipo === 'ELU' && q.acr !== undefined), a = L.reduce((x, q) => q.acr < x.acr ? q : x, { acr: Infinity }), n2 = L.filter(q => q.segundo).length;
      if (L.length && L[0].acr !== undefined) H += `<dl><dt>αcr${c ? '' : ' mínimo'}</dt><dd>${a.acr === Infinity ? 'sin compresión en pilares' : fix(a.acr, 2) + (c ? '' : ` (comb. ${numComb(a.nombre) || ''})`)}</dd>${a.phi ? `<dt>Imperfección φ</dt><dd>1/${Math.round(1 / a.phi)}</dd>` : ''}</dl><p class="sv">${a.acr >= 10 ? 'αcr ≥ 10: basta con el primer orden.' : R.ana.seg ? `αcr < 10: ${c ? (c.segundo ? 'esta combinación se ha calculado' : 'no se ha podido calcular') : `${n2} de ${L.length} combinaciones se han calculado`} en segundo orden (P-Δ).` : 'αcr < 10: haría falta el segundo orden, y está desactivado.'}</p>`; }
    const ps = piezasSel(); if (ps.length === 1) H += detallePieza(ps[0], c);
    if (R.avisos.length) H += `<details><summary>${cuenta(R.avisos.length, 'aviso', 'avisos')} del cálculo</summary>${R.avisos.map(a => `<p class="sv">${esc(a)}</p>`).join('')}</details>`;
    { const an = validarAna(M.ana); H += `<h3>Análisis</h3>${campo('Imperfecciones', `<select data-ana="imp">${opc([[1, 'Sí, en las combinaciones ELU'], [0, 'No']], an.imp)}</select>`)}${campo('Segundo orden', `<select data-ana="seg">${opc([[1, 'Si αcr < 10 (P-Δ)'], [0, 'No, solo primer orden']], an.seg)}</select>`)}<p class="sv">Imperfección: el desplome inicial φ de EN 1993-1-1 5.3.2, como fuerzas horizontales en cabeza y pie de cada pilar. Sin cargas horizontales, cada combinación ELU se calcula dos veces, con el desplome en X y en Y. αcr: cuántas veces habría que multiplicar las cargas para que la estructura pandee lateralmente.</p>`; }
    H += '<p class="sv" style="margin-top:10px">No incluye la deformación por cortante. La resistencia y el pandeo de las barras de acero se comprueban en «Perfiles de acero», arriba.</p>';
  }
  p.innerHTML = H;
}
function detallePieza(z, c) {
  const r = maximosPiezas().get(z.pz); if (!r) return ''; const f = v => fix(Math.abs(v) < 5e-4 ? 0 : v, 2), fila = (t, j, u) => `<tr><td>${t}</td><td class="n">${f(r.max[j])}</td><td class="n">${f(r.min[j])}</td><td>${u}</td></tr>`;
  let h = `<h3>Barra B${z.id} · ${esc(nombreSeccion(z.sec))}</h3><table class="detalle"><thead><tr><th></th><th class="n">Máximo</th><th class="n">Mínimo</th><th></th></tr></thead><tbody>${fila('N', 0, 'kN')}${fila('Vy', 1, 'kN')}${fila('Vz', 2, 'kN')}${fila('T', 3, 'kN·m')}${fila('My', 4, 'kN·m')}${fila('Mz', 5, 'kN·m')}</tbody></table>`;
  if (c && !esTirante(z.sec)) { const q = flechaPieza(cal.R, z.pz, c); h += `<p>Flecha relativa: ${fix(q.f * 1000, 1)} mm${q.f > 1e-9 ? `, L/${Math.round(q.L / q.f)}` : ''} (L = ${fix(q.L)} m)</p>`; }
  return h;
}
$('#pCal').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.cal) lanzarCalculo(); else if (b.dataset.mag) { cal.mag = b.dataset.mag; refrescar(); } });
$('#pCal').addEventListener('change', e => { const k = e.target.dataset.ana; if (k) hacer(() => { M.ana = validarAna({ ...M.ana, [k]: +e.target.value }); }); });
$('#pCal').addEventListener('input', e => { const k = e.target.dataset.cv; if (k === 'escala') { cal.escala = 10 ** +e.target.value; vis.pedir(); } else if (k === 'solo') { cal.solo = e.target.checked; vis.pedir(); } else if (k === 'ver') { cal.ver = e.target.value; if (cal.mag === 'def' && !casoVer()) cal.mag = 'My'; refrescar(); } });

/* ---------- Tablas ---------- */
function tablaEsfuerzos() {
  if (!valido()) return `<p class="vacio">${cal.viejo ? 'Los resultados ya no valen: vuelve a calcular.' : 'Todavía no hay resultados. Pulsa Calcular en la fase Cálculo.'}</p>`;
  const r = maximosPiezas(), c = casoVer(), f = v => fix(Math.abs(v) < 5e-4 ? 0 : v, 2), am = (o, j) => f(Math.max(Math.abs(o.max[j]), Math.abs(o.min[j])));
  return `<p class="vacio">${esc(c ? c.nombre : ENVS[cal.ver.slice(4)])}. Valores máximos de cada barra; N positivo a tracción.</p><table><thead><tr><th>Barra</th><th>Sección</th><th class="n">L (m)</th><th class="n">N máx (kN)</th><th class="n">N mín (kN)</th><th class="n">|Vy|</th><th class="n">|Vz|</th><th class="n">|T|</th><th class="n">|My|</th><th class="n">|Mz| (kN·m)</th>${c ? '<th class="n">Flecha (mm)</th><th class="n">L/flecha</th>' : ''}</tr></thead><tbody>${M.piezas().map(z => { const o = r.get(z.pz); if (!o) return ''; const q = c && !esTirante(z.sec) ? flechaPieza(cal.R, z.pz, c) : null; return `<tr data-b="${z.id}"${sel.barras.has(z.id) ? ' class="sel"' : ''}><td>B${z.id}</td><td>${esc(nombreSeccion(z.sec))}</td><td class="n">${fix(M.largo(z))}</td><td class="n">${f(o.max[0])}</td><td class="n">${f(o.min[0])}</td>${[1, 2, 3, 4, 5].map(j => `<td class="n">${am(o, j)}</td>`).join('')}${c ? `<td class="n">${q ? fix(q.f * 1000, 1) : '–'}</td><td class="n">${q && q.f > 1e-9 ? Math.round(q.L / q.f) : '–'}</td>` : ''}</tr>`; }).join('')}</tbody></table>`;
}
function tablaReacciones() {
  if (!valido()) return `<p class="vacio">${cal.viejo ? 'Los resultados ya no valen: vuelve a calcular.' : 'Todavía no hay resultados.'}</p>`;
  const c = casoVer(), L = c ? [c] : casosEnv(), ids = [...L[0].reac.keys()], cab = '<th class="n">Fx (kN)</th><th class="n">Fy</th><th class="n">Fz</th><th class="n">Mx (kN·m)</th><th class="n">My</th><th class="n">Mz</th>', f = v => fix(Math.abs(v) < 5e-4 ? 0 : v, 2);
  if (c) { const S = [0, 0, 0]; ids.forEach(i => c.reac.get(i).slice(0, 3).forEach((v, k) => { S[k] += v; })); return `<p class="vacio">${esc(c.nombre)}. En ejes globales; la reacción es la fuerza que el apoyo hace sobre la estructura.</p><table><thead><tr><th>Nudo</th>${cab}</tr></thead><tbody>${ids.map(i => `<tr data-n="${i}"><td>N${i}</td>${c.reac.get(i).map(v => `<td class="n">${f(v)}</td>`).join('')}</tr>`).join('')}<tr><td><b>Suma</b></td>${S.map(v => `<td class="n"><b>${f(v)}</b></td>`).join('')}<td></td><td></td><td></td></tr></tbody></table>`; }
  return `<p class="vacio">${esc(ENVS[cal.ver.slice(4)])}: máximo y mínimo de cada reacción.</p><table><thead><tr><th>Nudo</th><th></th>${cab}</tr></thead><tbody>${ids.map(i => ['máx', 'mín'].map((t, s) => `<tr data-n="${i}"><td>${s ? '' : 'N' + i}</td><td>${t}</td>${[0, 1, 2, 3, 4, 5].map(k => `<td class="n">${f((s ? Math.min : Math.max)(...L.map(q => q.reac.get(i)[k])))}</td>`).join('')}</tr>`).join('')).join('')}</tbody></table>`;
}

/* ---------- Dibujo ---------- */
const C_DIAG = '#1565c0', C_MIN = '#c62828', C_DEF = '#e0660a';
vis.capaCalculo = function (g, lin, txt) {
  if (modo !== 'calc' || !valido()) return; const R = cal.R, c = casoVer(), pr = p => vis.proyectar(p);
  const [a, b] = vis.limites(), tam = V.len(V.sub(b, a)) || 1;
  if (cal.mag === 'def') {
    if (!c) return; const D = datosVista(); const dm = despMax(c, i => vis.veNudo(i)), mx = dm.m; if (!mx) return; const k = 0.06 * tam / mx * cal.escala;
    R.P.E.forEach((e, i) => { if (!vis.veBarra(e.z.id)) return; const d = D[i], P = d.x.map((x, j) => pr(V.add(V.add(e.A, V.mul(e.R[0], x)), V.mul(V.add(V.add(V.mul(e.R[0], d.d[j][0]), V.mul(e.R[1], d.d[j][1])), V.mul(e.R[2], d.d[j][2])), k)))); g.strokeStyle = C_DEF; g.lineWidth = e.tir ? 1.4 : 2.2; g.setLineDash(e.tir && !c.activos.has(e.k) ? [4, 4] : []); g.beginPath(); P.forEach((q, j) => { if (q) j ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.stroke(); g.setLineDash([]); });
    const n = dm.n && M.nudo(dm.n); if (n) { const q = pr([n.x, n.y, n.z].map((v, j) => v + c.u[R.P.dof(n.id, j)] * k)); if (q) txt(`${fix(dm.m * 1000, 1)} mm`, q[0] + 8, q[1] - 10, C_DEF); }
    txt(`Desplazamientos ampliados ×${fix(k, 0)}`, 120, 20, C_DEF); return;
  }
  if (cal.mag === 'R') {
    const L = c ? [c] : casosEnv(), ids = [...L[0].reac.keys()].filter(i => vis.veNudo(i)); let mx = 0; const v = i => c ? c.reac.get(i) : [0, 1, 2, 3, 4, 5].map(k => { const a2 = L.map(q => q.reac.get(i)[k]); const hi = Math.max(...a2), lo = Math.min(...a2); return Math.abs(hi) >= Math.abs(lo) ? hi : lo; });
    ids.forEach(i => { mx = Math.max(mx, V.len(v(i).slice(0, 3))); });
    for (const i of ids) {
      const r = v(i), n = M.nudo(i), P = [n.x, n.y, n.z], F = r.slice(0, 3), l = V.len(F), q = pr(P); if (!q) continue;
      if (l > 1e-6) { const u = V.mul(F, 1 / l), L2 = 18 + 40 * l / mx, s = pr(V.sub(P, V.mul(u, L2 / vis.esc(q[2])))); if (s) { g.strokeStyle = g.fillStyle = '#2e7d32'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(s[0], s[1]); g.lineTo(q[0], q[1]); g.stroke(); const dx = q[0] - s[0], dy = q[1] - s[1], h = Math.hypot(dx, dy) || 1; g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(q[0] - 7 * dx / h - 3 * dy / h, q[1] - 7 * dy / h + 3 * dx / h); g.lineTo(q[0] - 7 * dx / h + 3 * dy / h, q[1] - 7 * dy / h - 3 * dx / h); g.fill(); } }
      const t = ['X', 'Y', 'Z'].map((k, j) => Math.abs(r[j]) > 0.005 ? `${k} ${fix(r[j], 1)}` : '').filter(Boolean).join('  '), m = ['X', 'Y', 'Z'].map((k, j) => Math.abs(r[3 + j]) > 0.005 ? `M${k.toLowerCase()} ${fix(r[3 + j], 1)}` : '').filter(Boolean).join('  ');
      if (t) txt(t + ' kN', q[0] + 8, q[1] + 14, '#2e7d32'); if (m) txt(m + ' kN·m', q[0] + 8, q[1] + 28, '#2e7d32');
    }
    return;
  }
  const j = IMAG[cal.mag], D = datosVista(), dir = e => cal.mag === 'Vy' ? e.R[1] : cal.mag === 'Mz' ? V.mul(e.R[1], -1) : e.R[2]; let mx = 1e-9;
  const solo0 = cal.solo && piezasSel().length ? new Set(piezasSel().map(p => p.pz)) : null;
  D.forEach((d, i) => { if (vis.veBarra(R.P.E[i].z.id) && (!solo0 || solo0.has(R.P.E[i].z.pz))) (d.S ? [d.S] : [d.max, d.min]).forEach(L => L.forEach(f => { mx = Math.max(mx, Math.abs(f[j])); })); });
  const sel1 = piezasSel(), pocas = M.piezas().filter(p => vis.veBarra(p.id)).length <= 40, et = new Map(), fin = [], solo = cal.solo && sel1.length ? new Set(sel1.map(p => p.pz)) : null;
  R.P.E.forEach((e, i) => {
    if (!vis.veBarra(e.z.id) || (solo && !solo.has(e.z.pz))) return; const d = D[i]; for (const [L, col] of d.S ? [[d.S, C_DIAG]] : [[d.max, C_DIAG], [d.min, C_MIN]]) {
      const pts = d.x.map((x, k) => { const P = V.add(e.A, V.mul(e.R[0], x)), q = pr(P); if (!q) return null; const o = pr(V.add(P, V.mul(dir(e), L[k][j] / mx * 42 * cal.escala / vis.esc(q[2])))); return o && [q, o, L[k][j]]; }).filter(Boolean); if (pts.length < 2) continue;
      g.fillStyle = col === C_DIAG ? 'rgba(21,101,192,.13)' : 'rgba(198,40,40,.10)'; g.beginPath(); pts.forEach(([q], k) => k ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); for (let k = pts.length - 1; k >= 0; k--) g.lineTo(pts[k][1][0], pts[k][1][1]); g.closePath(); g.fill();
      g.strokeStyle = col; g.lineWidth = 1.5; g.beginPath(); pts.forEach(([, o], k) => k ? g.lineTo(o[0], o[1]) : g.moveTo(o[0], o[1])); g.stroke();
      const ext = pts.reduce((m2, p) => Math.abs(p[2]) > Math.abs(m2[2]) ? p : m2), kz = e.z.pz + col, u = et.get(kz); if (!u || Math.abs(ext[2]) > Math.abs(u[2])) et.set(kz, [ext[1], ext[2], col, e.z]);
      // en las barras seleccionadas, también el valor en cada extremo de la pieza
      if (sel1.some(p => p.pz === e.z.pz)) { const T = R.P.dePz.get(e.z.pz); if (e === T[0]) fin.push([pts[0], pts[pts.length - 1], col]); if (e === T[T.length - 1]) fin.push([pts[pts.length - 1], pts[0], col]); }
    }
  });
  const ya = [];
  for (const [, [o, v, col, z]] of et) if (Math.abs(v) > mx * 0.02 && (pocas || sel1.some(p => p.pz === z.pz) || Math.abs(v) > 0.9 * mx)) { txt(fix(v, 1), o[0], o[1] - 8, col, 'center'); ya.push([o, v]); }
  const env = !casoVer();
  for (const [[q, o, v], [q2], col] of fin) {
    if (ya.some(([p, w]) => Math.hypot(p[0] - o[0], p[1] - o[1]) < 4 && Math.abs(w - v) < 1e-9)) continue; // ya rotulado como máximo
    const dx = q2[0] - q[0], dy = q2[1] - q[1], h = Math.hypot(dx, dy) || 1, s = Math.min(22, h / 4); // hacia dentro de la barra, lejos del nombre del nudo
    txt(fix(Math.abs(v) < 5e-4 ? 0 : v, 2), o[0] + dx / h * s, o[1] + dy / h * s + (env && col === C_MIN ? 14 : -8), col, 'center');
  }
  txt(`${MAGS[cal.mag][0]} (${MAGS[cal.mag][1]}) · máximo ${fix(mx, 1)}`, 120, 20, C_DIAG);
};

/* ---------- Diagramas de las barras seleccionadas (pestaña Diagramas) ---------- */
function tablaDiagramas() {
  if (!valido()) return `<p class="vacio">${cal.viejo ? 'Los resultados ya no valen: vuelve a calcular.' : 'Todavía no hay resultados. Pulsa Calcular en la fase Cálculo.'}</p>`;
  const ps = piezasSel(); if (!ps.length) return '<p class="vacio">Selecciona una o varias barras para ver aquí sus diagramas de esfuerzos.</p>';
  const R = cal.R, D = datosVista(), c = casoVer(), idx = new Map(R.P.E.map((e, i) => [e, i])), lim = 12;
  let h = `<p class="vacio">${esc(c ? c.nombre : ENVS[cal.ver.slice(4)] + ': máximo en azul y mínimo en rojo')}. Valores positivos hacia arriba; N positivo a tracción. Distancias desde el nudo inicial.</p>`;
  for (const z of ps.slice(0, lim)) {
    const T = R.P.dePz.get(z.pz); if (!T) continue; const Lt = T.reduce((m, e) => Math.max(m, e.o + e.L), 0), pts = { x: [], a: [], b: [] };
    for (const e of T) { const d = D[idx.get(e)]; d.x.forEach((x, k) => { pts.x.push(e.o + x); pts.a.push(d.S ? d.S[k] : d.max[k]); pts.b.push(d.S ? null : d.min[k]); }); }
    h += `<div class="dgPieza"><h4>B${z.id} · ${esc(nombreSeccion(z.sec))} · N${z.i} → N${z.j} · L = ${fix(Lt)} m</h4><div class="dgFila">${Object.entries(IMAG).map(([m, j]) => graficoEsf(m, j, pts, Lt)).join('')}</div></div>`;
  }
  if (ps.length > lim) h += `<p class="vacio">Se muestran las ${lim} primeras barras de las ${ps.length} seleccionadas.</p>`;
  return h;
}
function graficoEsf(m, j, P, Lt) {
  const W = 250, H = 118, ml = 8, mr = 8, mt = 22, mb = 16, a = P.a.map(f => f[j]), b = P.b[0] ? P.b.map(f => f[j]) : null, todos = b ? a.concat(b) : a;
  const mx = Math.max(1e-9, ...todos.map(Math.abs)), nulo = mx < 5e-4, X = x => ml + (W - ml - mr) * x / (Lt || 1), y0 = mt + (H - mt - mb) / 2, Y = v => y0 - (nulo ? 0 : v / mx) * (H - mt - mb) / 2;
  const f = v => fix(Math.abs(v) < 5e-4 ? 0 : v, 2), curva = (v, col, fill) => { const l = P.x.map((x, k) => `${X(x).toFixed(1)},${Y(v[k]).toFixed(1)}`).join(' '); return `<polygon points="${X(P.x[0]).toFixed(1)},${y0} ${l} ${X(P.x[P.x.length - 1]).toFixed(1)},${y0}" fill="${fill}" stroke="none"/><polyline points="${l}" fill="none" stroke="${col}" stroke-width="1.4"/>`; };
  const rot = (v, col, abajo) => { const n = v.length - 1, k = v.reduce((m2, w, i) => Math.abs(w) > Math.abs(v[m2]) ? i : m2, 0), t = [], dy = w => abajo === null ? (w >= 0 ? -4 : 11) : abajo ? 11 : -4; // envolvente: máximo encima de su curva y mínimo debajo
    t.push(`<text x="${X(P.x[0]) + 2}" y="${Y(v[0]) + dy(v[0])}" fill="${col}">${f(v[0])}</text>`, `<text x="${X(P.x[n]) - 2}" y="${Y(v[n]) + dy(v[n])}" fill="${col}" text-anchor="end">${f(v[n])}</text>`);
    if (k > 0 && k < n && Math.abs(v[k]) > 1.02 * Math.max(Math.abs(v[0]), Math.abs(v[n])) + 1e-6) t.push(`<text x="${X(P.x[k])}" y="${Y(v[k]) + dy(v[k])}" fill="${col}" text-anchor="middle">${f(v[k])} (x = ${fix(P.x[k], 2)})</text>`);
    return t.join(''); };
  return `<svg class="dg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${MAGS[m][0]} de la barra"><text x="${ml}" y="12" class="dgT">${MAGS[m][0]} (${MAGS[m][1]})</text>
    ${nulo ? '' : (b ? curva(b, C_MIN, 'rgba(198,40,40,.10)') : '') + curva(a, C_DIAG, 'rgba(21,101,192,.13)')}<line x1="${X(0)}" y1="${y0}" x2="${X(Lt)}" y2="${y0}" stroke="#555" stroke-width="1.2"/>
    ${nulo ? `<text x="${W / 2}" y="${y0 - 5}" text-anchor="middle" fill="#888">0</text>` : rot(a, C_DIAG, b ? false : null) + (b ? rot(b, C_MIN, true) : '')}</svg>`;
}
