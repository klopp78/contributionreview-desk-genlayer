import datetime
import json
from pathlib import Path
import pytest
from gltest.direct import VMContext, deploy_contract

ROOT = Path(__file__).resolve().parents[1]
A, B = ["0x" + c * 40 for c in "12"]
NOW = 1796256000


def warp(vm, stamp):
    import genlayer as gl
    date = datetime.datetime.fromtimestamp(stamp, datetime.timezone.utc).isoformat()
    vm.warp(date)
    gl.message.datetime = date


@pytest.fixture
def env():
    vm = VMContext()
    with vm.activate():
        c = deploy_contract(ROOT / "contracts/contribution_review.py", vm)
        from genlayer import Address
        vm.sender = Address(A)
        warp(vm, NOW)
        yield vm, c


def entry(env):
    vm, c = env
    cid = c.create_call("Technical writing", '["Explain the evidence limitations"]', NOW + 3600, 600, "test-1")
    eid = c.submit_entry(cid, "The evidence cannot certify real-world identity.")
    return cid, eid


def mock(vm):
    finding = {"findings": [{"index": 0, "verdict": "met", "quote": "cannot certify real-world identity", "reason": "States the identity limitation."}]}
    vm.mock_llm("^CONTRIBUTION_REVIEW\\n", json.dumps(json.dumps(finding)))
    vm.mock_llm("CONTRIBUTION_REVIEW_VALIDATE", json.dumps('{"valid":true}'))


def test_lifecycle(env):
    vm, c = env
    _, eid = entry(env)
    mock(vm)
    rid = c.assess(eid)
    assert vm.run_validator() is True
    assert json.loads(c.get_review(rid))["entry_id"] == eid
    with pytest.raises(Exception, match="finalization_unavailable"):
        c.finalize(eid)
    warp(vm, NOW + 600)
    c.finalize(eid)
    assert json.loads(c.get_entry(eid))["final_review"] == rid


def test_appeal_and_timeout(env):
    vm, c = env
    _, eid = entry(env)
    mock(vm)
    c.assess(eid)
    c.appeal(eid, "Please reconsider the scope of the evidence limitation.")
    warp(vm, NOW + 87000)
    c.finalize(eid)
    assert json.loads(c.get_entry(eid))["status"] == "unresolved"


def test_duplicate(env):
    _, c = env
    cid, _ = entry(env)
    with pytest.raises(Exception, match="one_entry_per_wallet"):
        c.submit_entry(cid, "Another submission")


def test_unauthorized(env):
    from genlayer import Address
    vm, c = env
    _, eid = entry(env)
    vm.sender = Address(B)
    with pytest.raises(Exception, match="author_or_organizer_only"):
        c.assess(eid)
    with pytest.raises(Exception, match="author_only"):
        c.appeal(eid, "An outsider appeal")


def test_reassessment_preserves_history(env):
    vm, c = env
    _, eid = entry(env)
    mock(vm)
    first = c.assess(eid)
    original = c.get_review(first)
    c.appeal(eid, "Reconsider the stated limitation.")
    second = c.assess(eid)
    assert vm.run_validator() is True
    assert second != first
    c.finalize(eid)
    record = json.loads(c.get_entry(eid))
    assert record["reviews"] == [first, second]
    assert record["final_review"] == second
    assert c.get_review(first) == original
    with pytest.raises(Exception, match="appeal_unavailable"):
        c.appeal(eid, "Again")
    with pytest.raises(Exception, match="not_reviewable"):
        c.assess(eid)


def test_expired_reassessment_denied(env):
    vm, c = env
    _, eid = entry(env)
    mock(vm)
    c.assess(eid)
    c.appeal(eid, "Please review again.")
    warp(vm, NOW + 87000)
    with pytest.raises(Exception, match="resolution_deadline_passed"):
        c.assess(eid)
    c.finalize(eid)


@pytest.mark.parametrize("rubric", ['["same", " same "]', '[["nested"]]', '[true]', '[]'])
def test_invalid_rubric(env, rubric):
    _, c = env
    with pytest.raises(Exception):
        c.create_call("Invalid", rubric, NOW + 3600, 600, "bad")


def test_deadlines_and_pagination(env):
    vm, c = env
    cid, eid = entry(env)
    assert json.loads(c.list_calls(0, 1)) == [cid]
    assert json.loads(c.list_entries(0, 1)) == [eid]
    assert json.loads(c.list_entries(1, 1)) == []
    with pytest.raises(Exception, match="invalid_page"):
        c.list_calls(0, 51)
    from genlayer import Address
    vm.sender = Address(B)
    warp(vm, NOW + 3600)
    with pytest.raises(Exception, match="submissions_closed"):
        c.submit_entry(cid, "Late text")


def test_validator_rejects_forged_findings(env):
    vm, c = env
    _, eid = entry(env)
    mock(vm)
    c.assess(eid)
    assert vm.run_validator(leader_result='{"findings":[]}') is False
    bad = {"findings": [{"index": 0, "verdict": "met", "quote": "invented quote", "reason": "Invented"}]}
    assert vm.run_validator(leader_result=json.dumps(bad)) is False
    bad["findings"][0]["quote"] = "cannot certify real-world identity"
    bad["findings"][0]["verdict"] = "not_met"
    assert vm.run_validator(leader_result=json.dumps(bad)) is False


def test_validator_rejects_unsupported_rationale(env):
    vm, c = env
    _, eid = entry(env)
    mock(vm)
    c.assess(eid)
    vm.clear_mocks()
    finding = {"findings": [{"index": 0, "verdict": "met", "quote": "cannot certify real-world identity", "reason": "States the identity limitation."}]}
    vm.mock_llm("^CONTRIBUTION_REVIEW\\n", json.dumps(json.dumps(finding)))
    vm.mock_llm("CONTRIBUTION_REVIEW_VALIDATE", json.dumps('{"valid":false}'))
    assert vm.run_validator() is False
