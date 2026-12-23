/* Cargas: panel, tablas y dibujo */
'use strict';
const fc = { hip: 2, t: 'sup', plano: 0, q: '', dirS: 'Z-', ref: 'real', clase: 'lin', q1: '', q2: '', a: '0', b: '', P: '', s: '', dirB: 'Z-', rumbo: '0', elev: '-90', F: ['0', '0', '0', '0', '0', '0'], edit: 0, reparto: false, nota: '', ver: 'hip', comb: '' };
const DIR_TXT = { 'Z-': 'Vertical, hacia abajo (−Z)', 'Z+': 'Vertical, hacia arriba (+Z)', 'X+': 'Hacia +X', 'X-': 'Hacia −X', 'Y+': 'Hacia +Y', 'Y-': 'Hacia −Y', n: 'Perpendicular al plano', ly: 'Eje y de la barra', lz: 'Eje z de la barra', ang: 'Ángulo concreto…' };
const dirTexto = d => d.t === 'ang' ? `Rumbo ${fmt(d.a, 2)}°, elevación ${fmt(d.e, 2)}°` : DIR_TXT[d.t];
const hipAct = () => { let h = M.hip.find(q => q.id === fc.hip); if (!h) { h = M.hip[0]; fc.hip = h.id; } return h; };
const vecTxt = F => ['X', 'Y', 'Z'].map((k, i) => `${k} ${fix(Math.abs(F[i]) < 0.005 ? 0 : F[i])}`).join('   ');
/* guarda cálculos hasta el siguiente cambio del modelo */
function memo(k, f) { const m = M._memo; if (!m) return f(); if (!m.has(k)) m.set(k, f()); return m.get(k); }
const resuelta = h => memo('h' + h, () => M.resolverHip(h));

/* ---------- Combinaciones ---------- */
const claveComb = c => c.tipo + c.t.map(x => x.join(':')).join();
const listaComb = () => { try { return memo('comb', () => combinaciones(M)); } catch { return []; } };
const combAct = () => { const C = listaComb(); return C.find(c => claveComb(c) === fc.comb) || C[0]; };
const coefTxt = k => fix(k, 3).replace(/0$/, '');
const nombreHip = id => M.hip.find(h => h.id === id).nombre;
const textoComb = c => c.t.map(([h, k]) => `${coefTxt(k)} · ${nombreHip(h)}`).join('  +  ');
function escalar(c, k) { const x = { ...c }; if (c.t === 'nudo') x.F = c.F.map(v => v * k); else for (const q of ['q', 'q1', 'q2', 'P']) if (q in c) x[q] = c[q] * k; return x; }
/* Cargas que se dibujan: las de la hipótesis, o las de la combinación ya multiplicadas. En una combinación, las de cada plano se suman */
function cargasVista() {
  if (fc.ver === 'hip') { const h = hipAct().id; return M.cargas.filter(c => c.hip === h).map(c => ({ ...c, etq: [valorCarga(c)] })); }
  const C = combAct(), K = new Map(C ? C.t : []), o = [], P = new Map();
  for (const c of M.cargas) {
    const k = K.get(c.hip); if (!k) continue; const x = escalar(c, k); x.etq = [`${nombreHip(c.hip)}: ${valorCarga(x)}`]; if (c.t !== 'sup') { o.push(x); continue; }
    let G; try { G = M.geometriaPlano(M.planos.find(p => p.id === c.plano)); } catch { continue; } const v = V.mul(vectorDir(c.dir, G.n), x.q * (c.ref === 'planta' ? Math.abs(G.n[2]) : 1)), p = P.get(c.plano);
    if (p) { p.dir.v = V.add(p.dir.v, v); p.etq.push(...x.etq); } else P.set(c.plano, { id: -c.plano, t: 'sup', plano: c.plano, q: 1, dir: { t: 'v', v }, ref: 'real', etq: x.etq });
  }
  return [...P.values(), ...o];
}
const resultanteComb = c => c.t.reduce((s, [h, k]) => V.add(s, V.mul(M.resultante(resuelta(h)), k)), [0, 0, 0]);
function verComb(k) { fc.ver = 'comb'; fc.comb = k; fc.edit = 0; if (modo !== 'cargas') ponerModo('cargas'); refrescar(); }

