/* Pruebas de las vistas por tres nudos */
'use strict';
function pruebasVistas({ ok, cerca, ac }) {
  const S = ac('IPE', 'IPE 200'), igual = (a, b, t = 1e-9) => a.every((v, i) => Math.abs(v - b[i]) < t);
  const visor = (m, w = 800, h = 600) => { const v = Object.create(Visor.prototype); Object.assign(v, { m, c2: { clientWidth: w, clientHeight: h }, cam: { obj: [0, 0, 0], yaw: -60, pitch: 25, dist: 20, orto: false }, plano: { tipo: 'XY', cota: 0 }, op: { solido: false }, guia: null, aisla: null, pedir() { } }); return v; };
  // Misma orientación que Planta y los alzados, venga como venga la normal
  for (const [t, n] of [['planta', [0, 0, 1]], ['alzado', [0, 1, 0]], ['perfil', [1, 0, 0]]]) for (const s of [1, -1]) {
    const v = visor(new Modelo()), c = miraPlano(V.mul(n, s)); v.vista(t); ok(Math.abs(v.cam.pitch - c.pitch) < 1e-9 && Math.abs(v.cam.yaw - c.yaw) < 1e-9, `orientación de ${t} con normal ${s}`);
  }
  // Cualquier plano se ve de frente, con u hacia la derecha y v hacia arriba; por detrás, reflejado
  for (const n of [[0, -0.3, 1], [0.2, 0.1, 1], [1, 1, 0], [-1, 2, 0.5], [0, 1, 1], [3, -1, -2], [0, 0, 1], [0, 0, -1], [1, 0, 0.002]]) for (const inv of [0, 1]) {
    const v = visor(new Modelo()), m = miraPlano(V.norm(n), inv), e = ejesPlano({ p: [1, 2, 3], n: m.n }); v.cam.yaw = m.yaw; v.cam.pitch = m.pitch; const B = v.base();
    ok(igual(B.f, V.mul(m.n, -1), 2e-3), `cámara perpendicular a ${n} ${inv}`); ok(V.dot(B.r, e.u) > 1 - 1e-6 && V.dot(B.u, e.v) > 1 - 1e-5, `ejes del plano ${n} ${inv}`); cerca(V.dot(V.cross(e.u, e.v), e.n), 1, 1e-9, 'triedro del plano directo');
    if (!inv && Math.abs(n[2]) > 0.01) ok(m.n[2] > 0, 'lo inclinado se mira desde arriba');
  }
  // Pórtico a dos aguas repetido: vista de un faldón
  const nave = () => { const m = new Modelo(); m.cambiar(() => { for (const y of [0, 5, 10]) { const N = [[0, y, 0], [0, y, 4], [5, y, 5], [10, y, 4], [10, y, 0]].map(p => m.crearNudo(p).id); for (let i = 0; i < 4; i++) m.crearBarra(N[i], N[i + 1], S); } for (const k of [2, 3, 4]) { m.crearBarra(k, k + 5, S); m.crearBarra(k + 5, k + 10, S); } }); return m; };
  {
    const m = nave(), v = visor(m), pl = m.planoDe([2, 3, 7]), c = miraPlano(pl.n); v.aisla = { p: pl.p, n: c.n };
    ok(String([...v.visibles().nudos]) === '2,3,7,8,12,13', 'nudos del faldón'); ok(v.visibles().barras.size === 3 + 4, 'barras del faldón'); ok(!v.veNudo(1) && v.veNudo(12) && !m.barras.some(b => b.i === 1 && v.veBarra(b.id)), 'lo de fuera no se ve');
    v.plano = { tipo: 'libre', ...ejesPlano({ p: pl.p, n: c.n }) }; v.mirar(c.yaw, c.pitch); ok(v.cam.orto, 'la vista no tiene perspectiva');
    const L = v.limites(); ok(igual(L[0], [0, 0, 4]) && igual(L[1], [5, 10, 5]), 'encuadre con lo que se ve');
    for (const i of [2, 3, 7, 8, 12, 13]) { const p = m.pos(i), q = v.proyectar(p); ok(q[0] > 0 && q[0] < 800 && q[1] > 0 && q[1] < 600, `N${i} dentro del dibujo`); ok(igual(v.enPlano(q[0], q[1]), p, 1e-6), `N${i}: del dibujo al plano`); ok(v.nudoBajo(q[0], q[1]).id === i, `N${i} se puede pinchar`); }
    const P = v.enPlano(333, 222), A = v.ajustar(P, 0.5), r = V.sub(A, pl.p); ok([v.plano.u, v.plano.v].every(e => { const x = V.dot(r, e) / 0.5; return Math.abs(x - Math.round(x)) < 1e-9; }) && Math.abs(V.dot(r, c.n)) < 1e-9 && V.len(V.sub(A, P)) < 0.36, 'ajuste al paso dentro del plano inclinado');
    const e = v.enVentana([-1, -1, 801, 601]); ok(e.nudos.size === 6 && e.barras.size === 7, 'la ventana solo coge lo que se ve'); const z = v.enVentana([801, 601, -1, -1]); ok(z.barras.size === 7, 'la ventana de cruce, también');
    const q = v.proyectar([2.5, 5, 4.5]), b = v.barraBajo(q[0], q[1], true); ok(b && b.i === 7 && b.j === 8, 'barra del faldón bajo el cursor');
    v.aisla = null; ok(v.veNudo(1) && v.enVentana([-9999, -9999, 9999, 9999]).nudos.size === 15, 'sin limitar se ve todo');
    m.cambiar(() => { m.nudo(12).z = 4.5; }); v.aisla = { p: pl.p, n: c.n }; ok(!v.veNudo(12), 'al mover un nudo se vuelve a mirar qué hay en el plano');
  }
  // Los planos de trabajo de siempre no cambian
  { const v = visor(nave()); for (const [t, p] of [['XY', [1.24, 3.26, 2]], ['XZ', [1.24, 2, 3.26]], ['YZ', [2, 1.24, 3.26]]]) { v.plano = { tipo: t, cota: 2 }; const q = v.proyectar(p), e = v.enPlano(q[0], q[1]); ok(igual(e, p, 1e-6) && e[PLANOS[t].n] === 2, 'plano de trabajo ' + t); ok(igual(v.ajustar(e, 0.5), p.map(x => Math.round(x * 2) / 2)), 'ajuste en ' + t); } }
  // Nudos que definen el plano y nombres
  {
    const m = nave(), N = l => nombrePlano(m, { n: l }); ok(tresNudos(m, [1, 2]) === null && tresNudos(m, [2, 7, 12]) === null, 'dos nudos o tres en línea no definen un plano'); ok(tresNudos(m, [1, 2, 3, 6]) === null, 'cuatro nudos en planos distintos');
    const t = tresNudos(m, [6, 7, 8, 9, 10]); ok(t && mismoPlano(m.planoDe(t), { p: [0, 5, 0], n: [0, -1, 0] }), 'plano de un pórtico entero'); ok(!mismoPlano(m.planoDe([1, 2, 3]), m.planoDe([6, 7, 8])), 'dos pórticos paralelos son planos distintos');
    ok(N([6, 7, 8]) === 'Alzado Y = 5,00 m' && N([2, 4, 7]) === 'Planta Z = 4,00 m' && N([1, 2, 6]) === 'Alzado X = 0,00 m', 'nombres de planos paralelos a los ejes'); ok(N([2, 3, 7]) === 'Inclinado N2-N3-N7' && N([1, 2, 10]) === 'Vertical N1-N2-N10', 'nombres de los demás'); ok(nombrePlano(m, { n: [2, 3, 7], nom: 'Faldón' }) === 'Faldón', 'nombre puesto a mano');
  }
  // Se guardan con la obra, y se quitan si dejan de tener sentido
  {
    const m = nave(); m.cambiar(() => { m.vistas.push({ id: 1, n: [2, 3, 7], nom: 'Faldón' }, { id: 2, n: [6, 7, 8], inv: 1 }); }); const t = m.texto(), k = new Modelo(); k.cargar(t); ok(k.texto() === t && k.vistas.length === 2, 'guardar y abrir con vistas');
    m.cambiar(() => m.borrar(new Set([2]), new Set())); ok(m.vistas.length === 1 && m.vistas[0].id === 2 && m.aviso.includes('una vista'), 'al borrar un nudo se quita su vista, con aviso'); m.deshacer(); ok(m.vistas.length === 2 && m.texto() === t, 'deshacer la recupera');
    m.cambiar(() => { const n = m.nudo(8); n.x = 0; n.z = 8; }); ok(!m.vistas.some(v => v.id === 2), 'tres nudos que quedan en línea'); m.deshacer(); const d = m.datos();
    const mal = [null, 5, {}, { id: 1, n: [2, 3] }, { id: 0, n: [2, 3, 7] }, { id: 1, n: [2, 3, 3] }, { id: 1, n: [2, 3, 99] }, { id: 1.5, n: [2, 3, 7] }, { id: 4, n: [2, 3, 7], nom: 7, otra: 1 }, { id: 4, n: [6, 7, 8] }, { id: 5, n: [2, 7, 12] }]; k.cargar({ ...d, vistas: mal }); ok(JSON.stringify(k.vistas) === '[{"id":4,"n":[2,3,7]}]', 'del archivo solo se toman vistas válidas'); for (const v of ['x', 7, null, undefined, { a: 1 }]) { k.cargar({ ...d, vistas: v }); ok(k.vistas.length === 0, 'archivo sin vistas'); }
    m.cambiar(() => m.vaciar()); ok(m.vistas.length === 0, 'obra nueva sin vistas');
  }
  // Al fusionar dos nudos, la vista pasa al que queda; si tenía los dos, deja de definir un plano
  {
    const m = nave(); let k; m.cambiar(() => { k = m.crearNudo([20, 0, 0]).id; }); m.nudo(k).x = 0; m.cambiar(() => { m.vistas.push({ id: 1, n: [k, 3, 7] }, { id: 2, n: [1, k, 8] }); });
    ok(m.vistas.length === 1, 'dos nudos en el mismo punto no definen un plano'); m.cambiar(() => m.fusionar(1, k)); ok(m.vistas.length === 1 && String(m.vistas[0].n) === '1,3,7', 'la vista sigue al nudo que queda');
  }
  // Planos casi horizontales o casi verticales: lo que se dibuja en el plano de trabajo no se sale de él
  for (const dz of [0, 1e-5, 0.003, 0.006, 0.0098, 0.011, 0.5]) for (const T of [p => p, ([x, y, z]) => [z, x, y], ([x, y, z]) => [y, z, x]]) {
    const m = new Modelo(); m.cambiar(() => { for (const p of [[0, 0, 4], [10, 0, 4 + dz], [0, 10, 4]]) m.crearNudo(T(p)); }); const pl = m.planoDe([1, 2, 3]), c = miraPlano(pl.n), k = ejeDePlano(c.n), v = visor(m);
    v.plano = k >= 0 ? { tipo: ['YZ', 'XZ', 'XY'][k], cota: pl.p[k] } : { tipo: 'libre', ...ejesPlano({ p: pl.p, n: c.n }) }; v.aisla = { p: pl.p, n: c.n }; v.mirar(c.yaw, c.pitch);
    const q = v.proyectar(T([10, 5, 4 + dz])), P = v.ajustar(v.enPlano(q[0], q[1]), 0.5); ok(Math.abs(V.dot(V.sub(P, pl.p), pl.n)) < 5e-4, `rejilla dentro del plano con ${dz} m de desnivel`);
    if (k < 0) { const e = v.plano; ok(Math.abs(V.dot(e.u, e.n)) < 1e-12 && Math.abs(V.len(e.u) - 1) < 1e-12, `ejes en el plano con ${dz} m de desnivel`); }
  }
}
