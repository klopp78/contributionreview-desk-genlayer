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
    vm.mock_llm("CONTRIBUTION_REVIEW", json.dumps(json.dumps(finding)))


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
