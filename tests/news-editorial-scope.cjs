const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const server=fs.readFileSync('src/index.js','utf8'),client=fs.readFileSync('pwa/news-runtime-v3.js','utf8');
for(const [code,next,filter] of [[server,'function decodeNewsFeed','editorialNews'],[client,'function sbNewsTitle','sbNewsEditorial']]){
 const excerpt=code.slice(code.indexOf('function sportNewsEditorialScope'),code.indexOf(next));
 const fn=vm.runInNewContext(excerpt+';'+filter,{URL});
 const item=(path,title,summary='')=>({link:'https://publisher.test'+path,title,summary});
 assert.equal(fn(item('/multimedia/videos/detalhe/news','Trump promete manter ofensiva contra o Irão')),false);
 assert.equal(fn(item('/mundo/detalhe/general','Notícia da política internacional')),false);
 assert.equal(fn(item('/multimedia/videos/detalhe/match','Sporting marca golo')),true);
 assert.equal(fn(item('/futebol/multimedia/videos/detalhe/match','O momento decisivo')),true);
 assert.equal(fn(item('/multimedia/videos/detalhe/match','A reação dos jogadores','Basquetebol')),true);
 assert.equal(fn(item('/futebol/nacional/detalhe/match','O momento decisivo')),true);
 assert.equal(fn(item('/newsletter/sport','Notícias de futebol')),false);
}
assert(server.includes('&edition=2'));
console.log('Editorial scope checked on worker and browser, including mixed media and genuine sports items.');
