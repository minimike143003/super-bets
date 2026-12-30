const assert=require('node:assert/strict'),fs=require('node:fs');
const rules=fs.readFileSync('.assetsignore','utf8').split(/\r?\n/);
for(const path of ['/src/','/tests/','/scripts/','/supabase/','/wrangler.jsonc','/.env*','/.dev.vars*'])assert(rules.includes(path),path+' must be excluded from deployed browser assets');
for(const path of ['/pwa/','/index.html','/admin.html','/jogos.html','/profile.html','/sb-sw.js','/admin-app-sw.js'])assert(!rules.includes(path),path+' must remain available');
for(const shell of ['index.html','jogos.html','profile.html','admin.html']){
 const html=fs.readFileSync(shell,'utf8');
 assert(!/(?:src|href)=["']\/(?:src|tests|scripts|supabase)\//i.test(html),shell+' must not depend on excluded files');
}
console.log('PASS deployment asset separation: internal directories excluded, no public shell dependencies.');
