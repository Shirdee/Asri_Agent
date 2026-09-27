// Render illustrative fixtures through the production email template; never send mail.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname,'..');
const context = vm.createContext({formatAsriTimestamp:()=> '27/09/26 18:00'});
for (const file of ['00_Constants.gs','01_Utils.gs','10_PublicationModel.gs','15_CrossrefDiscovery.gs','17_PublicationNewsletter.gs']) {
  vm.runInContext(fs.readFileSync(path.join(root,'src',file),'utf8'),context,{filename:file});
}
context.formatAsriTimestamp=()=> '27/09/26 18:00';
const deliveryContext = {year:'2026+',snapshot:false,incomplete:3,enrichment:true};
const articles = [
  ['Sample: Autonomous navigation for small satellite missions','Sample ASRI member A; Sample ASRI member B','2026-09-14','Sample Journal of Space Systems','https://example.org/article-one'],
  ['Sample: Observing distant planetary atmospheres','Sample ASRI member C','2026-08','Sample Astronomy Journal','https://example.org/article-two'],
  ['Sample: Control strategies for spacecraft rendezvous','Sample ASRI member A','2026','','https://example.org/article-three']
].map((fields,i)=>['sample:'+i,'[]','Pending','','',...fields,JSON.stringify({...deliveryContext,
  owner:fields[1].split('; ')[0],authors:['Patricia Silva','David J. Stone','Marie van Dijk','Jean-Luc Martin'],authorsComplete:true,publicationType:'article'})]);
const destination = process.argv[2] || path.join(root,'docs','newsletter-preview.html');
fs.mkdirSync(path.dirname(destination),{recursive:true});
fs.writeFileSync(destination,context.pubNewsletterMessage_(articles,'DESIGN PREVIEW — ILLUSTRATIVE ARTICLES',articles.length).htmlBody);
const mobile = destination.replace(/\.html$/, '-mobile.html');
fs.writeFileSync(mobile,'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>ASRI 390px email preview</title></head><body style="margin:0;background:#dedbd2"><iframe title="Newsletter at 390px" src="'+path.basename(destination)+'" style="display:block;width:390px;height:1900px;border:0;margin:0 auto"></iframe></body></html>');
console.log(destination);
