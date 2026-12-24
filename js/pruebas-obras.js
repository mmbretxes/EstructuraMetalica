/* Pruebas de los cuatro ejemplos de obra: cumplen enteros, y la nave de cartelas no cumple sin ellas (las ejecuta pruebas.html) */
'use strict';
function pruebasObras({ ok }) {
  const casos = m => [...hipotesisActivas(m).map(h => ({ clave: 'h' + h.id, nombre: h.nombre, tipo: 'Hipótesis', t: [[h.id, 1]] })), ...combinaciones(m).map((c, i) => ({ clave: 'c' + (i + 1), nombre: `${i + 1}. ${c.tipo}`, tipo: c.tipo, t: c.t }))];
  const todo = m => { const R = calcularEstructura(m, casos(m)); return { m, R, A: comprobarAcero(m, R), U: comprobarUniones(m, R), C: comprobarCelosia(m, R) }; }, mal = l => l.filter(r => !r.cumple).map(r => `${r.id}: ${r.eta.toFixed(2)}`).join(', ');
  const V = todo(ejemploViviendas()), K = todo(ejemploNaveCartelas()), D = todo(ejemploNaveCercha(true)), I = todo(ejemploNaveCercha(false));
  for (const [q, n] of [[V, 'viviendas'], [K, 'nave con cartelas'], [D, 'cercha de dobles'], [I, 'cercha de IPN']]) {
    ok(q.R.casos.every(c => !c.aviso) && !q.R.avisos.length, `${n}: avisos del cálculo: ${q.R.avisos.join(' ')}`); ok(q.A.barras.length === q.m.piezas().length && !mal(q.A.barras), `${n}: perfiles que no cumplen ${mal(q.A.barras)}`); ok(!mal(q.U.lista), `${n}: uniones que no cumplen ${mal(q.U.lista)}`); ok(!mal(q.C.lista) && !q.C.otras.length, `${n}: nudos de cercha ${mal(q.C.lista)} ${JSON.stringify(q.C.otras)}`);
    const B = calcularBases(q.m, q.R); ok(B.zapatas.every(z => z.cumple && !z.avisos.length) && B.placas.every(p => p.cumple) && B.riostras.every(r => r.cumple), `${n}: cimentación o placas que no cumplen`);
    ok(new Modelo().cargar && (() => { const o = new Modelo(); o.cargar(q.m.texto()); return o.texto() === q.m.texto(); })(), `${n}: se guarda y se vuelve a abrir igual`);
  }
  ok(V.U.lista.length === 18 && D.C.lista.length === 36 && I.C.lista.length === 36, `nudos comprobados: ${V.U.lista.length}, ${D.C.lista.length}, ${I.C.lista.length}`);
  for (const [q, n] of [[V, 'viviendas'], [K, 'nave con cartelas']]) { const uni = q.m.uni; q.m.cambiar(() => { q.m.uni = validarUni({ ...uni, rig: 'tes' }); }); const U = comprobarUniones(q.m, q.R); ok(!mal(U.lista) && U.lista.some(r => r.D.te) && U.lista.every(r => !r.D.te === !r.J.vigas.length), `${n}: con chapa de testa no cumplen ${mal(U.lista)}`); q.m.cambiar(() => { q.m.uni = uni; }); }
  const S = todo(ejemploNaveCartelas({}, null)), din = q => Math.max(...q.A.barras.filter(b => b.sec.perfil === 'IPE 330').map(b => b.eta)); ok(din(S) > 1.1 && din(K) < 0.95 && S.U.lista.some(r => !r.cumple), `sin cartelas la viga llega a ${din(S).toFixed(2)} y con ellas a ${din(K).toFixed(2)}`);
  // un montante de cercha sobre un pilar de hastial no es pilar, y el de debajo sí; un pilar articulado sobre una viga que pasa sigue siendo pilar
  for (const q of [D, I]) { const P = tramosPilar(q.m); ok(q.m.barras.every(b => { const a = q.m.pos(b.i), c = q.m.pos(b.j), v = Math.abs(a[0] - c[0]) + Math.abs(a[1] - c[1]) < 1e-6; return P.has(b.id) === (v && Math.max(a[2], c[2]) < 5.01); }), 'pilares de la nave con cercha: ' + [...P].join()); }
  { const m = new Modelo(), s = { mat: 'acero', grado: 'S275', tipo: 'HEB', perfil: 'HEB 160', doble: null }; m.cambiar(() => { const n = (x, z, a) => m.crearNudo([x, 0, z], a).id, a = n(0, 0, APOYOS.empotrado.gdl), b = n(0, 3), c = n(0, 6), l = n(-3, 3), r = n(3, 3), pz = m.sp++; m.crearBarra(a, b, s); m.crearBarra(b, c, s, { ri: 1 }); m.crearBarra(l, b, s, { pz }); m.crearBarra(b, r, s, { pz }); }); ok(tramosPilar(m).size === 2, 'pilar articulado sobre viga continua'); }
}