function ponerModo(m) {
  modo = m; $$('[data-modo]').forEach(b => b.setAttribute('aria-pressed', b.dataset.modo === m)); $('#pCar').hidden = m !== 'cargas'; $('#pCal').hidden = m !== 'calc'; $('#pCim').hidden = m !== 'cim'; $('#pSel').hidden = $('#pSec').hidden = m !== 'geo';
  if (m !== 'geo' && herr !== 'sel') usar('sel'); if (m !== 'cargas') fc.edit = 0;
  if (m === 'cargas' && !['cargas', 'comb'].includes(tab)) tab = 'cargas'; else if (m === 'calc' && !['res', 'reac', 'diag', 'ace'].includes(tab)) tab = cal.vista === 'ace' ? 'ace' : 'res'; else if (m === 'cim') tab = cim.vista === 'pla' ? 'pla' : 'cim'; else if (m === 'geo' && ['cargas', 'comb', 'res', 'reac', 'diag', 'ace', 'cim', 'pla'].includes(tab)) tab = 'nudos';
  refrescar();
}
$('#modo').addEventListener('click', e => { if (e.target.dataset.modo) ponerModo(e.target.dataset.modo); });

/* Valores habituales según el tipo de hipótesis */
function preparar(tipo) { const f = TIPOS_HIP[tipo].fam; fc.dirS = f === 'viento' ? 'n' : 'Z-'; fc.ref = f === 'G' || f === 'viento' ? 'real' : 'planta'; }

