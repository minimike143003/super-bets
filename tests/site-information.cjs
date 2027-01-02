const assert=require("node:assert/strict"),fs=require("node:fs");
const docs=["privacidade","termos","contacto","jogo-responsavel"],read=f=>fs.readFileSync(f,"utf8");
for(const file of ["index.html","jogos.html","profile.html"]){
 const s=read(file);for(const doc of docs)assert(s.includes('href="/'+doc+'.html"'),file+" "+doc);
 assert(s.includes("© 2027 SUPER BETS")&&!s.includes("Mínimo 6 caracteres"));
 assert(s.includes("sb-auth-info"),file+" account privacy note");
}
for(const doc of docs){
 const s=read(doc+".html");assert(s.includes('lang="pt-PT"')&&s.includes('aria-current="page"')&&s.includes("© 2027 SUPER BETS"));
 assert.match(s,/site-information-v1\.css\?v=[a-f0-9]{12}/);
 assert(!s.includes("<script"),"policy and contact never need account data or third-party scripts");
}
assert(read("privacidade.html").includes("CNPD")&&read("privacidade.html").includes("Regulamento Geral sobre a Proteção de Dados"));
assert(read("jogo-responsavel.html").includes("srij.turismodeportugal.pt"));
for(const doc of docs)assert(read("pwa/app-v7.js").includes('href="/'+doc+'.html"'),"mobile menu "+doc);
assert(read("sb-sw.js").includes("site-information-v1.css"));
console.log("PASS information: public footer, pre-registration links, mobile navigation, responsive local information pages, asset revisions");
