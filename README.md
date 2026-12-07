# ContributionReview Desk

Work in progress. Browser interface is implemented; no live deployment is configured yet.

This prototype reviews submitted text against a rubric fixed by the organizer
before submission. Each wallet may submit once per call. Author and organizer
can request an assessment; the author may appeal once during the review window.
A reassessment preserves the original review. Stalled appeals become unresolved
after a bounded timeout, rather than being silently accepted.

The GenLayer contract persists submitted text and canonical SHA-256 commitments.
Validators independently assess the same immutable material. The current
validators independently classify each criterion, then validate every proposed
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
