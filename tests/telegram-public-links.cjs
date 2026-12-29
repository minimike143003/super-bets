const assert=require('node:assert/strict'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');const url='https://t.me/SuperBetsPT';
const source=read('src/index.js');assert(source.includes("TG_CHANNEL='@SuperBetsPT'"));
const linkPattern=/<a\b[^>]*class="[^"]*\bsb-tg-(?:top|cta|footer|games|app-menu)\b[^"]*"[^>]*>[\s\S]*?<\/a>/g;
const checkLinks=(html,min)=>{const links=html.match(linkPattern)||[];assert(links.length>=min);for(const a of links){assert(a.includes('target="_blank"'));assert(a.includes('rel="noopener noreferrer"'));assert(a.includes(`href="${url}"`)||a.includes('href="https://t.me/+EmrsyV9QqoA5ZGRk"'));}}
for(const file of ['index.html','jogos.html','profile.html']){
 const html=read(file),header=html.slice(html.indexOf('<header'),html.indexOf('</header>'));
 assert.equal((header.match(/class="sb-tg-top"/g)||[]).length,1,`${file}: one visible top bar link`);
 assert(header.includes(`href="${url}"`));assert(header.includes('aria-label="Telegram oficial da SUPER BETS'));
 assert(header.indexOf('class="sb-tg-top"')<header.indexOf('id="notificationTrigger"'));
 assert(header.includes('class="sb-tg-icon" width="22" height="22" viewBox="0 0 24 24"'));
 assert(header.includes('id="notificationTrigger"'));checkLinks(html,file==='index.html'?6:file==='jogos.html'?2:1);
}
const home=read('index.html');assert(home.includes('class="sb-tg-home" data-sb-view="home"'));assert(home.includes('class="sb-tg-promo sb-tg-predictions"'));assert(home.includes('Canal oficial'));assert(home.includes('Grupo da comunidade'));assert(home.includes('href="https://t.me/+EmrsyV9QqoA5ZGRk"'));assert.equal((home.match(/href="https:\/\/t\.me\/\+EmrsyV9QqoA5ZGRk"/g)||[]).length,1);
const app=read('pwa/app-v7.js');assert(app.includes('class="sb-tg-app-menu"'));checkLinks(app,1);assert(app.includes('id="sbAppNotificationCentre"'));
const css=read('pwa/sports-layout-v1.css');assert(css.includes('width:44px!important'));assert(css.includes('height:44px!important'));assert(css.includes('.sb-tg-top>span{display:none!important}'));assert(css.includes('.sb-tg-icon{display:block!important'));assert(css.includes('background:linear-gradient(112deg,#30213f 0%,#1b1425 74%)!important'),'legacy class-based green palette cannot override Telegram cards');
console.log('PASS public Telegram: same official channel in each header, home, predictions, community, games, footer and mobile More menu; separate community group; safe direct anchors and inline icons.');
