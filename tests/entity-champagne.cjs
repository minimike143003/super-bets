const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('pwa/entity-champagne-v1.css','utf8');
const html=fs.readFileSync('jogos.html','utf8');
const sw=fs.readFileSync('sb-sw.js','utf8');
const scope='html[data-sb-theme="champagne"][data-sb-layout="sport"]';
const rules=[...css.replace(/\/\*[\s\S]*?\*\//g,'').matchAll(/([^{}]+)\{([^{}]+)\}/g)];
assert(rules.length>=10);
for(const [,selector] of rules)for(const part of selector.trim().split(/,\s*\n/)){
 assert(part.startsWith(scope+' #sbEntityOverlay')||part.startsWith(scope+' #leagueHub'),part);
}
const rule=(s,decl)=>assert(rules.some(([,sel,body])=>sel.includes(s)&&body.includes(decl)),s+' '+decl);
rule('.se-top,.se-hero','background:var(--sb-graphite)');
rule('.lh-header','background:var(--sb-graphite)');
rule('.se-hero h2','color:var(--sb-on-graphite)');
rule('.lh-heading h2','color:var(--sb-on-graphite)');
rule('.se-hero>.se-image','background:#fff');
rule('.lh-heading>.league-badge','background:#fff');
rule('.se-tabs button[aria-pressed=true]','color:var(--sb-graphite)');
rule('.lh-tab.active','background:var(--sb-champagne)');
rule('.sbh-follow[aria-pressed=true]','border-color:var(--sb-champagne)');
assert.match(html,/<link rel="stylesheet" data-sb-no-recolor href="\/pwa\/entity-champagne-v1\.css\?v=[0-9a-f]{12}">/);
assert(html.indexOf('entity-champagne-v1.css')>html.indexOf('match-simple-v1.css'));
assert.match(sw,/"\/pwa\/entity-champagne-v1\.css":"[0-9a-f]{12}"/);
console.log('PASS Champagne sports profiles: scoped header, crest, tabs, favourite controls, PWA revision and existing layouts preserved.');
