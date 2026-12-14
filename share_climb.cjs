// Package the embedded catalog and game profile of an offline climb.
// Only the encrypted snapshot belongs in web/. The link stays in cache/.
const fs=require('node:fs');
const path=require('node:path');
const {createCipheriv,createHash,randomBytes}=require('node:crypto');

function packageClimb(html) {
  const match=html.match(/<script>window\.personal=([\s\S]*?)<\/script>/);
  if(!match) throw Error('Expected a self-contained T350 planner.');
  const [data,account]=JSON.parse(match[1]);
  if(!data?.goals||!data?.routes||!account?.progress) throw Error('Missing game data or mastery counts.');
  const secret=randomBytes(32);
  const id=createHash('sha256').update(secret).digest('hex').slice(0,32);
  const iv=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',secret,iv);
  const bytes=Buffer.concat([iv,cipher.update(JSON.stringify({data,account}),'utf8'),cipher.final(),cipher.getAuthTag()]);
  return {id,bytes,fragment:'#plan='+secret.toString('base64url')};
}

if(require.main===module) {
  const cache=path.join(__dirname,'cache');
  const plans=path.join(__dirname,'web','climb-plans');
  const html=fs.readFileSync(path.join(cache,'My T350.html'),'utf8');
  const {id,bytes,fragment}=packageClimb(html);
  const url='https://farm-rpg-tools.pages.dev/climb'+fragment;
  fs.mkdirSync(plans,{recursive:true});
  fs.writeFileSync(path.join(cache,id+'.txt'),url+'\n',{flag:'wx'});
  fs.writeFileSync(path.join(plans,id+'.bin'),bytes,{flag:'wx'});
  console.log('Snapshot '+id+' · private link saved in cache/'+id+'.txt');
}
module.exports={packageClimb};
