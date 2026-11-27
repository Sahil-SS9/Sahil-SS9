// Refreshes the numbers baked into the profile SVGs (stats.svg + project tiles).
// Node 20+, no dependencies. Needs GITHUB_TOKEN (PROFILE_TOKEN for private contributions).
import fs from 'node:fs';

const USER = 'Sahil-SS9';
const TOKEN = process.env.GITHUB_TOKEN;
if (!TOKEN) { console.error('GITHUB_TOKEN is required'); process.exit(1); }
const TILES = {
  'tile-steward.svg': 'hermes-project-stewardship', 'tile-personas.svg': 'agent-personas',
  'tile-guard.svg': 'hermaguard', 'tile-toolaria.svg': 'Toolaria',
  'tile-walkie.svg': 'hermes-walkie-talkie', 'tile-severian.svg': 'Severian',
};
const C = { BONE: '#f2f2f0', GOLD: '#d4a017', PURPLE: '#7c3aed', BLUE: '#2563eb', RED: '#dc2626', EMERALD: '#059669' };
const fmt = n => n.toLocaleString('en-GB');
const f1 = v => (Math.round(v * 10) / 10).toString();
const ease = t => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

const query = `query($u:String!){user(login:$u){followers{totalCount}
 repositories(privacy:PUBLIC,ownerAffiliations:OWNER,isFork:false,first:100){nodes{name isArchived stargazerCount}}
 contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{contributionCount weekday date}}}}}}`;
const res = await fetch('https://api.github.com/graphql', {
  method: 'POST', headers: { Authorization: `bearer ${TOKEN}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ query, variables: { u: USER } }),
});
const body = await res.json();
if (!res.ok || body.errors || !body.data?.user) { console.error('GraphQL failed', res.status, JSON.stringify(body.errors || body).slice(0, 400)); process.exit(1); }
const u = body.data.user, live = u.repositories.nodes.filter(r => !r.isArchived);
const cal = u.contributionsCollection.contributionCalendar;
const stats = { repos: live.length, stars: live.reduce((a, r) => a + r.stargazerCount, 0), contributions: cal.totalContributions, followers: u.followers.totalCount };
const starsBy = Object.fromEntries(u.repositories.nodes.map(r => [r.name, r.stargazerCount]));
if (!stats.repos || !cal.weeks.length) { console.error('Implausible data, refusing to write', stats); process.exit(1); }

const counter = (value, x, y, begin) => {
  let s = '';
  for (let k = 1; k <= 14; k++) {
    const last = k === 14, t0 = begin + 1.4 * (k - 1) / 14;
    s += `<text x="${x}" y="${y}" font-family="Syne" font-weight="800" font-size="44" fill="${C.BONE}" opacity="0"><set attributeName="opacity" to="1" begin="${t0.toFixed(2)}s"${last ? '' : ` dur="${(1.4 / 14).toFixed(3)}s"`} fill="${last ? 'freeze' : 'remove'}"/>${fmt(Math.round(value * ease(k / 14)))}</text>`;
  }
  return s;
};
const mustReplace = (s, re, to, what) => { if (!re.test(s)) throw new Error(`pattern not found: ${what}`); return s.replace(re, to); };

// ---- stats.svg
let svg = fs.readFileSync('assets/stats.svg', 'utf8');
const slots = [[40, 110, stats.repos], [240, 110, stats.stars], [40, 220, stats.contributions], [240, 220, stats.followers]];
slots.forEach(([x, y, v], i) => {
  const re = new RegExp(`<text x="${x}" y="${y}" font-family="Syne"[^>]*>(?:(?!</text>).)*</text>`, 'g');
  let first = true;
  const n = (svg.match(re) || []).length; if (n !== 14) throw new Error(`slot ${i}: expected 14 counter frames, found ${n}`);
  svg = svg.replace(re, () => { if (!first) return ''; first = false; return counter(v, x, y, .2 + i * .15); });
});
const days = cal.weeks.flatMap(w => w.contributionDays), max = Math.max(...days.map(d => d.contributionCount), 1);
const cs = 12.6, gx = 470, gy = 52, pal = [C.EMERALD, C.BLUE, C.PURPLE, C.RED, C.GOLD];
let cells = '';
cal.weeks.forEach((w, wi) => w.contributionDays.forEach(d => {
  const v = d.contributionCount / max, x = gx + wi * cs, y = gy + d.weekday * cs + 16;
  const r = v === 0 ? .9 : 1.6 + Math.sqrt(v) * 4.2, col = v === 0 ? 'rgba(244,241,255,.18)' : pal[Math.min(4, Math.floor(v * 5))];
  cells += `<circle cx="${f1(x + 5)}" cy="${f1(y + 5)}" r="${f1(r)}" fill="${col}" opacity="0"><animate attributeName="opacity" from="0" to="${v > 0 ? (.45 + v * .55).toFixed(2) : 1}" begin="${(.3 + wi * .025).toFixed(3)}s" dur=".5s" fill="freeze"/></circle>`;
}));
const cellRe = /<circle [^>]*opacity="0"><animate attributeName="opacity" from="0"[^>]*\/><\/circle>/g;
if ((svg.match(cellRe) || []).length < 300) throw new Error('heatmap cells not found');
let firstCell = true; svg = svg.replace(cellRe, () => { if (!firstCell) return ''; firstCell = false; return cells; });
svg = mustReplace(svg, /LAST 12 MONTHS · [\d,]+ CONTRIBUTIONS/, `LAST 12 MONTHS · ${fmt(stats.contributions)} CONTRIBUTIONS`, 'heatmap header');
const label = `${stats.repos} repos, ${stats.stars} stars, ${fmt(stats.contributions)} contributions in the last year.`;
svg = svg.replace(/\d+ repos, [\d,]+ stars, [\d,]+ contributions in the last year\./g, label);
fs.writeFileSync('assets/stats.svg', svg);

// ---- project tiles + systems map
for (const [file, repo] of Object.entries(TILES)) {
  const p = `assets/${file}`; let t = fs.readFileSync(p, 'utf8');
  if (!(repo in starsBy)) throw new Error(`repo ${repo} missing from API result`);
  t = mustReplace(t, /(★<\/tspan> )\d+(?=<)/, `$1${starsBy[repo]}`, `${file} star count`);
  fs.writeFileSync(p, t);
}
const NAMES = { Stewardship: 'hermes-project-stewardship', 'Agent Personas': 'agent-personas', Hermaguard: 'hermaguard', Toolaria: 'Toolaria', 'Walkie-Talkie': 'hermes-walkie-talkie', Severian: 'Severian' };
let sys = fs.readFileSync('assets/systems.svg', 'utf8');
for (const [name, repo] of Object.entries(NAMES)) {
  sys = mustReplace(sys, new RegExp(`(>${name}<tspan [^>]*>★ )\\d+(?=</tspan>)`), `$1${starsBy[repo]}`, `systems.svg ${name}`);
}
fs.writeFileSync('assets/systems.svg', sys);
console.log(JSON.stringify({ stats, tiles: Object.fromEntries(Object.values(TILES).map(r => [r, starsBy[r]])) }));
