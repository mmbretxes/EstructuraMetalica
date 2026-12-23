/* Pruebas del viento (las ejecuta pruebas.html). Valores esperados calculados a mano con las tablas del DB SE-AE */
'use strict';
function pruebasViento({ ok, cerca, ac }) {
  // la expresión del anejo D reproduce la tabla 3.4, redondeada a una décima
  const T34 = { I: [2.4, 2.7, 3, 3.1, 3.3, 3.4, 3.5, 3.7], II: [2.1, 2.5, 2.7, 2.9, 3, 3.1, 3.3, 3.5], III: [1.6, 2, 2.3, 2.5, 2.6, 2.7, 2.9, 3.1], IV: [1.3, 1.4, 1.7, 1.9, 2.1, 2.2, 2.4, 2.6], V: [1.2, 1.2, 1.2, 1.4, 1.5, 1.6, 1.9, 2] };
  for (const a in T34) [3, 6, 9, 12, 15, 18, 24, 30].forEach((z, i) => ok(Math.abs(ceViento(a, z) - T34[a][i]) < 0.1, `ce ${a} a ${z} m: ${ceViento(a, z).toFixed(3)} y tabla ${T34[a][i]}`));
  cerca(_interp(TD6.b, 10)[0], -1.45, 1e-9, 'interpolación de pendiente'); ok(String(_interp(TD3, 0.1)) === '0.7,-0.3', 'fuera de tabla, valor extremo');
  const P = x => ({ ...VIENTO_INICIAL(), ...x }), fila = (r, n, d) => r.filas.find(f => f.q.p.nombre === n && f.dir === d), val = (a, b, t, e = 0.006) => ok(Math.abs(a - b) < e, `${t}: ${a.toFixed(4)} y esperado ${b.toFixed(4)}`);
  { // nave de 15 × 20 m, h = 6,5 m y faldones de 11,31°
    const m = ejemploNave(), r = calcularViento(m, P({ zona: 'C', asp: 'III' })), k = (11.3099 - 5) / 10, li = (a, b) => a + (b - a) * k; ok(r.D.pl.map(q => q.auto).join() === 'dos_aguas,dos_aguas,fachada,fachada,fachada,fachada', 'nave: tipos detectados');
    const hd = (6.5 / 15 - 0.25) / 0.75; val(fila(r, 'Fachada X=0', 'X+').min, 0.7 + 0.1 * hd, 'nave barlovento'); val(fila(r, 'Fachada X=15', 'X+').min, -0.3 - 0.2 * hd, 'nave sotavento'); val(fila(r, 'Fachada X=15', 'X-').min, 0.7 + 0.1 * hd, 'nave, sentido contrario');
    val(fila(r, 'Fachada X=0', 'Y+').min, (1.3 * -1.2 + 11.7 * -0.8 + 7 * -0.5) / 20, 'nave lateral: zonas A, B y C con e = 13 m');
    const F = 2 * 3.25 * 1.3, G = 1.3 * 20 - F, H = 150 - F - G, med = f => (F * f[0] + G * f[1] + H * f[2]) / 150; val(fila(r, 'Faldón izquierdo', 'X+').min, med([li(-1.7, -0.9), li(-1.2, -0.8), li(-0.6, -0.3)]), 'faldón a barlovento, succión'); val(fila(r, 'Faldón izquierdo', 'X+').max, med([li(0, 0.2), li(0, 0.2), li(0, 0.2)]), 'faldón a barlovento, presión');
    val(fila(r, 'Faldón derecho', 'X+').min, (1.3 * li(-0.6, -1) + 6.2 * li(-0.6, -0.4)) / 7.5, 'faldón a sotavento: zonas J e I');
    const Fy = 3.25 * 1.3, Gy = 4.25 * 1.3, Hy = 7.5 * 5.2, Iy = 7.5 * 13.5; val(fila(r, 'Faldón izquierdo', 'Y+').min, (Fy * li(-1.6, -1.3) + Gy * -1.3 + Hy * li(-0.7, -0.6) + Iy * li(-0.6, -0.5)) / 150, 'faldón con viento paralelo a la cumbrera (b = 15, e = 13)');
    const ce = z => { const f = 0.19 * Math.log(z / 0.05); return f * (f + 7 * 0.19); }; cerca(r.casos[0].cargas.find(c => c.plano === 3).q, 0.52 * ce(5) * (0.7 + 0.1 * hd), 2e-3, 'qe = qb · ce · cp'); ok(r.casos.filter(c => c.dir === 'X+').length === 3 && r.casos.filter(c => c.dir === 'Y+').length === 1, 'casos por dirección: ' + r.casos.map(c => c.nombre));
    const antes = m.hip.length, pl = P({ zona: 'C', asp: 'III' }); m.cambiar(() => aplicarViento(m, pl, true)); ok(m.hip.filter(h => h.tipo === 'viento').length === 8 && m.hip.length === antes - 3 + 8, 'sustituye los vientos puestos a mano'); ok(m.cargas.every(c => m.hip.some(h => h.id === c.hip)) && m.cargas.filter(c => c.nota).length > 30, 'cargas con su justificación');
    const t = m.texto(), n = new Modelo(); n.cargar(t); ok(n.texto() === t && n.viento.zona === 'C', 'viento: guardar y abrir'); const F0 = m.resultante(m.resolverHip(m.hip.find(h => h.nombre === 'Viento +X, succión').id)); ok(F0[0] > 0 && Math.abs(F0[1]) < 1e-6 && F0[2] > 0, 'viento +X en succión empuja hacia +X y levanta'); ok(combinaciones(m).every(c => c.t.filter(([h]) => m.hip.find(x => x.id === h).tipo === 'viento').length < 2), 'los vientos no se combinan entre sí');
  }
  { // edificio de pisos con cubierta a un agua de 14°
    const m = ejemploEdificio(), r = calcularViento(m, P({ pisos: 1, ceFijo: 1 })); ok(r.D.pl.map(q => q.auto).join() === 'no,un_agua,fachada,fachada,fachada,fachada', 'edificio: el forjado intermedio no recibe viento: ' + r.D.pl.map(q => q.auto));
    val(fila(r, 'Fachada X=0', 'X+').min, 0.8, 'tabla 3.5, h/d = 0,8'); val(fila(r, 'Fachada X=10', 'X+').min, -0.42, 'tabla 3.5, succión interpolada'); ok(!fila(r, 'Fachada Y=0', 'X+'), 'sin acción lateral en edificio de pisos'); cerca(fila(r, 'Fachada X=0', 'X+').ce, 2, 1e-12, 'ce constante');
    const k = (14.0362 - 5) / 10, li = (a, b) => a + (b - a) * k, A = 80, e = 10, F = 2 * 2.5, G = 10 - F, H = A - 10; val(fila(r, 'Cubierta', 'Y+').min, (F * li(-1.7, -0.9) + G * li(-1.2, -0.8) + H * li(-0.6, -0.3)) / A, 'un agua hacia el alero bajo'); val(fila(r, 'Cubierta', 'Y-').min, (F * li(-2.3, -2.5) + G * -1.3 + H * li(-0.8, -0.9)) / A, 'un agua hacia el alero alto'); void e;
    val(fila(r, 'Cubierta', 'X+').min, (0.8 * 2 * li(-2.1, -1.6) + 0.8 * 2 * li(-2.1, -2.4) + 0.8 * 4 * li(-1.8, -1.9) + 8 * 3.2 * li(-0.6, -0.8) + 8 * 6 * li(-0.5, -0.7)) / A, 'un agua con viento paralelo a los aleros (b = 8, e = 8)');
  }
  { // cubierta plana y marquesina
    const S = ac('IPE', 'IPE 200'), m = new Modelo(); m.cambiar(() => { m.entramado([0, 0, 0], [20], [10], [5], S, S, 'empotrado'); m.planos.push({ id: 1, nombre: 'C', cont: m.contornoDe(m.enPlano({ p: [0, 0, 5], n: [0, 0, 1] }).barras, new Set()).cont }); });
    const r = calcularViento(m, P()), f = fila(r, 'C', 'X+'), z = [2 * 2.5 * 1, 10 - 5, 10 * 4, 10 * 15]; ok(f.q.tipo === 'plana', 'cubierta plana'); val(f.min, (z[0] * -1.8 + z[1] * -1.2 + z[2] * -0.7 + z[3] * -0.2) / 200, 'cubierta plana, succión'); val(f.max, (z[0] * -1.8 + z[1] * -1.2 + z[2] * -0.7 + z[3] * 0.2) / 200, 'cubierta plana, zona I a presión');
    const q = calcularViento(m, P({ tipos: { 1: 'marquesina' }, phi: 0.5 })), g = fila(q, 'C', 'X+'); val(g.max, 0.8 * 0.8 * 0.5 + 0.8 * 0.2 * 1.8 + 0.2 * 1.1, 'marquesina, hacia abajo', 0.012); val(g.min, 0.64 * -1.05 + 0.16 * -1.55 + 0.2 * -1.8, 'marquesina, hacia arriba con obstrucción 0,5', 0.012);
  }
}
