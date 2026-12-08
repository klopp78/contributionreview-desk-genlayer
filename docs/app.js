import {createClient,abi} from 'https://esm.sh/genlayer-js@2.0.0?bundle';
import {studionet} from 'https://esm.sh/genlayer-js@2.0.0/chains?bundle';
import {TransactionHashVariant} from 'https://esm.sh/genlayer-js@2.0.0/types?bundle';
import {checkFinal,checkRecord,switchToStudionet} from './client-core.js';
const $=id=>document.getElementById(id), providers=new Map();
let reader,writer,account,address,offset=0,entryOffset=0,busy=false,pending=null,activeProvider=null;
function status(s){$('status').textContent=s}
function output(x){$('result').textContent=JSON.stringify(x,null,2)}
function view(name){document.querySelectorAll('.view').forEach(x=>x.hidden=x.id!==name);document.querySelectorAll('[data-view]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.view===name)))}
async function guarded(fn){if(busy)return;busy=true;document.querySelectorAll('button').forEach(x=>x.disabled=true);try{await fn()}catch(e){status(e.message||String(e))}finally{busy=false;document.querySelectorAll('button').forEach(x=>x.disabled=false)}}
function invalidate(){writer=null;account=null;$('connect').textContent='Connect wallet';status('Wallet changed. Reconnect before sending.')}
window.addEventListener('eip6963:announceProvider',e=>{const {info,provider}=e.detail;if(providers.has(info.uuid))return;providers.set(info.uuid,provider);const o=document.createElement('option');o.value=info.uuid;o.textContent=info.name;$('wallet').append(o)});
window.dispatchEvent(new Event('eip6963:requestProvider'));
async function read(method,args=[]){if(!reader)throw Error('Load a deployed contract first.');return reader.readContract({address,functionName:method,args,transactionHashVariant:TransactionHashVariant.LATEST_FINAL})}
async function load(){const candidate=$('contract').value.trim();if(!/^0x[0-9a-f]{40}$/i.test(candidate))throw Error('Enter a deployed contract address.');address=candidate;reader=createClient({chain:studionet});writer=null;account=null;if(await read('get_version')!=='contributionreview.v1'){reader=null;throw Error('Contract version mismatch.')}status('Contract verified.');offset=0;await refresh()}
async function identity(){const p=providers.get($('wallet').value);if(!p||!writer)throw Error('Connect a wallet first.');if(Number(BigInt(await p.request({method:'eth_chainId'})))!==61999)throw Error('Select Studionet 61999.');const a=await p.request({method:'eth_accounts'});if(a[0]?.toLowerCase()!==account.toLowerCase())throw Error('Account changed. Reconnect.');if(await read('get_version')!=='contributionreview.v1')throw Error('Contract version mismatch.')}
function txLink(hash){$('tx-hash').value=hash;$('tx-link').href='https://explorer-studio.genlayer.com/tx/'+hash;$('tx-link').hidden=false}
async function finish(hash){
  await identity();
  if(!/^0x[\da-f]{64}$/i.test(hash))throw Error('Invalid transaction hash.');
  if(!pending||pending.hash!==hash||pending.address.toLowerCase()!==address.toLowerCase()||pending.account.toLowerCase()!==account.toLowerCase())throw Error('Reconnect the original account and contract for the saved transaction.');
  status('Waiting for finalized execution. Do not resend.');
  const tx=await reader.waitForTransactionReceipt({hash,waitUntil:'finalized',fullTransaction:true});
  const id=abi.calldata.decode(checkFinal(tx,hash,account,address));
  if(typeof id!=='string')throw Error('Unexpected return type.');
  const getter=id.startsWith('crc_')?'get_call':id.startsWith('cre_')?'get_entry':id.startsWith('crr_')?'get_review':null;
  if(!getter)throw Error('Unexpected returned ID.');
  const record=await checkRecord(JSON.parse(await read(getter,[id])||'null'),id,pending);
  output({hash,id,record});status('Finalized execution and committed record confirmed.');
  localStorage.removeItem('contributionreview.pending');pending=null;
  if(id.startsWith('crc_'))$('submission-call').value=id;
  if(id.startsWith('cre_')){$('entry-id').value=id;await entryRead()}
  return id;
}
async function send(method,args){
  if(pending)throw Error('Resolve the saved transaction before sending another.');
  await identity();const call={address,functionName:method,args,value:0n};
  const e=await writer.estimateTransactionFeesForWrite(call);status('Review the test GEN fee in your wallet.');
  const hash=await writer.writeContract({...call,fees:{distribution:e.distribution,feeValue:e.feeValue}});
  pending={hash,address,account,method,args:args.map(x=>typeof x==='bigint'?Number(x):x)};
  localStorage.setItem('contributionreview.pending',JSON.stringify(pending));txLink(hash);return finish(hash);
}
async function refresh(append=false){if(!append){offset=0;$('call-list').replaceChildren()}const ids=JSON.parse(await read('list_calls',[BigInt(offset),10n]));for(const id of ids){const r=JSON.parse(await read('get_call',[id]));const article=document.createElement('article'),h=document.createElement('h3'),p=document.createElement('p'),ul=document.createElement('ul'),b=document.createElement('button');h.textContent=r.title;p.className='id';p.textContent=id;r.rubric.forEach(c=>{const li=document.createElement('li');li.textContent=c;ul.append(li)});b.textContent='Select call';b.onclick=()=>{$('submission-call').value=id;view('submit')};article.append(h,p,ul,b);$('call-list').append(article)}offset+=ids.length;$('more').hidden=ids.length<10}
async function entryRead(){const id=$('entry-id').value.trim(),r=JSON.parse(await read('get_entry',[id])||'null');if(!r)throw Error('Entry not found.');$('entry-record').textContent=r.status+' · '+r.author;$('reviews').replaceChildren();for(const rid of r.reviews){const review=JSON.parse(await read('get_review',[rid]));const article=document.createElement('article'),title=document.createElement('h2');title.textContent='Round '+review.round;article.append(title);for(const f of review.findings){const p=document.createElement('p');p.textContent=(f.index+1)+'. '+f.verdict+' — '+f.reason;const q=document.createElement('blockquote');q.textContent=f.quote;article.append(p,q)}$('reviews').append(article)}output(r)}
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>view(b.dataset.view));
$('use').onclick=()=>guarded(load);$('refresh').onclick=()=>guarded(()=>refresh());$('more').onclick=()=>guarded(()=>refresh(true));
async function entries(append=false){if(!append){entryOffset=0;$('entries').replaceChildren()}const ids=JSON.parse(await read('list_entries',[BigInt(entryOffset),10n]));for(const id of ids){const r=JSON.parse(await read('get_entry',[id]));await checkRecord(r,id,{address,account});const row=document.createElement('article'),p=document.createElement('p'),b=document.createElement('button');p.className='id';p.textContent=id+' · '+r.status;b.textContent='Open entry';b.onclick=()=>guarded(async()=>{$('entry-id').value=id;await entryRead()});row.append(p,b);$('entries').append(row)}entryOffset+=ids.length;$('entries-more').hidden=ids.length<10}
$('entries-refresh').onclick=()=>guarded(()=>entries());$('entries-more').onclick=()=>guarded(()=>entries(true));
$('wallet').onchange=invalidate;
$('switch-network').onclick=()=>guarded(async()=>{const p=providers.get($('wallet').value);if(!p)throw Error('Select a wallet first.');status('Confirm Studionet 61999 in the selected wallet.');await switchToStudionet(p);invalidate();status('Studionet 61999 selected. Connect wallet.');});
$('connect').onclick=()=>guarded(async()=>{if(!reader)await load();const p=providers.get($('wallet').value);if(!p)throw Error('Select a wallet.');if(activeProvider){activeProvider.removeListener?.('accountsChanged',invalidate);activeProvider.removeListener?.('chainChanged',invalidate)}try{account=(await p.request({method:'eth_requestAccounts'}))[0];if(!account)throw Error('No account selected.');writer=createClient({chain:studionet,provider:p,account});await identity();activeProvider=p;p.on?.('accountsChanged',invalidate);p.on?.('chainChanged',invalidate);$('connect').textContent=account.slice(0,6)+'…'+account.slice(-4);status('Wallet connected.')}catch(e){writer=null;account=null;throw e}});
$('create').onsubmit=e=>{e.preventDefault();guarded(async()=>{const f=new FormData(e.target),rubric=String(f.get('rubric')).split('\n').map(x=>x.trim()).filter(Boolean),deadline=Math.floor(new Date(f.get('deadline')).getTime()/1000);if(!Number.isFinite(deadline))throw Error('Invalid deadline.');await send('create_call',[String(f.get('title')),JSON.stringify(rubric),BigInt(deadline),BigInt(Number(f.get('hours'))*3600),crypto.randomUUID()]);await refresh()})};
$('entry-form').onsubmit=e=>{e.preventDefault();guarded(()=>{const f=new FormData(e.target);return send('submit_entry',[String(f.get('call')),String(f.get('body'))])})};
$('lookup').onsubmit=e=>{e.preventDefault();guarded(entryRead)};
for(const [id,method] of [['assess','assess'],['finalize','finalize']])$(id).onclick=()=>guarded(async()=>{await send(method,[$('entry-id').value.trim()]);await entryRead()});
$('appeal-form').onsubmit=e=>{e.preventDefault();guarded(async()=>{await send('appeal',[$('entry-id').value.trim(),$('appeal').value]);await entryRead()})};
$('recover').onsubmit=e=>{e.preventDefault();guarded(()=>finish($('tx-hash').value.trim()))};
try{pending=JSON.parse(localStorage.getItem('contributionreview.pending')||'null');const deployment=await fetch('deployment.json').then(x=>x.json());const initial=pending?.address||deployment.address;if(initial){$('contract').value=initial;await load()}if(pending){txLink(pending.hash);status('Pending transaction saved. Connect its original account to check finality.')}}catch(e){status(e.message)}