const cIn = (t, k, v) => campo(t, `<input data-k="c_${k}" data-q="${k}" inputmode="decimal" value="${esc(v)}">`), cSel = (t, k, l, v) => campo(t, `<select data-k="c_${k}" data-q="${k}">${opc(l, v)}</select>`);
function campoDir(k, l) {
  return cSel('Dirección', k, [...l, 'ang'].map(d => [d, DIR_TXT[d]]), fc[k]) + (fc[k] === 'ang' ? cIn('Rumbo (°)', 'rumbo', fc.rumbo) + cIn('Elevación (°)', 'elev', fc.elev) + '<p class="sv">Respecto a los ejes globales. Rumbo en planta: 0 = X, 90 = Y. Elevación: 0 horizontal, −90 hacia abajo, 90 hacia arriba.</p>' : '');
}
function panelCargas() {
  const h = hipAct(), T = TIPOS_HIP[h.tipo], ps = piezasSel().filter(p => !esTirante(p.sec)), nn = sel.nudos.size, R = resuelta(h.id);
  if (!M.planos.some(p => p.id === fc.plano)) fc.plano = M.planos.length ? M.planos[0].id : 0; if (fc.edit && !M.cargas.some(c => c.id === fc.edit)) fc.edit = 0;
  const area = p => { try { return fix(M.geometriaPlano(p).area) + ' m²'; } catch { return 'no válido'; } };
  const enComb = fc.ver === 'comb', C = enComb && combAct(), nC = q => M.cargas.filter(c => c.hip === q.id).length;
  const vista = cargasVista(), planosH = `<h3>Planos de carga</h3>${M.planos.map(p => { const cs = vista.filter(c => c.t === 'sup' && c.plano === p.id); return `<div class="parte"><input data-k="c_pn${p.id}" data-pn="${p.id}" value="${esc(p.nombre)}" maxlength="40" aria-label="Nombre del plano"><span>${area(p)}</span><button data-ca="ver" data-p="${p.id}">Ver</button><button data-ca="borrarP" data-p="${p.id}" aria-label="Borrar el plano ${esc(p.nombre)}">Borrar</button></div><p class="cargaPlano${cs.length ? '' : ' sin'}">${cs.length ? cs.flatMap(c => enComb ? c.etq : [`${valorCarga(c)}, ${dirTexto(c.dir).toLowerCase().replace(/([xyz])\b/g, l => l.toUpperCase())}`]).map(esc).join('<br>') : `Sin carga en esta ${enComb ? 'combinación' : 'hipótesis'}`}</p>`; }).join('') || '<p class="sv">Todavía no hay ninguno.</p>'}`;
  const reparto = `<h3>Dibujo</h3><label class="op"><input type="checkbox" data-k="c_rep" data-rep2${fc.reparto ? ' checked' : ''}>Ver cómo se reparte la carga de los planos</label>`;
  const selVer = `<div class="seg"><button type="button" data-ver="hip" aria-pressed="${!enComb}">Una hipótesis</button><button type="button" data-ver="comb" aria-pressed="${enComb}">Una combinación</button></div>`;
  if (enComb) {
    const L = listaComb(), i = L.indexOf(C), ini = Math.max(0, Math.min(i - 150, L.length - 300));
    $('#pCar').innerHTML = `<h2>Viendo</h2>${selVer}` + (C ? `<select class="ancho" data-k="c_comb" data-comb aria-label="Combinación">${opc(L.slice(ini, ini + 300).map((c, k) => [claveComb(c), `${ini + k + 1}. ${c.tipo}: ${textoComb(c)}`]), claveComb(C))}</select>
      <div class="acc" style="margin-bottom:10px"><button data-ca="antes"${i ? '' : ' disabled'}>Anterior</button><button data-ca="despues"${i < L.length - 1 ? '' : ' disabled'}>Siguiente</button><span class="sv" style="align-self:center">${i + 1} de ${L.length}</span></div>
      <p><b>${C.tipo}</b>. Actúan a la vez:</p><dl>${C.t.map(([q, k]) => `<dt>${esc(nombreHip(q))}</dt><dd>× ${coefTxt(k)}</dd>`).join('')}</dl><dl><dt>Resultante (kN)</dt><dd style="white-space:pre">${vecTxt(resultanteComb(C))}</dd></dl>
      <p class="sv">Se dibujan las cargas ya multiplicadas. En cada plano, las flechas son la suma de todas. El peso propio de las barras cuenta, pero no se dibuja.</p>` : '<p class="sv">Todavía no hay combinaciones: ninguna hipótesis tiene cargas.</p>') + reparto + planosH + '<p class="sv">Para añadir o modificar cargas, vuelve a «Una hipótesis».</p>'; return;
  }
  let H = `<h2>Viendo</h2>${selVer}` + campo('Viendo y editando', `<select data-k="c_hip" data-q="hip">${opc(M.hip.map(q => [q.id, `${q.nombre} (${nC(q) ? cuenta(nC(q), 'carga', 'cargas') : q.pp ? 'automático' : 'vacía'})`]), h.id)}</select>`) + `<p class="sv">Elegirla aquí no activa ni desactiva nada: todas las que tienen cargas cuentan en el cálculo.</p>` + campo('Nombre', `<input data-k="c_hn" data-h="nombre" value="${esc(h.nombre)}" maxlength="60">`) +
    campo('Tipo', `<select data-k="c_ht" data-h="tipo">${opc(Object.entries(TIPOS_HIP).map(([k, t]) => [k, t.nombre]), h.tipo)}</select>`) +
    `<p class="sv">${T.psi ? `γ ${fix(M.coef.q)} · ψ₀ ${fmt(T.psi[0])} · ψ₁ ${fmt(T.psi[1])} · ψ₂ ${fmt(T.psi[2])}` : `γ ${fix(M.coef.gd)} desfavorable, ${fix(M.coef.gf)} favorable`}</p>` +
    (T.fam === 'G' ? `<label class="op"><input type="checkbox" data-k="c_pp" data-h="pp"${h.pp ? ' checked' : ''}>Incluir el peso propio de las barras</label>` : '') +
    `<dl><dt>Resultante (kN)</dt><dd style="white-space:pre">${vecTxt(M.resultante(R))}</dd></dl><div class="acc"><button data-ca="nueva">Nueva hipótesis</button><button data-ca="viento">Calcular viento (CTE)…</button><button data-ca="nieve">Calcular nieve (CTE)…</button>${M.hip.length > 1 ? '<button data-ca="borrarH">Borrar</button>' : ''}</div>`;
  H += planosH + `
    <p class="sv">Selecciona en el dibujo las barras que cierran el plano (o sus esquinas) y pulsa:</p><button data-ca="plano" class="ancho"${sel.barras.size || nn ? '' : ' disabled'}>Crear plano con lo seleccionado</button>${fc.nota ? `<p class="sv" role="status" style="margin-top:8px">${esc(fc.nota)}</p>` : ''}`;
  const seg = [['sup', 'En plano'], ['bar', 'En barras'], ['nudo', 'En nudos']];
  H += `<h3>${fc.edit ? `Modificar la carga C${fc.edit}` : 'Añadir carga'}</h3><div class="seg">${seg.map(([k, t]) => `<button type="button" data-tc="${k}" aria-pressed="${fc.t === k}"${fc.edit && fc.t !== k ? ' disabled' : ''}>${t}</button>`).join('')}</div>`;
  if (fc.t === 'sup') H += !M.planos.length ? '<p class="sv">Crea antes un plano de carga.</p>' : cSel('Plano', 'plano', M.planos.map(p => [p.id, p.nombre]), fc.plano) + cIn('Valor (kN/m²)', 'q', fc.q) + campoDir('dirS', ['Z-', 'n', 'X+', 'X-', 'Y+', 'Y-', 'Z+']) + cSel('Medida por m² de', 'ref', [['real', 'Superficie real'], ['planta', 'Proyección horizontal']], fc.ref) + (fc.dirS === 'n' ? '<p class="sv">Positivo: presión contra el plano. Negativo: succión.</p>' : '');
  else if (fc.t === 'bar') H += (fc.edit ? '' : `<p class="sv">${ps.length ? `Se aplica a ${cuenta(ps.length, 'barra seleccionada', 'barras seleccionadas')}.` : 'Selecciona en el dibujo una o varias barras.'}</p>`) + cSel('Carga', 'clase', [['lin', 'Repartida'], ['pun', 'Puntual']], fc.clase) +
    (fc.clase === 'lin' ? cIn('Al inicio (kN/m)', 'q1', fc.q1) + cIn('Al final (kN/m)', 'q2', fc.q2) + cIn('Desde (m)', 'a', fc.a) + cIn('Hasta (m)', 'b', fc.b) + '<p class="sv">Deja vacío «Al final» si es uniforme, y «Hasta» si llega al extremo.</p>' : cIn('Valor (kN)', 'P', fc.P) + cIn('A (m) del inicio', 's', fc.s)) + campoDir('dirB', ['Z-', 'Z+', 'X+', 'X-', 'Y+', 'Y-', 'ly', 'lz']);
  else H += (fc.edit ? '' : `<p class="sv">${nn ? `Se aplica a ${cuenta(nn, 'nudo seleccionado', 'nudos seleccionados')}.` : 'Selecciona en el dibujo uno o varios nudos.'}</p>`) + `<div class="tres">${['Fx', 'Fy', 'Fz', 'Mx', 'My', 'Mz'].map((t, i) => `<label>${t} (${i < 3 ? 'kN' : 'kN·m'})<input data-k="c_F${i}" data-f="${i}" inputmode="decimal" value="${esc(fc.F[i])}"></label>`).join('')}</div><p class="sv">En ejes globales. La gravedad es Fz negativa.</p>`;
  const puede = fc.edit || (fc.t === 'sup' ? M.planos.length : fc.t === 'bar' ? ps.length : nn);
  H += `<div class="acc"><button data-ca="poner" class="pri"${puede ? '' : ' disabled'}>${fc.edit ? 'Guardar cambios' : 'Añadir carga'}</button>${fc.edit ? '<button data-ca="cancelar">Cancelar</button>' : ''}</div>` + reparto;
  $('#pCar').innerHTML = H;
}
const valor = (t, nombre, ok = () => true) => { const v = num(t); if (Number.isNaN(v) || !ok(v)) throw new Error(`${nombre}: escribe un número válido.`); return v; };
const dirDe = k => fc[k] === 'ang' ? { t: 'ang', a: valor(fc.rumbo, 'Rumbo', v => Math.abs(v) <= 360), e: valor(fc.elev, 'Elevación', v => Math.abs(v) <= 90) } : { t: fc[k] };
function ponerCarga() {
  hacer(() => {
    const vieja = fc.edit && M.cargas.find(c => c.id === fc.edit), l = [], no0 = v => v !== 0;
    if (fc.t === 'sup') l.push({ t: 'sup', plano: +fc.plano, q: valor(fc.q, 'Valor', no0), dir: dirDe('dirS'), ref: fc.ref });
    else if (fc.t === 'bar') for (const p of vieja ? M.piezas().filter(q => q.pz === vieja.pz) : piezasSel().filter(q => !esTirante(q.sec))) {
      const L = M.largo(p), dir = dirDe('dirB'); if (dir.t === 'ang') { /* válida en ejes globales */ }
      if (fc.clase === 'lin') {
        const q1 = valor(fc.q1, 'Al inicio'), q2 = fc.q2.trim() ? valor(fc.q2, 'Al final') : q1, a = fc.a.trim() ? valor(fc.a, 'Desde', v => v >= 0) : 0, b = fc.b.trim() ? valor(fc.b, 'Hasta') : L; if (!q1 && !q2) throw new Error('Escribe una carga distinta de cero.');
        if (b > L + TOL || a >= b) throw new Error(`En B${p.id}, que mide ${fix(L)} m, el tramo cargado no es válido. Revisa «Desde» y «Hasta».`); l.push({ t: 'lin', pz: p.pz, q1, q2, a: a / L, b: Math.min(1, b / L), dir });
      } else { const s = valor(fc.s, 'Distancia al inicio', v => v >= 0); if (s > L + TOL) throw new Error(`La barra B${p.id} mide ${fix(L)} m: la carga queda fuera.`); l.push({ t: 'pun', pz: p.pz, P: valor(fc.P, 'Valor', no0), s: Math.min(1, s / L), dir }); }
    } else { const F = fc.F.map((t, i) => valor(t.trim() || '0', ['Fx', 'Fy', 'Fz', 'Mx', 'My', 'Mz'][i])); if (!F.some(no0)) throw new Error('Escribe alguna fuerza o momento distinto de cero.'); for (const n of vieja ? [vieja.n] : sel.nudos) l.push({ t: 'nudo', n, F }); }
    if (vieja) M.cargas[M.cargas.indexOf(vieja)] = { id: vieja.id, hip: vieja.hip, ...l[0] }; else l.forEach(c => M.cargas.push({ id: M._idCarga(), hip: fc.hip, ...c }));
    fc.edit = 0;
  });
}
function editarCarga(id) {
  const c = M.cargas.find(q => q.id === id); if (!c) return; if (modo !== 'cargas') ponerModo('cargas'); fc.ver = 'hip'; fc.hip = c.hip; fc.edit = id; const d = k => { fc[k] = c.dir.t; if (c.dir.t === 'ang') { fc.rumbo = fmt(c.dir.a, 4); fc.elev = fmt(c.dir.e, 4); } };
  if (c.t === 'sup') { fc.t = 'sup'; fc.plano = c.plano; fc.q = fmt(c.q, 4); fc.ref = c.ref; d('dirS'); } else if (c.t === 'nudo') { fc.t = 'nudo'; fc.F = c.F.map(v => fmt(v, 4)); }
  else { const L = M.largo(M.piezas().find(p => p.pz === c.pz)); fc.t = 'bar'; fc.clase = c.t; d('dirB'); if (c.t === 'lin') { fc.q1 = fmt(c.q1, 4); fc.q2 = fmt(c.q2, 4); fc.a = fmt(c.a * L, 4); fc.b = c.b > 1 - 1e-9 ? '' : fmt(c.b * L, 4); } else { fc.P = fmt(c.P, 4); fc.s = fmt(c.s * L, 4); } }
  señalarCarga(c); refrescar();
}
function señalarCarga(c) { sel.nudos = new Set(c.t === 'nudo' ? [c.n] : c.t === 'sup' ? M.planos.find(p => p.id === c.plano).cont : []); sel.barras = new Set(c.pz ? M.barras.filter(b => b.pz === c.pz).map(b => b.id) : []); }
function crearPlano() {
  let r; hacer(() => {
    r = M.contornoDe(sel.barras, sel.nudos); const id = M.planos.reduce((m, p) => Math.max(m, p.id), 0) + 1, p = { id, nombre: 'Plano ' + id, cont: r.cont }; M.planos.push(p); M.repartoPlano(p); fc.plano = id; fc.t = 'sup'; fc.edit = 0;
    const G = M.geometriaPlano(p), inc = Math.acos(Math.min(1, Math.abs(G.n[2]))) / _rad;
    fc.nota = `«${p.nombre}» creado: ${fix(G.area)} m², ${inc < 0.01 ? 'horizontal' : inc > 89.99 ? 'vertical' : `inclinado ${fmt(inc, 1)}°`}.` + (r.libres.length ? ` Sin barra en ${r.libres.map(([a, b]) => `N${a}–N${b}`).join(', ')}: su carga va a las demás.` : '');
  });
  if (r) { sel.barras.clear(); sel.nudos.clear(); refrescar(); }
}
$('#pCar').addEventListener('input', e => {
  const i = e.target, k = i.dataset.q; if (i.dataset.comb !== undefined) return verComb(i.value); if (i.dataset.f) { fc.F[+i.dataset.f] = i.value; return; } if (i.dataset.rep2 !== undefined) { fc.reparto = i.checked; return vis.pedir(); } if (!k) return;
  if (k === 'hip') { fc.hip = +i.value; fc.edit = 0; preparar(hipAct().tipo); return refrescar(); } fc[k] = k === 'plano' ? +i.value : i.value; if (i.tagName === 'SELECT') refrescar();
});
$('#pCar').addEventListener('change', e => {
  const i = e.target, k = i.dataset.h, id = fc.hip;
  if (i.dataset.pn) { const v = i.value.trim(); if (v) hacer(() => { M.planos.find(p => p.id === +i.dataset.pn).nombre = v; }); return; }
  if (!k) return; if (k === 'nombre' && !i.value.trim()) return refrescar();
  hacer(() => { const h = M.hip.find(q => q.id === id); if (k === 'pp') h.pp = i.checked ? 1 : 0; else h[k] = i.value.trim(); if (TIPOS_HIP[h.tipo].fam !== 'G') h.pp = 0; }); if (k === 'tipo') { preparar(i.value); refrescar(); }
});
$('#pCar').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const a = b.dataset.ca, p = +b.dataset.p;
  if (b.dataset.tc) { fc.t = b.dataset.tc; return refrescar(); }
  if (b.dataset.ver) { fc.ver = b.dataset.ver; fc.edit = 0; return refrescar(); }
  if (a === 'antes' || a === 'despues') { const L = listaComb(); return verComb(claveComb(L[L.indexOf(combAct()) + (a === 'antes' ? -1 : 1)])); }
  if (a === 'viento') return abrirViento(); if (a === 'nieve') return abrirNieve();
  if (a === 'plano') crearPlano(); else if (a === 'poner') ponerCarga(); else if (a === 'cancelar') { fc.edit = 0; refrescar(); }
  else if (a === 'ver') { sel.barras.clear(); sel.nudos = new Set(M.planos.find(q => q.id === p).cont); fc.plano = p; refrescar(); }
  else if (a === 'borrarP') { fc.nota = ''; hacer(() => { M.planos = M.planos.filter(q => q.id !== p); }); }
  else if (a === 'nueva') { const id = M.hip.reduce((m, h) => Math.max(m, h.id), 0) + 1, t = hipAct().tipo; hacer(() => M.hip.push({ id, nombre: `Hipótesis ${id}`, tipo: t, pp: 0 })); fc.hip = id; refrescar(); setTimeout(() => { const i = $('[data-k=c_hn]'); i.focus(); i.select(); }, 20); }
  else if (a === 'borrarH') hacer(() => { M.hip = M.hip.filter(h => h.id !== fc.hip); });
});
$('#pCar').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.target.dataset.q || e.target.dataset.f) && e.target.tagName === 'INPUT') { e.preventDefault(); $('[data-ca=poner]').click(); } });

