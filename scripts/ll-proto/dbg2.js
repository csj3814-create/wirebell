const L = require('./proto.js');
for (const ri of [0,1,2]) {
const cs = L.makeCourse('2026-12-08', ri);
let line = [];
for (let k = 1; k < cs.gates.length; k++) {
  const gk = cs.gates[k-1], gn = cs.gates[k];
  const runs = [];
  for (let j = 0; j < gk.nS; j++) runs.push(L.longestRun(cs, gk, j, gn, gk.tLmax, gk.tE, 16).w.toFixed(2));
  line.push(gn.idx + ':' + (gn.A?'m':'S') + gn.nS + '(' + runs.join('/') + ')');
}
console.log(cs.P.key, line.join(' '));
}
