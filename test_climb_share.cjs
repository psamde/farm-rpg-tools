const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
const {packageClimb}=require('./share_climb.cjs');

const ui=fs.readFileSync('web/climb.js','utf8');
const loader=ui.slice(ui.indexOf('async function sharedClimb('),ui.indexOf('let data,state,'));
const data={goals:['Scarf'],routes:[]}, account={progress:{Scarf:123},farm:{oakBoost:4}};
const html='<script>window.personal='+JSON.stringify([data,account,'wasm'])+'</script>';
const {id,bytes,fragment}=packageClimb(html);
let calls=0;
const read=vm.runInNewContext('('+loader+')',{
  crypto:webcrypto,atob,TextDecoder,
  fetch:async path=>{
    ++calls;
    return {ok:path==='climb-plans/'+id+'.bin',arrayBuffer:async()=>bytes};
  }
});

async function test(){
  assert.throws(()=>packageClimb(''),/self-contained/);
  await assert.rejects(read('#plan=short'),/complete planner link/);
  assert.equal(calls,0);
  const opened=await read(fragment);
  assert.deepEqual(JSON.parse(JSON.stringify(opened)),{id,data,account});
  assert.equal(calls,1);
  assert(!bytes.includes('Scarf'));
  await assert.rejects(read(packageClimb(html).fragment),/unavailable/);
  bytes[12]^=1;
  await assert.rejects(read(fragment),{name:'OperationError'});
  console.log('Shared climb round trip, missing links and tamper detection passed');
}
test().catch(err=>{console.error(err);process.exitCode=1;});
