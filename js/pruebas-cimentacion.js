/* Pruebas de la cimentación contra soluciones de manual (las ejecuta pruebas.html) */
'use strict';
function pruebasCimentacion({ ok, cerca }) {
  const HA = { mat: 'hormigon', grado: 'HA-25', tipo: 'rect', b: 300, h: 300 }, E = APOYOS.empotrado.gdl, P = 500, h3 = 3;
  /* Pilares de 3 m empotrados en (x, y), con carga permanente P (y momentos My) en cabeza */
  const modelo = (pos, zap = {}, My = 0, sec = HA) => {
    const m = new Modelo(); m.cambiar(() => { m.ana = { imp: 0, seg: 0 }; // fórmulas de manual, en primer orden
      pos.forEach(([x, y]) => { const a = m.crearNudo([x, y, 0], E).id, b = m.crearNudo([x, y, h3]).id; m.crearBarra(a, b, sec); m.cargas.push({ id: m._idCarga(), hip: 2, t: 'nudo', n: b, F: [0, 0, -P, 0, My, 0] }); });
      m.hip.forEach(h => { h.pp = 0; }); m.cim.zap = zap;
    }); return m;
  };
  const casos = m => [...hipotesisActivas(m).map(h => ({ clave: 'h' + h.id, nombre: h.nombre, tipo: 'Hipótesis', t: [[h.id, 1]] })), ...combinaciones(m).map((c, i) => ({ clave: 'c' + i, nombre: c.tipo, tipo: c.tipo, t: c.t }))];
  const cimentar = m => calcularCimentacion(m, calcularEstructura(m, casos(m)));
  const C = CIM_DEF();

  { // zapata centrada con carga centrada: la menor que cumple σmed ≤ σadm, con su peso propio
    const r = cimentar(modelo([[0, 0]])), z = r.zapatas[0], W = C.gh * z.a * z.b * z.h;
    cerca(z.pil.c1, 0.30, 1e-9, 'centrada: lado del pilar en X'); cerca(z.pil.c2, 0.30, 1e-9, 'centrada: lado del pilar en Y');
    cerca(z.T.med, (P + W) / (z.a * z.b), 1e-9, 'centrada: σmed = (N + W)/A'); cerca(z.T.max, z.T.med, 1e-9, 'centrada: reparto uniforme');
    ok(z.T.med <= C.sadm && z.a === z.b, 'centrada: cuadrada y cumple el terreno');
    const a2 = z.a - 0.05, h2 = Math.max(C.hmin, 0.4, Math.ceil((a2 - 0.3) / 4 * 20 - 1e-9) / 20); ok((P + C.gh * a2 * a2 * h2) / (a2 * a2) > C.sadm, 'centrada: es la menor (5 cm menos no cumple)');
    ok(z.cumple && z.E.armX.ok && z.E.armY.ok, 'centrada: cumple en ELU');
  }
  { // centrada con momento: σmáx = σmed·(1 + 6e/a)
    const My = 60, z = cimentar(modelo([[0, 0]], {}, My)).zapatas[0], N = P + C.gh * z.a * z.b * z.h, e = My / N;
    ok(e <= z.a / 6, 'momento: resultante dentro del núcleo central'); cerca(z.T.max, N / (z.a * z.b) * (1 + 6 * e / z.a), 1e-9, 'momento: σmáx = N/A·(1 + 6e/a)');
    ok(z.T.max <= 1.25 * C.sadm * 1.0001, 'momento: σmáx ≤ 1,25·σadm');
  }
  { // medianera en −X con centradora hacia N3 (x = 5): R = N·L/(L − e) y ΔN = N·e/(L − e)
    const L = 5, r = cimentar(modelo([[0, 0], [L, 0]], { 1: { tipo: 'medianera', sx: -1 } })), z = r.zapatas.find(q => q.id === 1), v = r.vigas[0], e = (z.a - 0.3) / 2, W = C.gh * z.a * z.b * z.h;
    cerca(z.c[0], e, 1e-12, 'medianera: centro desplazado hacia el interior'); cerca(z.c[1], 0, 1e-12, 'medianera: sin desplazamiento en Y');
    cerca(z.T.R, W + P * L / (L - e), 1e-9, 'medianera: R = W + N·L/(L − e)'); cerca(z.T.max, z.T.med, 1e-9, 'medianera: presión uniforme');
    ok(v && v.desde === 1 && v.hasta === 3, 'medianera: centradora automática hacia N3'); cerca(v.dN, 1.35 * P * e / (L - e), 1e-9, 'medianera: ΔN = 1,35·N·e/(L − e)');
    cerca(v.Md, v.dN * (L - e), 1e-9, 'medianera: momento en la centradora'); ok(z.b > z.a, 'medianera: lado paralelo mayor');
    ok(v.comp[2][1], 'medianera: el pilar interior no se levanta');
    const r2 = cimentar(modelo([[0, 0], [L, 0]], { 1: { tipo: 'medianera', sx: 1 } })); ok(!r2.zapatas.find(q => q.id === 1).cumple && r2.zapatas.find(q => q.id === 1).avisos.some(t => t.includes('No hay ningún apoyo')), 'medianera: sin apoyo hacia el interior, aviso');
  }
  { // esquina en −X −Y con centradoras a N3 (x = 5) y N5 (y = 4)
    const Lx = 5, Ly = 4, r = cimentar(modelo([[0, 0], [Lx, 0], [0, Ly]], { 1: { tipo: 'esquina', sx: -1, sy: -1 } })), z = r.zapatas.find(q => q.id === 1), ex = (z.a - 0.3) / 2, ey = (z.b - 0.3) / 2, W = C.gh * z.a * z.b * z.h;
    const vx = r.vigas.find(v => v.dir === 'x'), vy = r.vigas.find(v => v.dir === 'y');
    ok(vx && vx.hasta === 3 && vy && vy.hasta === 5, 'esquina: dos centradoras, a N3 y a N5');
    cerca(z.T.R - W, P / (1 - ex / Lx - ey / Ly), 1e-9, 'esquina: R − W = N/(1 − ex/Lx − ey/Ly)');
    const Rd = 1.35 * P / (1 - ex / Lx - ey / Ly); cerca(vx.dN, ex * Rd / Lx, 1e-9, 'esquina: ΔNx = ex·R/Lx'); cerca(vy.dN, ey * Rd / Ly, 1e-9, 'esquina: ΔNy = ey·R/Ly');
    cerca(z.T.max, z.T.med, 1e-9, 'esquina: presión uniforme'); ok(z.T.med <= C.sadm, 'esquina: cumple el terreno');
  }
  { // placas de anclaje: supuesta (perfil + 10 cm por lado) y definida, centrada o desplazada
    const IPE = { mat: 'acero', grado: 'S275', tipo: 'IPE', perfil: 'IPE 300', doble: null };
    const z0 = cimentar(modelo([[0, 0]], {}, 0, IPE)).zapatas[0];
    ok(z0.pil.c1 === 0.4 && z0.pil.c2 === 0.4 && z0.pil.e === 10, 'placa por defecto de IPE 300: 40 × 40 cm y 10 mm'); ok(z0.pil.placa && !z0.pil.definida && Math.abs(z0.pil.px) + Math.abs(z0.pil.py) < 1e-9, 'placa por defecto marcada y centrada');
    for (const [w, s] of [[0.08, 0.2], [0.1, 0.2], [0.11, 0.25], [0.15, 0.25], [0.2, 0.3], [0.24, 0.35], [0.3, 0.4], [0.36, 0.5]]) ok(ladoPlaca(w) === s, `placa por defecto para un perfil de ${w * 100} cm: ${ladoPlaca(w)}`);
    { // medianera y esquina: 2 cm de vuelo en las caras de medianera, y el borde de la zapata enrasado con la placa
      const r = cimentar(modelo([[0, 0], [5, 0], [0, 4]], { 1: { tipo: 'esquina', sx: -1, sy: -1 }, 3: { tipo: 'medianera', sx: 1, sy: 0 } }, 0, IPE)), q = r.zapatas.find(t => t.id === 1), p = q.pil, k = r.zapatas.find(t => t.id === 3), v = r.vigas.find(t => t.desde === 1 && t.dir === 'x');
      cerca(p.px - p.c1 / 2, p.x0 - 0.02, 1e-9, 'esquina: 2 cm de vuelo en −X'); cerca(p.py - p.c2 / 2, p.y0 - 0.02, 1e-9, 'esquina: 2 cm de vuelo en −Y'); cerca(q.c[0] - q.a / 2, p.px - p.c1 / 2, 1e-9, 'esquina: zapata enrasada con la placa');
      ok(p.px + p.c1 / 2 >= p.x1 + 0.05 && p.py + p.c2 / 2 >= p.y1 + 0.05, 'esquina: al menos 5 cm de vuelo hacia el interior');
      cerca(k.pil.px + k.pil.c1 / 2, k.pil.x1 + 0.02, 1e-9, 'medianera en +X: 2 cm de vuelo'); cerca(k.pil.py, 0, 1e-9, 'medianera en +X: centrada en Y');
      cerca(v.Llibre, 5 - (q.c[0] + q.a / 2) - (k.a / 2 - k.c[0]), 1e-9, 'centradora: tramo libre entre bordes de zapatas');
      const vy = r.vigas.find(t => t.desde === 1 && t.dir === 'y'), vm = r.vigas.find(t => t.desde === 3);
      cerca(v.des[1] - v.b / 2, q.c[1] - q.b / 2, 1e-9, 'esquina: centradora en X enrasada con la cara −Y'); cerca(vy.des[0] - vy.b / 2, q.c[0] - q.a / 2, 1e-9, 'esquina: centradora en Y enrasada con la cara −X'); ok(v.des[0] === 0 && vy.des[1] === 0, 'esquina: sin desplazamiento a lo largo');
      cerca(vm.des[1] - vm.b / 2, q.c[1] - q.b / 2, 1e-9, 'medianera hacia una esquina: enrasada con su cara exterior');
    }
    ok(validarCim({ zap: { 1: { tipo: 'centrada', px: 0, py: 0.1 } } }).zap[1].px === null && validarCim({ v: 2, zap: { 1: { tipo: 'centrada', px: 0 } } }).zap[1].px === 0, 'desplazamiento 0 de archivos anteriores: automático');
    const px = 0.1, z = cimentar(modelo([[0, 0]], { 1: { tipo: 'centrada', pa: 0.4, pb: 0.5, px } }, 0, IPE)).zapatas[0], W = C.gh * z.a * z.b * z.h, e = px * P / (P + W);
    ok(z.pil.c1 === 0.4 && z.pil.c2 === 0.5 && z.pil.definida, 'placa definida: dimensiones'); cerca(z.c[0], px, 1e-12, 'placa desplazada: la zapata se centra bajo la placa');
    cerca(z.T.max, (P + W) / (z.a * z.b) * (1 + 6 * e / z.a), 1e-9, 'placa desplazada: excentricidad N·px en la zapata centrada');
    const L = 5, r = cimentar(modelo([[0, 0], [L, 0]], { 1: { tipo: 'medianera', sx: -1, pa: 0.4, pb: 0.5, px: 0.05 } }, 0, IPE)), zm = r.zapatas.find(q => q.id === 1), dx = 0.05 + (zm.a - 0.4) / 2, Wm = C.gh * zm.a * zm.b * zm.h;
    cerca(zm.c[0], dx, 1e-12, 'medianera con placa desplazada: borde de la placa en la medianería'); cerca(zm.T.R, Wm + P * L / (L - dx), 1e-9, 'medianera con placa desplazada: R = W + N·L/(L − e)');
    cerca(r.vigas[0].dN, 1.35 * P * dx / (L - dx), 1e-9, 'medianera con placa desplazada: ΔN');
  }
  { // vuelos asimétricos: zapata fijada de 2,40 × 2,00 con 0,20 m de desplazamiento en X
    const f = { tipo: 'centrada', a: 2.4, b: 2, ox: 0.2 }, z = cimentar(modelo([[0, 0]], { 1: f })).zapatas[0], W = 25 * 2.4 * 2 * z.h, e = 0.2 * P / (P + W);
    ok([0.85, 1.25, 0.85, 0.85].every((v, i) => Math.abs(z.vuelos[i] - v) < 1e-9) && z.fija, 'asimétrica: vuelos ' + z.vuelos.map(v => v.toFixed(3))); cerca(z.T.max, (P + W) / 4.8 * (1 + 6 * e / 2.4), 1e-9, 'asimétrica: σmáx con e = N·0,20/(N + W)');
    const q = 1.35 * P / 4.8, L = 1.25 + 0.045, pe = q * (1 - 0.5), pi = pe + q * L * 0.5 / 1.2; cerca(z.E.MX, 2 * L * L * (pi / 6 + pe / 3), 1e-9, 'asimétrica: flexión en el vuelo mayor, que es el menos cargado');
    const y = cimentar(modelo([[0, 0]], { 1: { ...f, h: 0.3 } })).zapatas[0]; ok(y.h === 0.3 && !y.cumple, 'canto fijado: se respeta aunque no cumpla');
  }
  { // punzonamiento: perímetros interior, de borde y de esquina
    const q = Math.PI, v = [1, 1, 1, 1], cp = (o, u, A, t) => { cerca(o.u, u, 1e-12, t + ': perímetro'); cerca(o.A, A, 1e-12, t + ': área'); };
    cp(perimetroPunz(0.3, 0.4, v, 0.5), 1.4 + q, 0.12 + 0.7 + q / 4, 'punzonamiento interior'); cp(perimetroPunz(0.3, 0.4, [0.1, 1, 1, 1], 0.5), 0.8 + 0.4 + q / 2, 0.4 * 1.4 + 0.2 + q / 8, 'punzonamiento de borde');
    cp(perimetroPunz(0.3, 0.4, [0.1, 1, 1, 0.2], 0.5), 0.4 + 0.6 + q / 4, 0.24 + 0.5 + q / 16, 'punzonamiento de esquina'); ok(perimetroPunz(0.3, 0.4, [0.1, 0.2, 1, 1], 0.5) === null, 'sin punzonamiento entre dos bordes opuestos');
    // carga centrada: v = (N − p·A)/(u·d) frente a vRd,c·2d/r, por barrido independiente
    const z = cimentar(modelo([[0, 0]], { 1: { tipo: 'centrada', a: 2, b: 2, h: 0.5 } })).zapatas[0], E2 = z.E, d = (E2.dX + E2.dY) / 2, rh = Math.sqrt(E2.armX.As / (2e4 * E2.dX) * E2.armY.As / (2e4 * E2.dY)), kd = 1 + Math.sqrt(0.2 / d), vr = Math.max(0.12 * kd * (100 * rh * 25) ** (1 / 3), 0.035 * kd ** 1.5 * 5); let m = 0;
    for (let i = 1; i <= 20; i++) { const r = d * i / 10; if (r > 0.85) break; m = Math.max(m, (675 - 675 / 4 * (0.09 + 1.2 * r + q * r * r)) / ((1.2 + 2 * q * r) * d) / 1000 / (vr * 2 * d / r)); }
    ok(E2.comp.some(c => c[0].includes(`aprovechamiento ${_fx(m * 100, 0)} % (6.4.4(2))`)), `punzonamiento centrado: ${_fx(m * 100, 0)} %`);
  }
  { // anclajes
    cerca(lbCE(16, 500 / 1.15, 25), 646, 1e-3, 'lb de Ø16 en HA-25 y B500S: 646 mm'); const C1 = { fck: 25, fyk: 500, rec: 0.05 }, par = { phi: 12, s: 20, As: 11.31 };
    const an = anclajeParrilla(150, 2, [0.85, 0.85], 0.045, par, 0.444, 0.5, C1); let falta = -1e9; for (let i = 0; i <= 10; i++) { const x = 0.25 + 0.06 * i, F = 300 * x * (0.895 - x / 2) / (0.9 * 0.444); falta = Math.max(falta, Math.max(lbCE(12, F / 1.131, 25), 0.3 * lbCE(12, 500 / 1.15, 25)) - (x - 0.05) * 1000); }
    cerca(an.pide - an.hay, falta, 1e-9, 'anclaje de la parrilla: Fs = R·ze/zi'); ok((an.patilla === 0) === (falta <= 0), 'patilla solo si la barra recta no basta'); ok(Math.abs(anclajeParrilla(150, 2, [0.1, 0.1], 0.045, par, 0.444, 0.5, C1).patilla - 0.15) < 1e-9, 'vuelo corto: patilla de 10Ø como mínimo');
    const con = k => cimentar(modelo([[0, 0]], { 1: { tipo: 'centrada', a: 2, b: 2, h: k } })).zapatas[0].comp.find(c => c[0].startsWith('Esperas')); ok(con(0.5)[1] && con(0.5)[0].includes('patilla'), 'esperas Ø16 con canto de 50 cm: patilla'); ok(con(0.8)[0].includes('rectas, hay'), 'esperas Ø16 con canto de 80 cm: rectas');
    const HAe = { ...HA, b: 200, h: 200 }, z = cimentar(modelo([[0, 0]], {}, 0, HAe)).zapatas[0]; ok(z.h >= 0.7 && z.comp.find(c => c[0].startsWith('Esperas'))[0].includes('rectas, hay') && z.cumple, 'pilar que necesita las esperas a compresión: canto para anclarlas rectas'); // 675 kN / 400 cm² = 16,9 > 16,7 MPa
  }
  { // datos de cálculo: criterio estricto, Ø y recubrimiento
    const m = modelo([[0, 0]], {}, 60); m.cim.terr = 2; let z = cimentar(m).zapatas[0]; ok(z.T.max <= 200.02 && z.T.k <= 1 && z.cumple, 'criterio estricto: σmáx ≤ σadm sin despegue'); ok(z.a > cimentar(modelo([[0, 0]], {}, 60)).zapatas[0].a, 'criterio estricto: zapata mayor');
    m.cim.phiZ = 20; m.cim.rec = 0.07; z = cimentar(m).zapatas[0]; ok(z.E.armX.phi === 20 && z.E.armY.phi === 20, 'Ø de parrilla fijado'); cerca(z.E.dX, z.h - 0.08, 1e-9, 'canto útil inferior'); cerca(z.E.dY, z.h - 0.10, 1e-9, 'canto útil superior');
    const g = validarCim({ v: 2, terr: 2, phiZ: 16, rec: 0.04, zap: { 1: { tipo: 'centrada', a: 2, b: 2, ox: 0.1 }, 2: { tipo: 'medianera', sx: 1, ox: 0.1, oy: 0.2 } } }); ok(g.terr === 2 && g.phiZ === 16 && g.rec === 0.04 && g.zap[1].ox === 0.1 && g.zap[2].ox === null && g.zap[2].oy === 0.2 && validarCim({}).phiZ === 0, 'datos nuevos guardados en el archivo');
  }
  { // riostras: retícula de 3 × 2 con luces de 5 y 12 m
    const pos = [[0, 0], [5, 0], [10, 0], [0, 12], [5, 12], [10, 12]], par = r => r.riostras.map(v => v.desde + '-' + v.hasta).sort().join(' '); let m = modelo(pos), r = cimentar(m);
    ok(par(r) === '1-3 3-5 7-9 9-11', 'riostras: entre vecinas y sin pasar de la luz máxima: ' + par(r)); const v = r.riostras.find(q => q.desde === 1), d = 0.4 - 0.05 - 0.008 - 0.006;
    cerca(v.Llibre, 5 - r.zapatas[0].a / 2 - r.zapatas[1].a / 2, 1e-9, 'riostra: tramo libre'); cerca(v.AsMin, 0.26 * 0.3 * 25 ** (2 / 3) / 500 * 0.4 * d * 1e4, 1e-9, 'riostra: As,min = 0,26·fctm/fyk·b·d'); ok(v.sup === '2 Ø12' && v.cercos === 'cØ8 c/20 cm' && v.cumple, 'riostra 40 × 40: 2 Ø12 y cØ8 c/20');
    m.cim.Lr = 12; ok(par(cimentar(m)) === '1-3 1-7 11-5 3-5 3-9 7-9 9-11'.replace('11-5', '5-11').split(' ').sort().join(' '), 'riostras: con más luz máxima, en las dos direcciones');
    m.cim.Lr = 10; m.cim.rios = { '1-3': 0, '1-7': 1 }; ok(par(cimentar(m)) === '1-7 3-5 7-9 9-11', 'riostras puestas y quitadas a mano'); m.cim.rio = 0; ok(par(cimentar(m)) === '1-7', 'riostras automáticas desactivadas');
    m = modelo(pos, { 1: { tipo: 'esquina', sx: -1, sy: -1 }, 3: { tipo: 'medianera', sx: 0, sy: -1 }, 5: { tipo: 'medianera', sx: 0, sy: -1 } }); r = cimentar(m); const w = r.riostras.find(q => q.desde === 3 && q.hasta === 5), z = r.zapatas.find(q => q.id === 3);
    ok(!r.riostras.some(q => claveRiostra(q.desde, q.hasta) === '1-3') && r.vigas.some(q => q.desde === 1 && q.hasta === 3), 'riostras: no se duplica una centradora'); cerca(w.des[1] - w.b / 2, z.c[1] - z.b / 2, 1e-9, 'riostra entre medianeras: enrasada con la cara exterior');
    const e = validarCim({ v: 2, rio: 0, bR: 0.3, rios: { '1-3': 0, x: 1 } }); ok(e.rio === 0 && e.bR === 0.3 && e.rios['1-3'] === 0 && !('x' in e.rios) && validarCim({}).rio === 1, 'riostras guardadas en el archivo');
  }
  { // mucho momento y poco axil: la zapata crece hasta que la resultante entra en ella
    const m = modelo([[0, 0]], {}, 700), z = cimentar(m).zapatas[0]; ok(z.cumple && z.a > 2.5, 'momento grande: zapata que cumple, de ' + z.a + ' m');
  }
  { // datos guardados: normalización y viaje de ida y vuelta
    const d = validarCim({ sadm: 150, zap: { 4: { tipo: 'esquina', sx: 0, sy: -3 }, 7: { tipo: 'medianera', sx: 1, sy: 1 }, x: {} } });
    ok(d.sadm === 150 && d.zap[4].sx === 1 && d.zap[4].sy === -1 && d.zap[7].sy === 0 && !d.zap.x, 'datos de cimentación normalizados');
    const m = modelo([[0, 0]], { 1: { tipo: 'medianera', sx: 0, sy: 1 } }), m2 = new Modelo(); m2.cargar(m.texto()); ok(m2.cim.zap[1].tipo === 'medianera' && m2.cim.zap[1].sy === 1, 'cimentación guardada en el archivo');
  }
}