/* ---------- Tablas ---------- */
function dondeCarga(c) { if (c.t === 'nudo') return 'Nudo N' + c.n; if (c.t === 'sup') return 'Plano ' + M.planos.find(p => p.id === c.plano).nombre.replace(/^Plano /, ''); const p = M.piezas().find(q => q.pz === c.pz), L = M.largo(p); return `Barra B${p.id}` + (c.t === 'pun' ? `, a ${fix(c.s * L)} m` : c.a > 1e-9 || c.b < 1 - 1e-9 ? `, de ${fix(c.a * L)} a ${fix(c.b * L)} m` : ''); }
function valorCarga(c) { if (c.t === 'sup') return `${fmt(c.q)} kN/m²`; if (c.t === 'pun') return `${fmt(c.P)} kN`; if (c.t === 'lin') return c.q1 === c.q2 ? `${fmt(c.q1)} kN/m` : `${fmt(c.q1)} a ${fmt(c.q2)} kN/m`; return ['Fx', 'Fy', 'Fz', 'Mx', 'My', 'Mz'].map((t, i) => c.F[i] ? `${t} ${fmt(c.F[i])}` : '').filter(Boolean).join(', '); }
function tablaCargas() {
  if (!M.cargas.length) return '<p class="vacio">Todavía no hay cargas. Pasa a Cargas en el panel de la derecha, elige una hipótesis y añádelas.</p>';
  const res = c => { try { return vecTxt(M.resultante(M.resolverCarga(c))); } catch { return 'no se aplica'; } };
  return `<table><thead><tr><th>Carga</th><th></th><th>Hipótesis</th><th>Dónde</th><th>Valor</th><th>Dirección</th><th>Resultante (kN)</th></tr></thead><tbody>${[...M.cargas].sort((a, b) => a.hip - b.hip || a.id - b.id).map(c => `<tr data-carga="${c.id}"${c.id === fc.edit ? ' class="sel"' : ''}><td>C${c.id}</td><td><button data-edc="${c.id}">Modificar</button> <button data-boc="${c.id}">Borrar</button></td><td>${esc(M.hip.find(h => h.id === c.hip).nombre)}</td><td>${esc(dondeCarga(c))}</td><td${c.nota ? ` title="${esc(c.nota)}"` : ''}>${valorCarga(c)}${c.nota ? `<br><span class="sv">${esc(c.nota)}</span>` : ''}</td><td>${c.t === 'nudo' ? 'Ejes globales' : dirTexto(c.dir)}${c.ref === 'planta' ? ', en proyección' : ''}</td><td style="white-space:pre">${res(c)}</td></tr>`).join('')}</tbody></table>`;
}
function tablaComb() {
  let C; try { C = memo('comb', () => combinaciones(M)); } catch (e) { return `<p class="vacio err">${esc(e.message)}</p>`; }
  const n = t => C.filter(c => c.tipo === t).length, co = (t, k) => `<label>${t} <input class="num" data-k="co_${k}" data-co="${k}" inputmode="decimal" value="${fix(M.coef[k])}"></label>`, MAX = 400;
  return `<div class="coefs"><b>Coeficientes γ (CTE DB-SE)</b>${co('Permanente desfavorable', 'gd')}${co('favorable', 'gf')}${co('Variable', 'q')}</div>` + (C.length ? `<p class="vacio">${cuenta(C.length, 'combinación', 'combinaciones')}: ${n('ELU')} de resistencia (ELU) y ${C.length - n('ELU')} de servicio (ELS). Solo cuentan las hipótesis que tienen cargas.</p>
    <table><thead><tr><th>N.º</th><th></th><th>Estado límite</th><th>Combinación</th></tr></thead><tbody>${C.slice(0, MAX).map((c, i) => `<tr data-comb="${esc(claveComb(c))}"${modo === 'cargas' && fc.ver === 'comb' && c === combAct() ? ' class="sel"' : ''}><td>${i + 1}</td><td><button>Ver</button></td><td>${c.tipo}</td><td>${esc(textoComb(c))}</td></tr>`).join('')}</tbody></table>${C.length > MAX ? `<p class="vacio">Se muestran las ${MAX} primeras.</p>` : ''}` : '<p class="vacio">No hay ninguna hipótesis con cargas.</p>');
}
$('#tabla').addEventListener('click', e => {
  const cb = e.target.closest('tr[data-comb]'); if (cb) return verComb(cb.dataset.comb);
  const d = e.target.dataset, tr = e.target.closest('tr[data-carga]'); if (!tr) return; const id = +tr.dataset.carga;
  if (d.boc) return hacer(() => { M.cargas = M.cargas.filter(c => c.id !== id); }); if (d.edc) return editarCarga(id); const c = M.cargas.find(q => q.id === id); fc.ver = 'hip'; fc.hip = c.hip; señalarCarga(c); refrescar();
});
$('#tabla').addEventListener('change', e => { const k = e.target.dataset.co; if (!k) return; const v = num(e.target.value); if (!(v >= 0 && v <= 10)) { e.target.classList.add('mal'); return pista('Escribe un coeficiente entre 0 y 10.', true); } hacer(() => { M.coef[k] = v; }); });

