/* Generador de naves: pórticos paralelos (plano XZ) repetidos en Y, con vigas inclinadas o cerchas, correas, atados, cruces y planos de carga */
'use strict';
const CUB_VIGA = { v2: 'Vigas a dos aguas en cada vano', v2t: 'Vigas a dos aguas en todo el ancho', v1t: 'Vigas a un agua en todo el ancho', v1: 'Diente de sierra: un agua en cada vano', v0: 'Vigas horizontales' };
const CUBIERTAS_NAVE = { ...CUB_VIGA, ...Object.fromEntries(Object.entries(CERCHAS).map(([k, c]) => ['c:' + k, 'Cercha ' + c.nombre])) };
const PARTES_NAVE = { pil: 'Pilares', din: 'Vigas de cubierta', sup: 'Cordón superior', inf: 'Cordón inferior', mon: 'Montantes', dia: 'Diagonales', ata: 'Vigas de atado', cor: 'Correas', tir: 'Tirantes de las cruces' };
const SECS_NAVE = () => { const p = (tipo, perfil, doble = null) => ({ mat: 'acero', grado: 'S275', tipo, perfil, doble }), d = { disp: 'espalda', sep: 10 }; return { pil: p('HEB', 'HEB 200'), din: p('IPE', 'IPE 300'), sup: p('L', 'L 80×8', d), inf: p('L', 'L 70×7', d), mon: p('L', 'L 50×5', d), dia: p('L', 'L 50×5', d), ata: p('IPE', 'IPE 140'), cor: p('IPE', 'IPE 120'), tir: { mat: 'acero', grado: 'S275', tipo: 'RED', d: 16 } }; };
/* Partes que usa cada cubierta */
function partesNave(P) {
  const u = new Set((P.vanos || [P]).flatMap(v => { const c = v.cub.startsWith('c:') && CERCHAS[v.cub.slice(2)]; return c ? c.gen(c.min || 0, 1, 1).barras.map(b => b[2]) : ['din']; }));
  return Object.keys(PARTES_NAVE).filter(k => k === 'pil' || u.has(k) || (P.porticos > 1 && (k === 'ata' || (k === 'cor' && P.correas) || (k === 'tir' && P.cruces))));
}

/* Con «vanos» [{luz, hi, hd, cub, h, h0, paso}] cada vano tiene sus alturas a izquierda y derecha y su cubierta: el pilar común sube hasta la más alta.
   P: {luces: [m], alturas: [una por fila de pilares], cub, h, h0, paso, porticos, sep, intereje, correas, cruces, planos, apoyo, origen: [x, y, z]} */
