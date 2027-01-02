const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('pwa/match-data-champagne-v1.css','utf8');
const html=fs.readFileSync('jogos.html','utf8'),sw=fs.readFileSync('sb-sw.js','utf8');
const scope='html[data-sb-theme="champagne"][data-sb-layout="sport"] #detailOverlay';
assert(css.includes(scope));
for(const line of css.split('\n').filter(l=>l.trim().startsWith('html[')))assert(line.trim().startsWith(scope),line);
for(const [selector,property] of [
 ['.mc-comparison-head','background:var(--sb-graphite)'],
 ['.sb-mc-stat-group','border:1px solid var(--mc4-edge)'],
 ['.sb-mc-stat-track','height:9px'],
 ['.mc-pitch-premium','background:repeating-linear-gradient'],
 ['.mc-pitch-number','color:white'],
 ['.sb-mc-pitch-rating','bottom:auto'],
 ['.mc-roster-team>header','background:var(--sb-graphite)'],
 ['.lineup-player-name','overflow-wrap:anywhere'],
 ['.sb-basket-player-table thead th[aria-sort]','background:var(--sb-champagne-light)']
])assert(css.includes(selector)&&css.includes(property),selector);
assert(css.includes('@media(max-width:720px)'));
assert.match(html,/<link rel="stylesheet" data-sb-no-recolor href="\/pwa\/match-data-champagne-v1\.css\?v=[0-9a-f]{12}">/);
assert(html.indexOf('match-data-champagne-v1.css')>html.indexOf('match-simple-v1.css'));
assert.match(sw,/"\/pwa\/match-data-champagne-v1\.css":"[0-9a-f]{12}"/);
console.log('PASS Champagne sports comparisons, pitch, distinct rating and shirt badges, roster, basketball table and responsive asset.');
