/*
 * Run after changing any public HTML, pwa/*.js or pwa/*.css in a full checkout:
 *   node scripts/refresh-public-assets.cjs
 * This regenerates inline fixture bootstrap, content fingerprints, and cache
 * generations. Commit the edited shells and sb-sw.js together with changed assets.
 * The private admin HTML is fingerprinted separately and excluded from public caching.
 * --check validates without writing. No third-party dependencies.
 */
const fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
const repo=path.resolve(__dirname,'..'),shells=['index.html','jogos.html','profile.html'],information=['privacidade.html','termos.html','contacto.html','jogo-responsavel.html'];
const read=f=>fs.readFileSync(path.join(repo,f),'utf8'),sha=(algorithm,data)=>crypto.createHash(algorithm).update(data).digest('hex');
const fingerprint=f=>{const data=fs.readFileSync(path.join(repo,f.slice(1)));return sha('sha1',Buffer.concat([Buffer.from('blob '+data.length+'\0'),data])).slice(0,12);};
const assetPattern=/(?:src|href)="(\/pwa\/[^"?]+\.(?:js|css))(?:\?[^"]*)?"/g;
const bootstrap=read('pwa/fixture-start-v1.js'),transport=read('pwa/public-live-transport-v1.js');
const originals=Object.fromEntries(shells.map(f=>[f,read(f)])),outputs={...originals},paths=new Set();
for(const html of Object.values(originals))for(const m of html.matchAll(assetPattern))paths.add(m[1]);
for(const f of information)for(const m of read(f).matchAll(assetPattern))paths.add(m[1]);
const versions=Object.fromEntries([...paths].sort().map(f=>[f,fingerprint(f)]));
for(const f of shells){
 const liveRe=/<script id="sb-live-transport">\n[\s\S]*?<\/script>/;
 if(!liveRe.test(outputs[f]))throw Error('Missing live transport: '+f);
 outputs[f]=outputs[f].replace(liveRe,()=>'<script id="sb-live-transport">\n'+transport+'</script>');
 if(f!=='profile.html'){
  const re=/<script id="sb-fixture-start-v1">\n[\s\S]*?<\/script>/;
  if(!re.test(outputs[f]))throw Error('Missing fixture bootstrap: '+f);
  outputs[f]=outputs[f].replace(re,()=>'<script id="sb-fixture-start-v1">\n'+bootstrap+'</script>');
 }
 outputs[f]=outputs[f].replace(/((?:src|href)=")(\/pwa\/[^"?]+\.(?:js|css))(?:\?[^"]*)?(")/g,(_m,a,b,c)=>a+b+'?v='+versions[b]+c);
}
for(const f of information)outputs[f]=read(f).replace(/((?:src|href)=")(\/pwa\/[^"?]+\.(?:js|css))(?:\?[^"]*)?(")/g,(_m,a,b,c)=>a+b+'?v='+versions[b]+c);
// The admin shell always loads the network, but its own static bundles need
// exact revisions too. Never include these in the public service-worker map.
outputs['admin.html']=read('admin.html').replace(/((?:src|href)=")(\/pwa\/[^"?]+\.(?:js|css))(?:\?[^"]*)?(")/g,(_m,a,b,c)=>a+b+'?v='+fingerprint(b)+c);
const worker=read('sb-sw.js');
if(!/const ASSET_VERSIONS=Object\.freeze\(\{[^\n]*\}\);/.test(worker))throw Error('Asset manifest not found');
const manifest=JSON.stringify(versions),styleHash=sha('sha256',manifest).slice(0,12),shellHash=sha('sha256',Buffer.concat(shells.map(f=>Buffer.from(outputs[f])))).slice(0,12);
outputs['sb-sw.js']=worker.replace(/const ASSET_VERSIONS=Object\.freeze\(\{[^\n]*\}\);/,()=> 'const ASSET_VERSIONS=Object.freeze('+manifest+');').replace(/sb-style-bundles-v\d+(?:-[a-f0-9]{12})?'/,'sb-style-bundles-v33-'+styleHash+"'").replace(/sb-public-shell-v\d+(?:-[a-f0-9]{12})?'/,'sb-public-shell-v46-'+shellHash+"'");
let changed=false;
for(const [f,output] of Object.entries(outputs)){if(read(f)===output)continue;changed=true;if(process.argv.includes('--check'))console.error('Outdated:',f);else{fs.writeFileSync(path.join(repo,f),output);console.log('Updated:',f);}}
if(process.argv.includes('--check')&&changed)process.exitCode=1;else if(!changed)console.log('Public asset fingerprints and shell cache generations are current.');
