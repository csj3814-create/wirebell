const L = require('./proto.js');
const cs = L.makeCourse('2026-12-08', 0);
for (const g of cs.gates.slice(0, 10)) {
  console.log(g.idx, 'G', g.G.toFixed(0), 'tH', g.tH.toFixed(3), 'tE', g.tE.toFixed(3), 'tLmax', (g.tLmax||0).toFixed(3), 'A', (g.A||0).toFixed(1), 'w', g.w, 'nS', g.nS, 'c', g.c.map(x=>x.toFixed(0)).join(','), 'h', g.h.map(x=>x.toFixed(0)).join(','));
}
// check a release arrival sanity
const g1 = cs.gates[0], g2 = cs.gates[1];
for (const tr of [g1.tH, (g1.tH+g1.tE)/2, g1.tE]) {
  console.log('tr', tr.toFixed(3), 'cam', L.camAt(cs, tr).toFixed(1), 'arr', L.releaseArrival(cs, g1, g2, tr).toFixed(3), 'g2.tH', g2.tH.toFixed(3));
}
