/* Pruebas del cálculo contra soluciones de manual (las ejecuta pruebas.html) */
'use strict';
function pruebasCalculo({ ok, cerca, ac }) {
  const S = ac('IPE', 'IPE 300'), mc = mecanica(S), lanza = (f, t) => { let m = ''; try { f(); } catch (e) { m = e.message; } ok(m.includes(t), `error esperado «${t}»: ${m}`); };
  const EI = mc.EIy, L = 6, q = 10, Pq = 20, e5 = 5e-4;
  /* Barra de A a B en tramos; ap: apoyos en A y B; cargas: con el formato del modelo, en la hipótesis 2 */
  const barra = ({ A = [0, 0, 0], B = [L, 0, 0], partes = 1, apA, apB, cargas = [], sec = S, ri = 0, rj = 0, giro = 0 }) => {
    const m = new Modelo(); m.cambiar(() => { const a = m.crearNudo(A, apA).id, b = m.crearNudo(B, apB).id; m.crearBarra(a, b, sec, { ri, rj, giro }); if (partes > 1) m.dividirPieza(1, partes); m.hip.forEach(h => { h.pp = 0; }); cargas.forEach(c => m.cargas.push({ id: m._idCarga(), hip: 2, ...c, pz: m.barra(1).pz })); }); return m;
  };
  const un = (m, t = [[2, 1]]) => calcularEstructura(m, [{ clave: 'x', nombre: 'x', tipo: 'h', t }]);
  const desp = (r, m, p, c) => r.casos[0].u[r.P.dof(m.nudoEn(p).id, c)], E = APOYOS.empotrado.gdl, AR = APOYOS.articulado.gdl, CX = APOYOS.deslizX.gdl, G = { t: 'Z-' };
  // en el centro de la barra completa: esfuerzos y flecha
  const centro = (r, x = L / 2) => { const e = r.P.E.find(e => x >= e.o - 1e-9 && x <= e.o + e.L + 1e-9), g = diagramaTramo(r, e, r.casos[0], 48), i = g.x.reduce((b, v, k) => Math.abs(v - (x - e.o)) < Math.abs(g.x[b] - (x - e.o)) ? k : b, 0); return { S: g.S[i], d: g.d[i] }; };

  { // voladizo con carga en punta
    const m = barra({ apA: E, cargas: [{ t: 'pun', P: Pq, s: 1, dir: G }] }), r = un(m); cerca(desp(r, m, [L, 0, 0], 2), -Pq * L ** 3 / (3 * EI), e5, 'voladizo: flecha PL³/3EI'); cerca(r.casos[0].reac.get(1)[2], Pq, 1e-9, 'voladizo: reacción'); cerca(Math.abs(r.casos[0].reac.get(1)[4]), Pq * L, 1e-9, 'voladizo: momento en el empotramiento');
    cerca(centro(r).S[4], Pq * L / 2, e5, 'voladizo: My en el centro'); cerca(centro(r).d[2], -Pq * (L / 2) ** 2 * (3 * L - L / 2) / (6 * EI), e5, 'voladizo: flecha en el centro (integración)');
    const r2 = un(barra({ apA: E, partes: 3, cargas: [{ t: 'pun', P: Pq, s: 1, dir: G }] })); cerca(r2.casos[0].u[r2.P.dof(2, 2)], -Pq * L ** 3 / (3 * EI), e5, 'voladizo en tres tramos');
  }
  { // biapoyada con carga uniforme
    const m = barra({ apA: AR, apB: [0, 1, 1, 1, 0, 0], cargas: [{ t: 'lin', q1: q, q2: q, a: 0, b: 1, dir: G }] }), r = un(m), c = centro(r); cerca(c.d[2], -5 * q * L ** 4 / (384 * EI), e5, 'biapoyada: flecha 5qL⁴/384EI'); cerca(-c.S[4], q * L * L / 8, e5, 'biapoyada: momento qL²/8'); cerca(r.casos[0].reac.get(1)[2], q * L / 2, 1e-9, 'biapoyada: reacción');
    const f = flechaPieza(r, m.barra(1).pz, r.casos[0]); cerca(f.f, 5 * q * L ** 4 / (384 * EI), e5, 'flecha de la pieza');
    const r4 = un(barra({ apA: AR, apB: [0, 1, 1, 1, 0, 0], partes: 4, cargas: [{ t: 'lin', q1: q, q2: q, a: 0, b: 1, dir: G }] })), c4 = centro(r4); cerca(c4.d[2], -5 * q * L ** 4 / (384 * EI), e5, 'biapoyada en cuatro tramos');
    const ra = un(barra({ apA: E, apB: E, ri: 1, rj: 1, cargas: [{ t: 'lin', q1: q, q2: q, a: 0, b: 1, dir: G }] })), ca = centro(ra); cerca(-ca.S[4], q * L * L / 8, e5, 'articulada en extremos empotrados: qL²/8'); cerca(ca.d[2], -5 * q * L ** 4 / (384 * EI), e5, 'articulada: flecha');
  }
  { // biempotrada: uniforme y puntual descentrada
    const m = barra({ apA: E, apB: E, cargas: [{ t: 'lin', q1: q, q2: q, a: 0, b: 1, dir: G }] }), r = un(m); cerca(Math.abs(r.casos[0].reac.get(1)[4]), q * L * L / 12, e5, 'biempotrada: qL²/12'); cerca(-centro(r).S[4], q * L * L / 24, e5, 'biempotrada: qL²/24 en el centro'); cerca(centro(r).d[2], -q * L ** 4 / (384 * EI), e5, 'biempotrada: flecha qL⁴/384EI');
    const a = 2, b = L - a, r2 = un(barra({ apA: E, apB: E, cargas: [{ t: 'pun', P: Pq, s: a / L, dir: G }] })); cerca(Math.abs(r2.casos[0].reac.get(1)[4]), Pq * a * b * b / (L * L), e5, 'biempotrada: Pab²/L²'); cerca(r2.casos[0].reac.get(1)[2], Pq * b * b * (3 * a + b) / L ** 3, e5, 'biempotrada: reacción con puntual');
    const t = un(barra({ apA: E, apB: E, partes: 3, cargas: [{ t: 'lin', q1: 2, q2: 9, a: 0.1, b: 0.8, dir: G }] })), u = un(barra({ apA: E, apB: E, cargas: [{ t: 'lin', q1: 2, q2: 9, a: 0.1, b: 0.8, dir: G }] })); cerca(centro(t).d[2], centro(u).d[2], 1e-4, 'trapezoidal parcial: igual con tramos o sin ellos'); cerca(t.casos[0].reac.get(1)[4], u.casos[0].reac.get(1)[4], 1e-6, 'trapezoidal parcial: momentos');
  }
  { // plano débil, giro de la sección, torsión y axil
    const ez = mc.EIz, r = un(barra({ apA: E, cargas: [{ t: 'pun', P: Pq, s: 1, dir: { t: 'Y+' } }] })); cerca(r.casos[0].u[r.P.dof(2, 1)], Pq * L ** 3 / (3 * ez), e5, 'voladizo en el plano débil');
    const g = un(barra({ apA: E, giro: 90, cargas: [{ t: 'pun', P: Pq, s: 1, dir: G }] })); cerca(g.casos[0].u[g.P.dof(2, 2)], -Pq * L ** 3 / (3 * ez), e5, 'sección girada 90°');
    const m = barra({ apA: E }); m.cambiar(() => m.cargas.push({ id: m._idCarga(), hip: 2, t: 'nudo', n: 2, F: [30, 0, 0, 4, 0, 0] })); const t = un(m); cerca(t.casos[0].u[t.P.dof(2, 3)], 4 * L / mc.GJ, 1e-9, 'torsión TL/GJ'); cerca(t.casos[0].u[t.P.dof(2, 0)], 30 * L / mc.EA, 1e-9, 'axil NL/EA'); cerca(centro(t).S[0], 30, 1e-9, 'axil positivo a tracción'); cerca(centro(t).S[3], 4, 1e-9, 'torsor');
    const v = un(barra({ A: [0, 0, 0], B: [0, 0, 5], apA: E })); ok(v.casos[0].reac.get(1).every(x => Math.abs(x) < 1e-9), 'pilar sin carga');
    const pp = barra({ apA: AR, apB: [0, 1, 1, 1, 0, 0] }); pp.cambiar(() => { pp.hip[0].pp = 1; }); const rp = un(pp, [[1, 1.35]]), w = propiedades(S).peso * 9.81e-3; cerca(rp.casos[0].reac.get(1)[2] + rp.casos[0].reac.get(2)[2], 1.35 * w * L, 1e-9, 'peso propio mayorado');
  }
  { // apoyo inclinado: la reacción es perpendicular a su plano
    const m = barra({ apA: [1, 1, 1, 1, 0, 0], apB: [0, 1, 1, 0, 0, 0], cargas: [{ t: 'lin', q1: q, q2: q, a: 0, b: 1, dir: G }] }); m.cambiar(() => { m.nudo(2).ej = { t: 'ang', i: 30, a: 180, g: 0 }; }); const r = un(m), R2 = r.casos[0].reac.get(2), n = normalApoyo(m.nudo(2).ej);
    ok(V.len(V.cross(R2.slice(0, 3), n)) < 1e-6 * V.len(R2.slice(0, 3)), 'reacción perpendicular al plano inclinado'); cerca(r.casos[0].reac.get(1)[2] + R2[2], q * L, 1e-9, 'equilibrio vertical'); cerca(r.casos[0].reac.get(1)[0] + R2[0], 0, 1e-9, 'equilibrio horizontal');
  }
  { // pórtico con cruz de tirantes: solo trabaja el traccionado
    const m = new Modelo(), H = 10, P0 = [[0, 0, 0], [4, 0, 0], [4, 0, 3], [0, 0, 3]]; m.cambiar(() => { const N = P0.map((p, k) => m.crearNudo(p, k < 2 ? [1, 1, 1, 1, 0, 1] : null).id); m.crearBarra(N[0], N[3], S); m.crearBarra(N[1], N[2], S); m.crearBarra(N[3], N[2], S, { ri: 1, rj: 1 }); m.crearCruz(N, { mat: 'acero', grado: 'S275', tipo: 'RED', d: 16 }); m.hip.forEach(h => { h.pp = 0; }); m.cargas.push({ id: 1, hip: 2, t: 'nudo', n: N[3], F: [H, 0, 0, 0, 0, 0], }, { id: 2, hip: 3, t: 'nudo', n: N[3], F: [-H, 0, 0, 0, 0, 0] }); });
    const casos = [{ clave: 'a', nombre: '+X', tipo: 'h', t: [[2, 1]] }, { clave: 'b', nombre: '−X', tipo: 'h', t: [[3, 1]] }], r = calcularEstructura(m, casos), tir = r.P.E.filter(e => e.tir), N = c => tir.map(e => r.casos[c].F[e.k][6]);
    ok(r.casos.every(c => c.activos.size === 1), 'un tirante activo en cada sentido: ' + r.casos.map(c => c.activos.size)); cerca(Math.max(...N(0)), H * 5 / 4, 1e-6, 'tirante: H / cos θ'); cerca(Math.min(...N(0)), 0, 1e-12, 'el comprimido no trabaja'); ok(N(0).join() !== N(1).join(), 'cambia de tirante con el sentido');
    m.cambiar(() => { m.barras = m.barras.filter(b => !esTirante(b.sec)); }); lanza(() => calcularEstructura(m, casos), 'inestable');
  }
  { // equilibrio global de la nave de ejemplo con todas sus combinaciones
    const m = ejemploNave(), C = combinaciones(m).map((c, i) => ({ clave: 'c' + i, nombre: 'C' + i, tipo: c.tipo, t: c.t })), r = calcularEstructura(m, C), F0 = c => c.t.reduce((s, [h, k]) => V.add(s, V.mul(m.resultante(m.resolverHip(h)), k)), [0, 0, 0]);
    ok(r.casos.every(c => { const R = [...c.reac.values()].reduce((s, v) => V.add(s, v.slice(0, 3)), [0, 0, 0]); return V.len(V.add(R, F0(c))) < 1e-6 * (1 + V.len(F0(c))); }), 'nave: reacciones en equilibrio ' + r.casos.map(c => V.len(V.add([...c.reac.values()].reduce((s, v) => V.add(s, v.slice(0, 3)), [0, 0, 0]), F0(c))).toExponential(1)).slice(0, 4) + ' · reacciones en equilibrio con las cargas en todas las combinaciones');
    ok(r.casos.every(c => !c.aviso), 'nave: tirantes estables: ' + r.avisos.join(' ')); ok(r.ms < 4000, `nave: ${r.casos.length} combinaciones en ${r.ms} ms`);
  }
  lanza(() => { const m = new Modelo(); m.cambiar(() => m.crearBarra(m.crearNudo([0, 0, 0]).id, m.crearNudo([1, 0, 0]).id, S)); calcularEstructura(m, [{ clave: 'a', nombre: 'a', tipo: 'h', t: [[2, 1]] }]); }, 'no tiene apoyos');
  lanza(() => calcularEstructura(barra({ apA: AR, apB: AR }), [{ clave: 'a', nombre: 'a', tipo: 'h', t: [[2, 1]] }]), 'inestable');
}
