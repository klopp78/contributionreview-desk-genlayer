// Read only. Compare the deployed contract against the submitted complete source.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createClient} from 'genlayer-js';
import {studionet} from 'genlayer-js/chains';
import {TransactionHashVariant} from 'genlayer-js/types';
import {sha} from '../docs/client-core.js';
const config=JSON.parse(await readFile(new URL('../docs/deployment.json',import.meta.url)));
const client=createClient({chain:studionet});
const normalize=value=>value.replace(/\r\n/g,'\n').trimEnd();
const submitted=normalize(await readFile(new URL('../contracts/contribution_review.py',import.meta.url),'utf8'));
const deployed=normalize(await client.getContractCode(config.address));
assert.equal(deployed,submitted,'The submitted source does not match the deployed source.');
const version=await client.readContract({address:config.address,functionName:'get_version',args:[],transactionHashVariant:TransactionHashVariant.LATEST_FINAL});
assert.equal(version,config.version);
const proof={checkedAt:new Date().toISOString(),address:config.address,chainId:studionet.id,version,sourceCommit:config.sourceCommit,normalization:'CRLF to LF; trim trailing whitespace only',normalizedSourceSha256:await sha(deployed),normalizedSourceCharacters:deployed.length,sourceMatched:true};
await writeFile(new URL('../deployments/source-verification.json',import.meta.url),JSON.stringify(proof,null,2)+'\n');
console.log(JSON.stringify(proof,null,2));
