// Reproduce the public synthetic demo without signing or sending transactions.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createClient,abi} from 'genlayer-js';
import {studionet} from 'genlayer-js/chains';
import {TransactionHashVariant} from 'genlayer-js/types';
import {canonical,sha,checkRecord,checkFinal} from '../docs/client-core.js';
const config=JSON.parse(await readFile(new URL('../docs/deployment.json',import.meta.url)));
const manifest=JSON.parse(await readFile(new URL('../deployments/workflow.json',import.meta.url)));
const client=createClient({chain:studionet});
const pause=()=>new Promise(r=>setTimeout(r,2600));
async function read(method,id){await pause();return JSON.parse(await client.readContract({address:config.address,functionName:method,args:[id],transactionHashVariant:TransactionHashVariant.LATEST_FINAL}))}
const call=await checkRecord(await read('get_call',manifest.callId),manifest.callId,{address:config.address});
const entry=await checkRecord(await read('get_entry',manifest.entryId),manifest.entryId,{address:config.address});
assert.equal(call.organizer,manifest.owner.toLowerCase());
assert.equal(entry.call_id,manifest.callId);assert.equal(entry.author,manifest.owner.toLowerCase());
assert.equal(entry.rubric_sha256,await sha(canonical(call)));assert.equal(entry.status,'finalized');
assert.equal(entry.reviews.length,2);assert(entry.appeal.trim());assert.equal(entry.final_review,entry.reviews[1]);
const reviews=[];
for(const [index,id] of entry.reviews.entries()){
  const review=await checkRecord(await read('get_review',id),id,{address:config.address});
  assert.equal(review.round,index+1);assert.equal(review.entry_id,manifest.entryId);
  assert.equal(review.statement.body,entry.body);assert.equal(review.statement.body_sha256,entry.body_sha256);
  assert.equal(canonical(review.statement.call),canonical(call));
  assert.equal(review.statement.appeal,index===0?'':entry.appeal);
  assert.equal(review.findings.length,call.rubric.length);
  for(const [i,f] of review.findings.entries()){
    assert.equal(f.index,i);assert(['met','not_met','unclear'].includes(f.verdict));
    assert.equal(typeof f.reason,'string');assert(f.reason.trim());
    assert(!f.quote||entry.body.includes(f.quote));if(f.verdict==='met')assert(f.quote.trim());
  }
  reviews.push(review);
}
assert.equal(entry.appeal_deadline,reviews[0].reviewed_at+call.appeal_seconds);
assert(reviews[1].reviewed_at<entry.appeal_deadline+86400);
assert.deepEqual(manifest.transactions.map(x=>x.method),['create_call','submit_entry','assess','appeal','assess','finalize']);
const transactions=[];let reviewIndex=0;
for(const step of manifest.transactions){
  await pause();
  const tx=await client.waitForTransactionReceipt({hash:step.hash,waitUntil:'finalized',fullTransaction:true,retries:4,interval:5000});
  const sender=step.method==='finalize'?(manifest.finalizer||manifest.owner):manifest.owner;
  assert.match(sender,/^0x[0-9a-f]{40}$/i);
  const id=abi.calldata.decode(checkFinal(tx,step.hash,sender,config.address));
  assert.equal(BigInt(tx.fees.userValue),0n);
  const expected=step.method==='create_call'?manifest.callId:step.method==='assess'?entry.reviews[reviewIndex++]:manifest.entryId;
  assert.equal(id,expected);
  transactions.push({...step,sender,id,status:'FINALIZED',execution:'SUCCESS',fees:tx.fees});
  console.log(step.method+': finalized transaction identity and exact returned ID verified');
}
await writeFile(new URL('../deployments/live-proof.json',import.meta.url),JSON.stringify({checkedAt:new Date().toISOString(),synthetic:true,network:'studionet',chainId:61999,address:config.address,sourceCommit:config.sourceCommit,callId:manifest.callId,entryId:manifest.entryId,call,entry,reviews,transactions},(_,v)=>typeof v==='bigint'?v.toString():v,2)+'\n');
console.log('Complete synthetic lifecycle verified. This is not evidence of organic adoption.');
