export function canonical(value) {
  const sorted = x => Array.isArray(x) ? x.map(sorted) : x && typeof x === 'object'
    ? Object.fromEntries(Object.keys(x).sort().map(k => [k, sorted(x[k])])) : x;
  return JSON.stringify(sorted(value)).replace(/[\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
}
export async function sha(value) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))].map(x => x.toString(16).padStart(2, '0')).join('');
}
export async function switchToStudionet(provider) {
  const chainId='0xf22f';
  if(BigInt(await provider.request({method:'eth_chainId'}))!==61999n){
    try{
      await provider.request({method:'wallet_switchEthereumChain',params:[{chainId}]});
    }catch(error){
      if(Number(error?.code)!==4902&&Number(error?.data?.originalError?.code)!==4902)throw error;
      await provider.request({method:'wallet_addEthereumChain',params:[{
        chainId,chainName:'Genlayer Studio Network',
        nativeCurrency:{name:'GEN Token',symbol:'GEN',decimals:18},
        rpcUrls:['https://studio.genlayer.com/api'],
        blockExplorerUrls:['https://explorer-studio.genlayer.com'],
      }]});
      if(BigInt(await provider.request({method:'eth_chainId'}))!==61999n)
        await provider.request({method:'wallet_switchEthereumChain',params:[{chainId}]});
    }
  }
  if(BigInt(await provider.request({method:'eth_chainId'}))!==61999n)
    throw Error('Wallet did not select Studionet 61999.');
}
export function checkFinal(tx, hash, owner, address) {
  if (tx.statusName !== 'FINALIZED' || tx.lifecycle?.state !== 'finalized' || tx.lifecycle?.outcome !== 'accepted' || tx.txExecutionResultName !== 'FINISHED_WITH_RETURN') throw Error('Execution has not finalized successfully.');
  if ((tx.hash || tx.txId)?.toLowerCase() !== hash.toLowerCase() || (tx.from_address || tx.sender)?.toLowerCase() !== owner.toLowerCase() || (tx.to_address || tx.recipient)?.toLowerCase() !== address.toLowerCase()) throw Error('Transaction identity mismatch.');
  let leaders = tx.consensus_data?.leader_receipt?.filter(x => x.mode === 'leader') || [];
  if (tx.last_leader) leaders = leaders.filter(x => x.node_config.address.toLowerCase() === tx.last_leader.toLowerCase());
  if (leaders.length !== 1 || leaders[0].execution_result !== 'SUCCESS') throw Error('Successful leader receipt missing.');
  const result = leaders[0].result;
  if (result?.status === 'return') return Uint8Array.from(result.payload.raw);
  const bytes = Uint8Array.from(atob(result), c => c.charCodeAt(0));
  if (bytes[0] !== 0) throw Error('Execution returned an error.');
  return bytes.slice(1);
}
export async function checkRecord(record, id, {account, address, method, args} = {}) {
  if (!record) throw Error('Record missing.');
  if (id.startsWith('crc_')) {
    if (id !== 'crc_' + await sha(canonical(record)) || record.schema !== 'contributionreview.v1' || record.contract.toLowerCase() !== address.toLowerCase() || record.chain_id !== 61999) throw Error('Call commitment mismatch.');
    if (method === 'create_call' && (record.organizer !== account.toLowerCase() || record.title !== args[0].trim() || canonical(record.rubric) !== canonical(JSON.parse(args[1]).map(x => x.trim())) || record.closes_at !== Number(args[2]) || record.appeal_seconds !== Number(args[3]) || record.nonce !== args[4].trim())) throw Error('Created call does not match transaction.');
  } else if (id.startsWith('cre_')) {
    if (record.id !== id || id !== 'cre_' + await sha(canonical({call_id: record.call_id, author: record.author})) || record.body_sha256 !== await sha(record.body)) throw Error('Entry commitment mismatch.');
    if (method === 'submit_entry' && (record.call_id !== args[0] || record.author !== account.toLowerCase() || record.body !== args[1].trim())) throw Error('Submitted entry does not match transaction.');
    if (['appeal', 'finalize'].includes(method) && id !== args[0]) throw Error('Wrong entry returned.');
    if (method === 'appeal' && record.appeal !== args[1].trim()) throw Error('Wrong appeal stored.');
    if (method === 'finalize' && !['finalized', 'unresolved'].includes(record.status)) throw Error('Entry not finalized.');
  } else if (id.startsWith('crr_')) {
    if (id !== 'crr_' + await sha(canonical(record)) || record.statement_sha256 !== await sha(canonical(record.statement)) || record.entry_id !== record.statement.entry_id) throw Error('Review commitment mismatch.');
    if (method === 'assess' && record.entry_id !== args[0]) throw Error('Wrong assessment returned.');
  } else throw Error('Unexpected returned ID.');
  return record;
}
