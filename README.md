# ContributionReview Desk

Live interface: https://klopp78.github.io/contributionreview-desk-genlayer/

Studionet 61999 contract: `0xF130E95Fa669Db5dF145f5e3892a523402Bf97E7`.
Deployment is finalized and its complete Explorer source matches contract commit
`b016e48662da0bfeedbe7c146e8f55858251a17d` after CRLF normalization.
The complete six-transaction synthetic lifecycle has been verified, including a
browser/OKX finalization by a different wallet. This is not evidence of adoption.

This prototype reviews submitted text against a rubric fixed by the organizer
before submission. Each wallet may submit once per call. Author and organizer
can request an assessment; the author may appeal once during the review window.
A reassessment preserves the original review. Stalled appeals become unresolved
after a bounded timeout, rather than being silently accepted.

The GenLayer contract persists submitted text and canonical SHA-256 commitments.
Validators independently assess the same immutable material. They independently
classify each criterion, then validate every proposed
excerpt and reason against the immutable text. Classification disagreement or
unsupported reasoning rejects the result, without requiring identical prose.

## Limits

Only submitted text is assessed. This does not verify external facts, plagiarism,
real-world identity, user adoption, software execution, payments, or originality.
It is not an integration with RocX, Primus, or Internet Court. Do not put secrets
or personal data in public submissions. There are no payments or token rewards.

## Tests

Python 3.12 on Linux:

```
pip install -r requirements-test.txt
python -m pytest tests -q
```

The tests execute the actual contract through official GenLayer Direct Mode with
mocked model responses. Passing these tests is not proof of live consensus or
GenVM compatibility. GitHub Actions runs the same suite on Ubuntu.

Client checks: `npm test`. Install pinned SDK dependencies with `npm ci`.
Public, read-only chain inspection: `npm run live:read -- get_version` or
`npm run live:read -- tx <transaction-hash>`. These commands never create a
signer or accept a private key.

## Verified Demo

Open Review on the live site and load:

`cre_c4fac77f1a364f0cc10ead10d47f21b9c6cdd1efafa4f5a303653c07d769f041`

The record is `finalized`, both review rounds remain visible, and `final_review`
points to the second round. The organizer/author used the Studio account; a
different, wallet-connected browser account performed permissionless finalization.
All six transactions finalized with successful execution and zero user value.

Public evidence: [workflow](deployments/workflow.json),
[full verified records](deployments/live-proof.json), and
[deployed-source comparison](deployments/source-verification.json).

To reproduce without a signer or any spending:

```text
npm ci
node scripts/verify-source.mjs
node scripts/verify-workflow.mjs
```

For a new workflow, select a wallet, use Switch network for Studionet 61999,
then Connect wallet. Create a call whose deadline is at least ten minutes ahead,
submit text, assess as author/organizer, appeal once, reassess, and finalize.
Wallet prompts require the user's confirmation. A timed-out transaction retains
its original hash: use Check finality instead of resending.
