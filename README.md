# ContributionReview Desk

Live interface: https://klopp78.github.io/contributionreview-desk-genlayer/

Studionet 61999 contract: `0xF130E95Fa669Db5dF145f5e3892a523402Bf97E7`.
Deployment is finalized and its complete Explorer source matches contract commit
`b016e48662da0bfeedbe7c146e8f55858251a17d` after CRLF normalization.
Live lifecycle verification is in progress; do not treat this as verified adoption.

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
