const assert=require("node:assert/strict"),fs=require("node:fs");
const read=f=>fs.readFileSync(f,"utf8");
const contact=read("contacto.html"),privacy=read("privacidade.html"),terms=read("termos.html");
for(const email of ["geral","suporte","privacidade"])assert(contact.includes('href="mailto:'+email+'@super-bets.pt"'),email);
assert(privacy.includes('href="mailto:privacidade@super-bets.pt"'));
assert(privacy.includes("identificação jurídica completa"));
assert(terms.includes('href="mailto:geral@super-bets.pt"'));
for(const [file,cta] of [["confirm-signup.html","Confirmar email"],["reset-password.html","Alterar palavra-passe"]]){
 const s=read("supabase/email-templates/"+file);
 assert(s.includes('lang="pt-PT"')&&s.includes(cta));
 assert.equal((s.match(/\{\{ \.ConfirmationURL \}\}/g)||[]).length,1);
 assert(s.includes('href="{{ .ConfirmationURL }}"'));
 assert(s.includes('mailto:suporte@super-bets.pt')&&s.includes("Não partilhes este link"));
 assert(!/<script|<img|access_token|refresh_token|service_role|<form/i.test(s));
}
assert(read(".assetsignore").includes("/supabase/**"));
console.log("Official contact links and both private HTML authentication email templates verified.");
