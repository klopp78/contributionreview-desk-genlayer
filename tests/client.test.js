import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canonical, sha, checkFinal, checkRecord} from '../docs/client-core.js';
test('canonical encoding agrees with Python ensure_ascii', () => {
  assert.equal(canonical({z:'\u00e9\ud83d\ude00',a:[1,true]}), '{"a":[1,true],"z":"\\u00e9\\ud83d\\ude00"}');
});
const hash='0x'+'a'.repeat(64), account='0x'+'1'.repeat(40), address='0x'+'2'.repeat(40);
function tx(){return {hash,from_address:account,to_address:address,statusName:'FINALIZED',lifecycle:{state:'finalized',outcome:'accepted'},txExecutionResultName:'FINISHED_WITH_RETURN',consensus_data:{leader_receipt:[{mode:'leader',execution_result:'SUCCESS',result:{status:'return',payload:{raw:[1,2]}}}]}}}
test('only successful finality from exact transaction and parties',()=>{
  assert.deepEqual([...checkFinal(tx(),hash,account,address)],[1,2]);
  for(const patch of [{statusName:'ACCEPTED'},{hash:'0x'+'b'.repeat(64)},{to_address:account},{from_address:address},{txExecutionResultName:'ERROR'}]) assert.throws(()=>checkFinal({...tx(),...patch},hash,account,address));
  const bad=tx();bad.consensus_data.leader_receipt[0].result=btoa(String.fromCharCode(1,2));assert.throws(()=>checkFinal(bad,hash,account,address));
});
test('concurrent creates bind returned call to nonce and organizer',async()=>{
  const record={schema:'contributionreview.v1',organizer:account,contract:address,chain_id:61999,title:'Test',rubric:['Criterion'],closes_at:1234,appeal_seconds:600,nonce:'one'};
  const id='crc_'+await sha(canonical(record));
  const expected={account,address,method:'create_call',args:['Test','["Criterion"]',1234n,600n,'one']};
  await checkRecord(record,id,expected);
  await assert.rejects(checkRecord(record,id,{...expected,args:[...expected.args.slice(0,4),'two']}));
  await assert.rejects(checkRecord({...record,title:'Changed'},id,expected));
});
test('entry binds immutable body and author, review binds complete statement',async()=>{
  const record={author:account,call_id:'crc_test',body:'Evidence',body_sha256:await sha('Evidence')};record.id='cre_'+await sha(canonical({call_id:record.call_id,author:account}));
  await checkRecord(record,record.id,{account,address,method:'submit_entry',args:['crc_test','Evidence']});
  await assert.rejects(checkRecord({...record,body:'forged'},record.id,{account,address}));
  const statement={entry_id:record.id,body:record.body};const review={entry_id:record.id,statement,statement_sha256:await sha(canonical(statement)),findings:[]};
  const rid='crr_'+await sha(canonical(review));await checkRecord(review,rid,{method:'assess',args:[record.id]});
  await assert.rejects(checkRecord({...review,statement:{...statement,body:'changed'}},rid));
});
