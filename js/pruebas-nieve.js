/* Pruebas de nieve (las ejecuta pruebas.html) */
'use strict';
function pruebasNieve({ ok, cerca, ac }) {
  const P = x => ({ ...NIEVE_INICIAL(), ...x }), S = ac('IPE', 'IPE 200'), lanza = (f, t) => { let m = ''; try { f(); } catch (e) { m = e.message; } ok(m.includes(t), `error esperado «${t}»: ${m}`); };
  for (const [z, a, v] of [[1, 0, 0.3], [2, 600, 0.9], [3, 1000, 0.7], [4, 800, 0.8], [5, 200, 0.3], [6, 1800, 9.3], [7, 1500, 0.2], [2, 2200, 8], [1, 1100, 2], [4, 650, 0.55], [2, 2000, 6.3]]) cerca(skNieve(z, a), v, 1e-9, `sk zona ${z} a ${a} m`);
  lanza(() => skNieve(4, 1700), 'ordenanza'); lanza(() => skNieve(7, 1900), 'ordenanza'); [[0, 1], [30, 1], [45, 0.5], [60, 0], [70, 0]].forEach(([i, u]) => cerca(muNieve(i, false), u, 1e-9, `µ a ${i}°`)); ok(muNieve(50, true) === 1, 'µ con impedimento');
  { // nave a dos aguas, 15 × 20 m
    const m = ejemploNave(), p = P({ zona: '2', alt: 600 }), r = calcularNieve(m, p); ok(r.D.pl.map(q => q.tipoN).join() === 'libre,libre,no,no,no,no' && !r.D.limas.length, 'nave: solo los faldones'); ok(r.casos.length === 3 && !r.avisos.length, 'nave: simétrica y dos asimétricas');
    const antes = m.hip.length; m.cambiar(() => aplicarNieve(m, p, true)); const H = m.hip.filter(h => h.tipo === 'nieve'); ok(H.length === 3 && m.hip.length === antes + 2, 'sustituye la anterior'); [300, 225, 225].forEach((a, i) => cerca(m.resultante(m.resolverHip(H[i].id))[2], -0.9 * a, 1e-6, 'resultante de nieve ' + i));
    ok(combinaciones(m).every(c => c.t.filter(([h]) => H.some(x => x.id === h)).length < 2), 'las nieves no se combinan entre sí'); const t = m.texto(), n = new Modelo(); n.cargar(t); ok(n.texto() === t && n.nieve.zona === '2', 'nieve: guardar y abrir');
    cerca(calcularNieve(m, P({ sk: 1, alt: 1200, expo: 'expuesta' })).casos[0].cargas[0].q, 1.2, 1e-9, 'valor propio y emplazamiento expuesto'); ok(calcularNieve(m, P({ sk: 1, alt: 1200 })).tipo === 'nieveA' && calcularNieve(m, P({ sk: 1, alt: 1000 })).tipo === 'nieve', 'coeficientes ψ según la altitud'); lanza(() => calcularNieve(m, P({ sk: 0 })), 'mayor que cero');
  }
  { const m = ejemploEdificio(), r = calcularNieve(m, P({ zona: '5', alt: 100 })); ok(r.D.pl.map(q => q.tipoN).join() === 'no,libre,no,no,no,no' && r.casos.length === 1, 'edificio: solo la cubierta'); cerca(r.casos[0].cargas[0].q, 0.25, 1e-9, 'sk interpolado'); }
  { // limahoya y faldones de 45°
    const tejado = (z0, z1) => { const m = new Modelo(); m.cambiar(() => { const b = (a, c) => m.tender(m.conectar(a).id, m.conectar(c).id, S, {}); for (const y of [0, 6]) { b([0, y, z0], [4, y, z1]); b([4, y, z1], [8, y, z0]); } for (const [x, z] of [[0, z0], [4, z1], [8, z0]]) { b([x, 0, z], [x, 6, z]); b([x, 0, 0], [x, 0, z]); b([x, 6, 0], [x, 6, z]); } [[0, 4], [4, 8]].forEach(([p, q], i) => m.planos.push({ id: i + 1, nombre: 'F' + (i + 1), cont: m.contornoDe(new Set(), new Set([[p, 0], [q, 0], [q, 6], [p, 6]].map(([x, y]) => m.nudoEn([x, y, x === 4 ? z1 : z0]).id))).cont })); }); return m; };
    const a = calcularNieve(tejado(7, 4), P({ alt: 0 })); ok(a.D.limas.length === 1 && a.avisos.length === 1 && a.D.pl.every(q => q.tipoN === 'retenida' && q.mu === 1), 'limahoya: µ = 1 y aviso'); const c = calcularNieve(tejado(4, 8), P({ alt: 0 })); ok(!c.D.limas.length && c.D.pl.every(q => Math.abs(q.mu - 0.5) < 1e-9) && c.avisos.length === 1, 'faldones de 45°: µ = 0,5 y aviso de descarga');
  }
}
