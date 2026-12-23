/* Pruebas de cargas (las ejecuta pruebas.html) */
'use strict';
function pruebasCargas({ ok, cerca, ac }) {
  const S = ac('IPE', 'IPE 200'), R0 = { mat: 'acero', grado: 'S275', tipo: 'RED', d: 16 }, G = { t: 'Z-' };
  const U = (a, b, t, e = 1e-6) => ok(V.len(V.sub(a, b)) < e, `${t}: ${a.map(v => v.toFixed(4))} ≠ ${b.map(v => v.toFixed(4))}`), lanza = (f, t) => { let m = ''; try { f(); } catch (e) { m = e.message; } ok(m.includes(t), `error esperado «${t}»: ${m}`); };
  const marco = P => { const m = new Modelo(); m.cambiar(() => { const N = P.map(p => m.crearNudo(p).id); N.forEach((a, i) => m.crearBarra(a, N[(i + 1) % N.length], S)); }); return m; }, todas = m => new Set(m.barras.map(b => b.id));
  const plano = (m, b = todas(m), n = new Set()) => { const c = m.contornoDe(b, n); m.cambiar(() => m.planos.push({ id: m.planos.length + 1, nombre: 'P' + (m.planos.length + 1), cont: c.cont })); return m.planos[m.planos.length - 1]; };
  const mete = (m, c) => m.cambiar(() => m.cargas.push({ id: m._idCarga(), hip: 2, ...c })), total = (m, h = 2) => m.resultante(m.resolverHip(h));
  // momento de las cargas respecto al origen: comprueba que el reparto conserva también la posición
  const momento = (m, r) => {
    let M0 = [0, 0, 0]; const en = (z, s, L, F) => { const a = m.pos(z.i); M0 = V.add(M0, V.cross(V.add(a, V.mul(V.sub(m.pos(z.j), a), s / L)), F)); };
    for (const l of r.lin) { const h = l.s1 - l.s0; for (const [x, w] of [[0, 1 / 6], [0.5, 4 / 6], [1, 1 / 6]]) en(l.z, l.s0 + h * x, l.L, V.mul(V.add(V.mul(l.q1, 1 - x), V.mul(l.q2, x)), h * w)); }
    for (const p of r.pun) en(p.z, p.s, p.L, p.P); return M0;
  };
  const area = b => b.st.reduce((s, x, k) => k ? s + (b.w[k] + b.w[k - 1]) / 2 * (x - b.st[k - 1]) : 0, 0);

  { // paño rectangular: solución conocida de trapecios y triángulos a 45°
    const m = marco([[0, 0, 3], [6, 0, 3], [6, 4, 3], [0, 4, 3]]), p = plano(m), r = m.repartoPlano(p); cerca(r.G.area, 24, 1e-9, 'área'); U(r.G.n, [0, 0, 1], 'normal hacia arriba'); ok(Math.abs(r.ajuste - 1) < 0.003, 'integración ' + r.ajuste);
    const a = r.barras.map(b => [b.L, area(b)]); ok(a.filter(x => x[0] === 6).every(x => Math.abs(x[1] - 8) < 0.02) && a.filter(x => x[0] === 4).every(x => Math.abs(x[1] - 4) < 0.02), 'trapecios 8 m² y triángulos 4 m²: ' + a.map(x => x[1].toFixed(3)));
    cerca(Math.max(...r.barras.find(x => x.L === 6).w), 2, 0.003, 'ancho máximo 2 m'); mete(m, { t: 'sup', plano: 1, q: 5, dir: G, ref: 'real' }); U(total(m), [0, 0, -120], 'resultante 120 kN');
    m.cambiar(() => m.crearReparto(m.reparto([1, 2, 3, 4], 1, false, 1, 1), S, true, true)); const v = m.repartoPlano(m.planos[0]).barras.filter(x => Math.abs(x.L - 4) < 1e-9 && m.pos(x.z.i)[0] > 0.5 && m.pos(x.z.i)[0] < 5.5);
    ok(v.length === 5 && v.every(x => Math.abs(Math.max(...x.w) - 1) < 0.01 && Math.abs(area(x) - 3.5) < 0.02), 'viguetas nuevas: ancho 1 m y 3,5 m²: ' + v.map(x => area(x).toFixed(3))); U(total(m), [0, 0, -120], 'la resultante no cambia'); U(momento(m, m.resolverHip(2)), [-240, 360, 0], 'centro de gravedad', 0.2);
  }
  { // faldón inclinado
    const h = 2, m = marco([[0, 0, 3], [6, 0, 3], [6, 4, 3 + h], [0, 4, 3 + h]]), p = plano(m), L = Math.hypot(4, h), n = V.norm([0, -h, 4]); cerca(m.geometriaPlano(p).area, 6 * L, 1e-9, 'faldón área'); U(m.geometriaPlano(p).n, n, 'faldón normal');
    mete(m, { t: 'sup', plano: 1, q: 1, dir: G, ref: 'planta' }); U(total(m), [0, 0, -24], 'nieve en proyección horizontal'); mete(m, { hip: 5, t: 'sup', plano: 1, q: 1, dir: { t: 'n' }, ref: 'real' }); U(total(m, 5), V.mul(n, -6 * L), 'viento perpendicular al faldón');
    mete(m, { hip: 3, t: 'sup', plano: 1, q: 2, dir: { t: 'ang', a: 90, e: -30 }, ref: 'real' }); U(total(m, 3), V.mul([0, Math.cos(Math.PI / 6), -0.5], 12 * L), 'dirección por ángulos globales');
  }
  { // contorno con esquina entrante
    const m = marco([[0, 0, 0], [8, 0, 0], [8, 3, 0], [3, 3, 0], [3, 7, 0], [0, 7, 0]]), p = plano(m), r = m.repartoPlano(p); ok(p.cont.length === 6, 'contorno en L'); cerca(r.G.area, 36, 1e-9, 'área en L'); ok(Math.abs(r.ajuste - 1) < 0.004 && r.puntos.length === 1, `L: ajuste ${r.ajuste}, puntos ${r.puntos.length}`);
    mete(m, { t: 'sup', plano: 1, q: 1, dir: G, ref: 'real' }); U(total(m), [0, 0, -36], 'resultante en L'); ok(r.barras.every(b => b.w.every(x => x >= 0 && x < 3)), 'L: anchos dentro de lo posible');
  }
  { // fachada sin barra en el suelo
    const m = new Modelo(); m.cambiar(() => m.entramado([0, 0, 0], [5, 5], [4], [3], S, S, 'empotrado')); const e = m.enPlano({ p: [0, 0, 0], n: [0, 1, 0] }), c = m.contornoDe(e.barras, new Set()); ok(!c.cerrado && c.cont.length === 4 && c.libres.length === 1, 'fachada abierta por abajo');
    const p = plano(m, e.barras), r = m.repartoPlano(p); U(r.G.n, [0, -1, 0], 'normal hacia fuera'); cerca(r.G.area, 30, 1e-9, 'área fachada'); ok(Math.abs(r.ajuste - 1) < 0.004, 'fachada ajuste ' + r.ajuste); mete(m, { hip: 5, t: 'sup', plano: 1, q: 0.8, dir: { t: 'n' }, ref: 'real' }); U(total(m, 5), [0, 24, 0], 'viento hacia dentro');
    m.cambiar(() => m.crearCruz(c.cont, R0)); ok(m.repartoPlano(m.planos[0]).barras.every(b => !esTirante(b.z.sec)), 'los tirantes no reciben carga'); m.cambiar(() => m.borrar(new Set([c.cont[0]]), new Set())); ok(!m.planos.length && !m.cargas.length && m.aviso.includes('plano de carga'), 'sin esquina se quita el plano, con aviso'); m.deshacer(); ok(m.planos.length === 1 && m.cargas.length === 1, 'y se recupera al deshacer');
  }
  { // plano que ocupa solo un vano de una viga continua
    const m = marco([[0, 0, 0], [5, 0, 0], [10, 0, 0], [10, 4, 0], [5, 4, 0], [0, 4, 0]]); m.cambiar(() => { m.crearBarra(m.nudoEn([5, 0, 0]).id, m.nudoEn([5, 4, 0]).id, S); m.unirAlineadas(m.barras.filter(b => m.pos(b.i)[1] === m.pos(b.j)[1]).map(b => b.id)); });
    const p = plano(m, new Set(), new Set([[0, 0, 0], [5, 0, 0], [5, 4, 0], [0, 4, 0]].map(q => m.nudoEn(q).id))), r = m.repartoPlano(p); cerca(r.G.area, 20, 1e-9, 'un solo vano'); const l = r.barras.filter(b => b.L === 10);
    ok(l.length === 2 && l.every(b => Math.abs(b.st[b.st.length - 1] - b.st[0] - 5) < 1e-6 && Math.abs(area(b) - 6) < 0.03), 'la viga de dos vanos se carga solo en uno: ' + l.map(b => area(b).toFixed(3)));
  }
  { // cargas en barras
    const m = marco([[0, 0, 0], [6, 0, 0], [6, 4, 0], [0, 4, 0]]), pz = m.barra(1).pz; mete(m, { t: 'lin', pz, q1: 2, q2: 8, a: 0, b: 1, dir: G }); mete(m, { t: 'pun', pz, P: 10, s: 0.75, dir: { t: 'X+' } }); U(total(m), [10, 0, -30], 'trapezoidal y puntual'); const M0 = momento(m, m.resolverHip(2)); U(M0, [0, 108, 0], 'posición de la trapezoidal');
    m.cambiar(() => m.dividirPieza(1, 4)); U(total(m), [10, 0, -30], 'dividir conserva la carga'); m.cambiar(() => m.separar(m.pieza(1).bs.map(b => b.id))); ok(m.cargas.length === 5 && new Set(m.cargas.map(c => c.id)).size === 5, 'separar reparte: ' + m.cargas.length); U(total(m), [10, 0, -30], 'separar conserva la resultante'); U(momento(m, m.resolverHip(2)), M0, 'separar conserva la posición');
    const t = m.texto(), k = new Modelo(); k.cargar(t); ok(k.texto() === t, 'cargas: guardar y abrir');
  }
  { // unir barras dibujadas en sentidos opuestos
    const m = new Modelo(); m.cambiar(() => { const N = [[0, 0, 0], [2, 0, 0], [5, 0, 0]].map(p => m.crearNudo(p).id); m.crearBarra(N[0], N[1], S); m.crearBarra(N[2], N[1], S); });
    for (const z of [1, 2]) { mete(m, { t: 'lin', pz: m.barra(z).pz, q1: 3, q2: 6, a: 0.2, b: 0.9, dir: { t: 'ly' } }); mete(m, { t: 'pun', pz: m.barra(z).pz, P: 4, s: 0.1, dir: { t: 'lz' } }); }
    const a = total(m), M0 = momento(m, m.resolverHip(2)); m.cambiar(() => m.unirAlineadas([1, 2])); ok(m.piezas().length === 1 && m.cargas.length === 4, 'unir con cargas'); U(total(m), a, 'unir conserva la resultante'); U(momento(m, m.resolverHip(2)), M0, 'unir conserva la posición');
    m.cambiar(() => { m.nudo(2).z = 1; }); ok(m.piezas().length === 2 && m.cargas.length === 4, 'al quebrarse, cada parte lleva lo suyo'); lanza(() => m.cambiar(() => m.asignar([1], R0)), 'cargas aplicadas');
  }
  { const m = marco([[0, 0, 0], [6, 0, 0], [6, 4, 0]]), P = propiedades(S).peso * (6 + 4 + Math.hypot(6, 4)) * 9.81e-3; U(total(m, 1), [0, 0, -P], 'peso propio'); mete(m, { t: 'nudo', n: 2, F: [1, 2, 3, 4, 5, 6] }); U(total(m), [1, 2, 3], 'carga en nudo'); }
  lanza(() => marco([[0, 0, 0], [6, 0, 0], [6, 4, 0], [0, 4, 1]]).contornoDe(new Set([1, 2, 3, 4]), new Set()), 'mismo plano');
  { // plano deformado o medido en proyección
    const m = marco([[0, 0, 0], [6, 0, 0], [6, 0, 4], [0, 0, 4]]); plano(m); mete(m, { t: 'sup', plano: 1, q: 1, dir: G, ref: 'planta' }); ok(m.comprobarCargas().length === 1, 'avisa de proyección nula'); m.cambiar(m.comprobarCargas()[0].arreglo); U(total(m), [0, 0, -24], 'y la corrige'); m.cambiar(() => { m.nudo(1).y = 1; }); ok(m.comprobarCargas().some(a => a.nivel === 'error'), 'avisa si el plano se alabea');
  }
  { // combinaciones del CTE
    const m = marco([[0, 0, 0], [6, 0, 0], [6, 4, 0]]), n = h => mete(m, { hip: h, t: 'nudo', n: 1, F: [0, 0, -1, 0, 0, 0] }), elu = () => combinaciones(m).filter(c => c.tipo === 'ELU').length;
    const esta = (tipo, t) => combinaciones(m).some(c => c.tipo === tipo && c.t.length === Object.keys(t).length && c.t.every(([h, k]) => Math.abs(k - t[h]) < 1e-9)); ok(elu() === 2, 'solo peso propio'); [3, 4, 5].forEach(n);
    ok(esta('ELU', { 1: 1.35, 3: 1.5, 4: 0.75, 5: 0.9 }) && esta('ELU', { 1: 1.35, 3: 1.05, 4: 1.5, 5: 0.9 }) && esta('ELU', { 1: 0.8, 5: 1.5 }) && esta('ELS característica', { 1: 1, 3: 1, 4: 0.5, 5: 0.6 }) && esta('ELS frecuente', { 1: 1, 3: 0.3, 5: 0.5 }) && esta('ELS casi permanente', { 1: 1, 3: 0.3 }), 'coeficientes del CTE'); ok(elu() === 26, 'número de ELU ' + elu());
    m.cambiar(() => m.hip.push({ id: 6, nombre: 'Viento −X', tipo: 'viento', pp: 0 }, { id: 7, nombre: 'Conservación', tipo: 'usoG', pp: 0 })); [6, 7].forEach(n);
    ok(combinaciones(m).every(c => { const h = c.t.map(x => x[0]); return !(h.includes(5) && h.includes(6)) && !(h.includes(7) && h.some(x => x > 2 && x < 7)); }), 'vientos excluyentes y conservación no concomitante'); ok(esta('ELU', { 1: 1.35, 7: 1.5 }), 'conservación sola');
  }
  { const m = new Modelo(); m.cargar('{"formato":"estructura3d","nudos":[],"barras":[]}'); ok(m.hip.length === 5 && !m.cargas.length, 'abre archivos anteriores sin cargas'); }
}
