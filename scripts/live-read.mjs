// Public reads only: no account, signer or wallet input.
import {readFile} from 'node:fs/promises';
import {createClient,abi} from 'genlayer-js';
import {studionet} from 'genlayer-js/chains';
import {TransactionHashVariant} from 'genlayer-js/types';
import {checkFinal,checkRecord} from '../docs/client-core.js';
const config=JSON.parse(await readFile(new URL('../docs/deployment.json',import.meta.url)));
const client=createClient({chain:studionet});
const method=process.argv[2]||'get_version', argument=process.argv[3];
if(method==='tx'){
  const tx=await client.waitForTransactionReceipt({hash:argument,waitUntil:'finalized',fullTransaction:true,retries:4,interval:5000});
  const sender=tx.from_address||tx.sender;
  const bytes=checkFinal(tx,argument,sender,config.address);
  console.log(JSON.stringify({hash:argument,sender,to:config.address,status:tx.statusName,execution:tx.txExecutionResultName,id:abi.calldata.decode(bytes),fees:tx.fees},(_,v)=>typeof v==='bigint'?v.toString():v,2));
}else{
  const allowed=['get_version','get_call','get_entry','get_review','list_calls','list_entries'];
  if(!allowed.includes(method))throw Error('Read methods only.');
  const args=method.startsWith('list_')?[BigInt(argument||0),10n]:argument?[argument]:[];
  const raw=await client.readContract({address:config.address,functionName:method,args,transactionHashVariant:TransactionHashVariant.LATEST_FINAL});
  const value=method==='get_version'?raw:JSON.parse(raw||'null');
  if(argument&&['get_call','get_entry','get_review'].includes(method))await checkRecord(value,argument,{address:config.address});
  console.log(JSON.stringify(value,null,2));
}