function construirNave(m, P, S) {
  const luces = P.vanos ? P.vanos.map(v => v.luz) : P.luces, n = luces.length, todo = !P.vanos && (P.cub === 'v2t' || P.cub === 'v1t'), X = luces.reduce((r, l) => [...r, r[r.length - 1] + l], [0]), W = X[n], Y = Array.from({ length: P.porticos }, (_, i) => i * P.sep), [ox, oy, oz] = P.origen, avisos = [];
  const en = (p, y) => [ox + p[0], oy + y, oz + p[1]], igual = (a, b) => Math.abs(a[0] - b[0]) < TOL && Math.abs(a[1] - b[1]) < TOL, usadas = partesNave(P);
  for (const k of usadas) if (esTirante(S[k]) !== (k === 'tir')) throw new Error(k === 'tir' ? 'Las cruces necesitan una sección de tirante: redondo o chapa.' : `${PARTES_NAVE[k]}: no puede ser un tirante. Ponle un perfil.`);
  // cabezas de pilar y línea superior de cada vano, en coordenadas [x, z] del pórtico
  const H0 = todo ? P.alturas[0] : 0, Hn = P.cub === 'v1t' ? H0 + P.h : todo ? P.alturas[n] : 0, alto = (Hn + H0) / 2 + P.h, techo = x => P.cub === 'v1t' ? H0 + P.h * x / W : x <= W / 2 ? H0 + (alto - H0) * 2 * x / W : alto + (Hn - alto) * (2 * x / W - 1);
  const vs = P.vanos || luces.map((luz, i) => ({ luz, hi: todo ? techo(X[i]) : P.alturas[i], hd: todo ? techo(X[i + 1]) : P.alturas[i + 1] + (P.cub === 'v1' ? P.h : 0), cub: P.cub === 'v1' ? 'v0' : P.cub, h: P.h, h0: P.h0, paso: P.paso }));
  vs.forEach((v, i) => { if (!(v.hi > 0 && v.hd > 0)) throw new Error(`Vano ${i + 1}: las alturas deben ser mayores que cero.`); if (v.cub !== 'v0' && !(v.h > 0)) throw new Error('Escribe una altura de cubierta mayor que cero.'); });
  const cabI = vs.map((v, i) => [X[i], v.hi]), cabD = vs.map((v, i) => [X[i + 1], v.hd]), cab = X.map((x, i) => [x, Math.max(i ? vs[i - 1].hd : 0, i < n ? vs[i].hi : 0)]), esArco = i => vs[i] && vs[i].cub === 'c:arco';
  const armadas = vs.map((v, i) => v.cub.startsWith('c:') ? situarCercha(v.cub.slice(2), en(cabI[i], 0), en(cabD[i], 0), { h: v.h, h0: v.h0, paso: v.paso, lado: 0 }) : null);
  const lineas = todo ? [P.cub === 'v2t' ? [cabI[0], [W / 2, alto], cabD[n - 1]] : [cabI[0], cabD[n - 1]]] : vs.map((v, i) => {
    const r = armadas[i]; if (r) { const s = [...new Set(r.barras.filter(b => b[2] === 'sup').flatMap(b => [b[0], b[1]]))].map(i => [r.puntos[i][0] - ox, r.puntos[i][2] - oz]); return s.sort((a, b) => a[0] - b[0]); }
    return v.cub === 'v2' ? [cabI[i], [(X[i] + X[i + 1]) / 2, (v.hi + v.hd) / 2 + v.h], cabD[i]] : [cabI[i], cabD[i]];
  });
  // tramos rectos de la cubierta
  const recta = l => l.filter((p, i) => !i || i === l.length - 1 || Math.abs((p[0] - l[i - 1][0]) * (l[i + 1][1] - p[1]) - (p[1] - l[i - 1][1]) * (l[i + 1][0] - p[0])) > 1e-6), esquinas = lineas.map(recta), faldones = [];
  esquinas.forEach((l, k) => { for (let i = 1; i < l.length; i++) { const u = faldones[faldones.length - 1], a = l[i - 1], b = l[i], arco = !todo && esArco(k); if (u && !arco && !u.arco && igual(u[1], a) && Math.abs((u[1][0] - u[0][0]) * (b[1] - a[1]) - (u[1][1] - u[0][1]) * (b[0] - a[0])) < 1e-6) u[1] = b; else faldones.push(Object.assign([a, b], { arco })); } });

  // escalones: filas de pilares donde las dos cubiertas llegan a distinta altura
  const escalones = []; if (!todo) for (let i = 1; i < n; i++) {
    const l = lineas[i - 1], r = lineas[i], u = l[l.length - 1], zi = Math.abs(u[0] - X[i]) < TOL ? u[1] : vs[i - 1].hd, zd = Math.abs(r[0][0] - X[i]) < TOL ? r[0][1] : vs[i].hi;
    if (Math.abs(zi - zd) > 0.05) escalones.push({ x: X[i], bajo: Math.min(zi, zd), alto: Math.max(zi, zd), lado: zi < zd ? -1 : 1 });
  }
  if (escalones.length) avisos.push('Hay escalones entre vanos: la nieve que se acumula en la cubierta baja por el cambio de nivel no la añade el asistente de nieve.');

  // pórticos
  for (const y of Y) {
    X.forEach((x, i) => { const b = m.crearNudo(en([x, 0], y), APOYOS[P.apoyo].gdl); m.tender(b.id, m.conectar(en(cab[i], y)).id, S.pil, { pz: m.sp++ }); }); // antes que la cubierta: los montantes extremos no los sustituyen
    esquinas.forEach((l, k) => { const r = !todo && armadas[k]; if (r) crearCercha(m, { ...r, puntos: r.puntos.map(p => [p[0], p[1] + y, p[2]]) }, S, true); else for (let i = 1; i < l.length; i++) m.tender(m.conectar(en(l[i - 1], y)).id, m.conectar(en(l[i], y)).id, S.din, { pz: m.sp++ }); });
  }
  if (P.porticos > 1) {
    // líneas longitudinales: atados en cabezas de pilar, aleros y cumbreras; correas en el resto
    const ata = []; for (const p of [...cab, ...cabI, ...cabD, ...esquinas.filter((_, k) => todo || !esArco(k)).flat()]) if (!ata.some(q => igual(p, q))) ata.push(p);
    const cor = [];
    if (P.correas) {
      const cerca = (p, d) => [...ata, ...cor.map(c => c.p)].some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < d);
      lineas.forEach((l, k) => (todo || !armadas[k] ? [] : l).forEach((p, i) => { if (!cerca(p, 0.05)) { const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)]; cor.push({ p, d: [b[0] - a[0], b[1] - a[1]], k }); } }));
      for (const [a, b] of faldones) { if (!todo && armadas[X.findIndex((x, i) => i < n && (a[0] + b[0]) / 2 < X[i + 1])]) continue; const L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(L / P.intereje)); for (let i = 1; i < k; i++) { const p = [a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k]; if (!cerca(p, 0.3 * P.intereje)) cor.push({ p, d: [b[0] - a[0], b[1] - a[1]] }); } }
    }
    const tira = (p, s, giro) => { const pz = m.sp++, ids = Y.map(y => m.conectar(en(p, y)).id); for (let i = 1; i < ids.length; i++) m.tender(ids[i - 1], ids[i], s, { pz, giro, ri: i === 1 ? 1 : 0, rj: i === ids.length - 1 ? 1 : 0 }); };
    ata.forEach(p => tira(p, S.ata, 0)); cor.forEach(({ p, d }) => { const l = Math.hypot(...d); tira(p, S.cor, giroPara([0, 0, 0], [0, 1, 0], [-d[1] / l, 0, d[0] / l])); });
    if (P.cruces) {
      const vanos = P.porticos > 2 ? [[Y[0], Y[1]], [Y[P.porticos - 2], Y[P.porticos - 1]]] : [[Y[0], Y[1]]], pone = (a, b, [y0, y1]) => m.crearCruz([en(a, y0), en(a, y1), en(b, y1), en(b, y0)].map(q => m.nudoEn(q).id), S.tir);
      const linea = [...ata, ...cor.map(c => c.p)];
      for (const v of vanos) {
        pone([0, 0], cab[0], v); pone([W, 0], cab[n], v); for (const e of escalones) pone([e.x, e.bajo], [e.x, e.alto], v);
        // cubierta: recuadros de proporción parecida a la separación entre pórticos, apoyados en las líneas longitudinales
        const tramos = [...lineas.flatMap((l, i) => { if (todo || !esArco(i)) return []; const k = (l.length - 1) / 2; return [l.slice(0, k + 1), l.slice(k)]; }), ...faldones.filter(f => !f.arco).map(([a, b]) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); return linea.map(p => ({ p, t: ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L })).filter(({ p, t }) => t > -TOL && t < L + TOL && Math.hypot(p[0] - a[0] - (b[0] - a[0]) * t / L, p[1] - a[1] - (b[1] - a[1]) * t / L) < TOL).sort((x, y) => x.t - y.t).map(x => x.p); })];
        for (const l of tramos) { if (l.length < 2) continue; const L = Math.hypot(l[l.length - 1][0] - l[0][0], l[l.length - 1][1] - l[0][1]), k = Math.min(l.length - 1, Math.max(1, Math.round(L / P.sep))), c = []; for (let i = 0; i <= k; i++) { const o = L * i / k, j = l.reduce((g, p, q) => Math.abs(Math.hypot(p[0] - l[0][0], p[1] - l[0][1]) - o) < Math.abs(Math.hypot(l[g][0] - l[0][0], l[g][1] - l[0][1]) - o) ? q : g, 0); if (!c.includes(j)) c.push(j); } for (let i = 1; i < c.length; i++) pone(l[c[i - 1]], l[c[i]], v); }
      }
    }
    if (P.planos) {
      const D = Y[P.porticos - 1], id0 = m.planos.reduce((s, p) => Math.max(s, p.id), 0); let k = 0;
      const plano = (nombre, pts, fuera) => {
        const q = pts.filter((p, i) => { const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length]; return V.len(V.sub(p, a)) > TOL && V.len(V.cross(V.sub(p, a), V.sub(b, p))) > 1e-6; }), p = { id: id0 + ++k, nombre, cont: q.map(c => m.nudoEn(c).id) };
        if (V.dot(m.geometriaPlano(p).n, fuera) < 0) p.cont.reverse(); m.planos.push(p);
      };
      const planas = faldones.filter(f => !f.arco); if (planas.length < faldones.length) avisos.push('Con cubierta curva no se crean los planos de carga de esa cubierta: cada tramo tiene una inclinación. Los de fachada, sí.');
      planas.forEach(([a, b], i) => plano(Math.abs(b[1] - a[1]) < 1e-6 ? `Cubierta${planas.length > 1 ? ' ' + (i + 1) : ''}` : `Faldón${planas.length > 1 ? ' ' + (i + 1) : ''}`, [en(a, 0), en(b, 0), en(b, D), en(a, D)], [0, 0, 1]));
      const li = lineas[0][0], ld = lineas[lineas.length - 1], lf = ld[ld.length - 1], ti = Math.abs(li[0]) < TOL ? li : cab[0], td = Math.abs(lf[0] - W) < TOL ? lf : cab[n];
      plano('Fachada izquierda', [en([0, 0], 0), en([0, 0], D), en(ti, D), en(ti, 0)], [-1, 0, 0]); plano('Fachada derecha', [en([W, 0], 0), en([W, 0], D), en(td, D), en(td, 0)], [1, 0, 0]);
      escalones.forEach((e, i) => plano(`Escalón${escalones.length > 1 ? ' ' + (i + 1) : ''}`, [en([e.x, e.bajo], 0), en([e.x, e.bajo], D), en([e.x, e.alto], D), en([e.x, e.alto], 0)], [e.lado, 0, 0]));
      const perfil = [[0, 0], cabI[0]]; lineas.forEach((l, i) => { perfil.push(...l); if (lineas[i + 1]) { if (Math.abs(l[l.length - 1][0] - X[i + 1]) > TOL) perfil.push(cabD[i]); if (Math.abs(lineas[i + 1][0][0] - X[i + 1]) > TOL) perfil.push(cabI[i + 1]); } }); perfil.push(cabD[n - 1], [W, 0]);
      const borde = perfil.filter((p, i) => !i || !igual(p, perfil[i - 1])); plano('Hastial delantero', borde.map(p => en(p, 0)), [0, -1, 0]); plano('Hastial trasero', borde.map(p => en(p, D)), [0, 1, 0]);
      if (vs.some(v => v.cub === 'c:warren' || v.cub === 'c:warrenM')) avisos.push('En la cercha Warren el cordón superior no llega a los pilares: los planos de cubierta terminan en sus nudos extremos, y falta la franja hasta los pilares.');
    }
    if (n > 1 && faldones.some(([a, b], i) => i && igual(faldones[i - 1][1], a) && b[1] > a[1] + 1e-6 && faldones[i - 1][1][1] < faldones[i - 1][0][1] - 1e-6)) avisos.push('Hay limahoyas entre vanos: ten en cuenta la acumulación de nieve y la evacuación de agua.');
  }
  return { avisos, faldones, W, alto: Math.max(...lineas.flat().map(p => p[1])) };
}