/* ---------- Dibujo ---------- */
const C_CARGA = '#a3195b', C_PLANO = '#00796b';
vis.capaCargas = function (g, lin, txt) {
  if (modo !== 'cargas') return; const h = fc.ver === 'hip' ? hipAct().id : 'c' + (combAct() ? claveComb(combAct()) : ''), pr = p => vis.proyectar(p), cargas = memo('v' + h, cargasVista);
  /* flecha que termina en P, con la dirección u y l píxeles de largo; devuelve su origen */
  const flecha = (P, u, l, col = C_CARGA, an = 1.6) => {
    const q = pr(P); if (!q) return null; const a = V.sub(P, V.mul(u, l / vis.esc(q[2]))), b = pr(a); if (!b) return null; const dx = q[0] - b[0], dy = q[1] - b[1], L = Math.hypot(dx, dy); g.strokeStyle = g.fillStyle = col; g.lineWidth = an; g.setLineDash([]);
    if (L < 3) { g.beginPath(); g.arc(q[0], q[1], 3.5, 0, 7); g.stroke(); return { a, p: b }; } const x = dx / L, y = dy / L, m = Math.min(7, L * 0.5);
    g.beginPath(); g.moveTo(b[0], b[1]); g.lineTo(q[0] - x * m * 0.7, q[1] - y * m * 0.7); g.stroke(); g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(q[0] - x * m - y * m * 0.45, q[1] - y * m + x * m * 0.45); g.lineTo(q[0] - x * m + y * m * 0.45, q[1] - y * m - x * m * 0.45); g.closePath(); g.fill(); return { a, p: b };
  };
  for (const p of M.planos) {
    let G; try { G = memo('g' + p.id, () => M.geometriaPlano(p)); } catch { continue; } if (vis.aisla && G.P.some(q => Math.abs(V.dot(V.sub(q, vis.aisla.p), vis.aisla.n)) >= 2 * TOL)) continue; const Q = G.P.map(pr); if (Q.some(q => !q)) continue; const cs = cargas.filter(c => c.t === 'sup' && c.plano === p.id);
    g.beginPath(); Q.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); g.fillStyle = cs.length ? 'rgba(0,121,107,.16)' : 'rgba(0,121,107,.05)'; g.fill(); g.strokeStyle = C_PLANO; g.lineWidth = 1.5; g.setLineDash([6, 4]); g.stroke(); g.setLineDash([]);
    const en = (x, y) => V.add(G.p, V.add(V.mul(G.e, x), V.mul(G.f, y))), X = G.pol.map(q => q[0]), Y = G.pol.map(q => q[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), pts = [];
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { const x = x0 + (x1 - x0) * (i + 0.5) / 5, y = y0 + (y1 - y0) * (j + 0.5) / 4; if (_p2.dentro(G.pol, x, y)) pts.push(en(x, y)); }
    if (!fc.reparto) cs.forEach(c => { const v = V.norm(V.mul(vectorDir(c.dir, G.n), Math.sign(c.q))); if (V.len(v) > 0.5) for (const P of pts) flecha(P, v, 26); });
    const m = pr(pts.length ? pts.reduce((s, P) => V.add(s, V.mul(P, 1 / pts.length)), [0, 0, 0]) : G.P[0]); if (m && (cs.length || p.id === fc.plano)) { txt(p.nombre, m[0], m[1] - 2, C_PLANO, 'center'); cs.flatMap(c => c.dir.t === 'v' ? [`${fix(V.len(c.dir.v))} kN/m²`] : c.etq).forEach((t, k) => txt(t, m[0], m[1] + 14 * (k + 1), C_CARGA, 'center')); }
  }
  // cargas lineales: las de barra siempre; el reparto de los planos, si se pide
  const R = memo('d' + h, () => { const o = []; for (const c of cargas) { let r; try { r = M.resolverCarga(c); } catch { continue; } const g2 = new Map(); for (const l of r.lin) { const k = l.z.pz; if (!g2.has(k)) g2.set(k, []); g2.get(k).push(l); } o.push({ c, grupos: [...g2.values()], pun: r.pun }); } return o; }).filter(r => r.c.t !== 'sup' || fc.reparto).map(r => vis.aisla ? { c: r.c, grupos: r.grupos.filter(l => vis.veBarra(l[0].z.id)), pun: r.pun.filter(p => vis.veBarra(p.z.id)) } : r); // con la vista limitada a un plano, solo lo suyo
  const mx = Math.max(1e-9, ...R.flatMap(r => r.grupos.flatMap(l => l.flatMap(s => [V.len(s.q1), V.len(s.q2)])))), nR = R.reduce((s, r) => s + r.grupos.length, 0);
  for (const { c, grupos, pun } of R) {
    for (const l of grupos) {
      const z = l[0].z, A = M.pos(z.i), d = V.sub(M.pos(z.j), A), en = s => V.add(A, V.mul(d, s / l[0].L)), alto = v => 34 * V.len(v) / mx, col = c.t === 'sup' ? '#6a3fb5' : C_CARGA; let top = null, pico = [0, null];
      const dib = c.t === 'sup' ? [...l.map(s => [s.s0, s.q1]), [l[l.length - 1].s1, l[l.length - 1].q2]] : Array.from({ length: 9 }, (_, k) => [l[0].s0 + (l[0].s1 - l[0].s0) * k / 8, V.add(V.mul(l[0].q1, 1 - k / 8), V.mul(l[0].q2, k / 8))]), paso = c.t === 'sup' ? Math.max(1, Math.round(dib.length / 10)) : 1;
      dib.forEach(([s, v], k) => {
        const P = en(s), q = pr(P), L = V.len(v); if (!q) { top = null; return; } const u = L > 1e-9 ? V.mul(v, 1 / L) : [0, 0, 0], t = pr(V.sub(P, V.mul(u, alto(v) / vis.esc(q[2])))); if (!t) { top = null; return; }
        if (top) { g.strokeStyle = col; g.lineWidth = 1.2; g.beginPath(); g.moveTo(top[0], top[1]); g.lineTo(t[0], t[1]); g.stroke(); } top = t; if (k % paso === 0 && alto(v) > 4) flecha(P, u, alto(v), col, 1.1); if (L > pico[0] + 1e-9) pico = [L, t];
      });
      if (pico[1] && (c.t !== 'sup' || nR < 15 || sel.barras.has(z.id))) txt(c.t === 'sup' ? `${fix(pico[0])} kN/m` : c.etq[0], pico[1][0], pico[1][1] - 8, col, 'center');
    }
    for (const p of pun) { const L = V.len(p.P); if (L < 1e-9) continue; const A = M.pos(p.z.i), f = flecha(V.add(A, V.mul(V.sub(M.pos(p.z.j), A), p.s / p.L)), V.mul(p.P, 1 / L), 46, C_CARGA, 2.4); if (f) txt(`${fix(L)} kN`, f.p[0], f.p[1] - 8, C_CARGA, 'center'); }
  }
  for (const c of cargas) if (c.t === 'nudo' && vis.veNudo(c.n)) for (const [k, u] of [[0, 'kN'], [3, 'kN·m']]) {
    const F = c.F.slice(k, k + 3), L = V.len(F); if (!L) continue; const n = V.mul(F, 1 / L), P = M.pos(c.n), f = flecha(P, n, 46, k ? '#6a3fb5' : C_CARGA, 2.4); if (!f) continue; if (k) flecha(V.sub(P, V.mul(n, 9 / vis.esc(pr(P)[2]))), n, 12, '#6a3fb5', 2.4); txt(`${fix(L)} ${u}`, f.p[0], f.p[1] - 8, k ? '#6a3fb5' : C_CARGA, 'center');
  }
};
preparar(hipAct().tipo); ponerModo('geo');
