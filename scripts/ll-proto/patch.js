const fs = require('fs');
let t = fs.readFileSync('score.js', 'utf8');
const rep = (a, b) => { if (!t.includes(a)) throw new Error('missing: ' + a.slice(0, 60)); t = t.split(a).join(b); };
rep("const LAST_X = 140, HOT_D = 0.25;", "const LAST_X = +(process.env.LASTX || 120), HOT_D = +(process.env.HOTD || 0.15); const ROWCH = process.env.ROWCH === '1';");
rep("for (const s of gi.stars) if (Math.abs(s.y - y) < STAR_R) { ev.star++; add(SC.STAR, CH.STAR); }",
    "{ let got = 0; for (const s of gi.stars) if (Math.abs(s.y - y) < STAR_R) { ev.star++; got++; add(SC.STAR, ROWCH ? 0 : CH.STAR); } if (ROWCH && got && got === gi.stars.length) { ev.row = (ev.row || 0) + 1; add(0, CH.STAR); } }");
rep("for (const s of gj.stars) if (Math.abs(s.y - y) < STAR_R) { ev.star++; add(SC.STAR, CH.STAR); }",
    "{ let got = 0; for (const s of gj.stars) if (Math.abs(s.y - y) < STAR_R) { ev.star++; got++; add(SC.STAR, ROWCH ? 0 : CH.STAR); } if (ROWCH && got && got === gj.stars.length) { ev.row = (ev.row || 0) + 1; add(0, CH.STAR); } }");
rep("for (const s of gi.stars) if (Math.abs(s.y - y) < STAR_R) { pts += SC.STAR; ch += 1; }",
    "{ let got = 0; for (const s of gi.stars) if (Math.abs(s.y - y) < STAR_R) { pts += SC.STAR; got++; } ch += ROWCH ? (got && got === gi.stars.length ? 1 : 0) : got; }");
// faster: 15 days, 4 attempts
rep("const days = 30;\n  const bots", "const days = +(process.env.DAYS || 15);\n  const bots");
rep("for (let t = 0; t < 5; t++)", "for (let t = 0; t < 4; t++)");
fs.writeFileSync('score.js', t);
console.log('patched');
