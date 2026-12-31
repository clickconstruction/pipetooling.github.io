"""Run with python3 -B -m unittest discover -s scripts/astra. Never calls the network or real Codex."""
import base64
import fcntl
import hashlib
import json
import os
from pathlib import Path
import plistlib
import shutil
import tempfile
import subprocess
import unittest
from unittest.mock import Mock, patch
import uuid

import rounds


class AdviceTest(unittest.TestCase):
    def test_both_passes_request_an_explanation_and_leave_the_decision_open(self):
        for prompt in (rounds.PROMPT, rounds.TAKEOFF):
            self.assertIn("Recommend A (Medium)", prompt)
            self.assertIn("Option B -", prompt)
            self.assertIn("Never choose on the estimator's behalf", prompt)
        question = ("What should we carry?\nRecommend B (Low) - The drain detail is missing."
                    "\nOption A - Use an allowance.\nOption B - Request the missing detail.")
        self.assertEqual(rounds.validate({"kind": "question", "question": question}, 1)["question"], question)


def uid():
    return str(uuid.uuid4())


def sample_pdf():
    # One blank sheet for a real Poppler render without customer data.
    pdf = b"%PDF-1.4\n"
    offsets = []
    for n, body in enumerate(["/Type /Catalog /Pages 2 0 R", "/Type /Pages /Count 1 /Kids [3 0 R]",
                              "/Type /Page /Parent 2 0 R /MediaBox [0 0 72 36] /Resources <<>>"], 1):
        offsets.append(len(pdf))
        pdf += f"{n} 0 obj\n<<{body}>>\nendobj\n".encode()
    start = len(pdf)
    pdf += b"xref\n0 4\n0000000000 65535 f \n"
    for offset in offsets:
        pdf += f"{offset:010d} 00000 n \n".encode()
    return pdf + f"trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n{start}\n%%EOF\n".encode()


PDF = sample_pdf()
DRAFT = {"kind": "draft", "lines": [{"name": "Lav", "source": "P1 west", "page": 1, "count": 2}],
         "assumptions": "New only", "exclusions": "Alternates", "uncertainty": "Check labels"}


class EstimatorNotes(unittest.TestCase):
    def test_both_passes_request_cited_uncertainty(self):
        for prompt in (rounds.PROMPT, rounds.TAKEOFF):
            self.assertIn("both sheet IDs", prompt)
            self.assertIn("impact fees", prompt)
            self.assertIn("only when explicitly stated", prompt)


class QuestionFocus(unittest.TestCase):
    def test_both_passes_and_safe_fallback(self):
        for schema in (rounds.SCHEMA, rounds.BID_SCHEMA):
            self.assertIn("focus", schema["required"])
        pin = dict(page=1, sheet="P1", phrase="drain", role="drawing", x=100, y=300, w=30, h=50)
        note = dict(pin, page=2, sheet="PP3", role="note", phrase="note 4")
        q = dict(kind="question", question="Include drain on P1 per PP3 note 4?")
        bad = [dict(pin, **change) for change in [dict(x=-1), dict(h=701), dict(y=True), dict(page=3),
               dict(phrase="not cited"), dict(sheet="P2"), dict(role="assumed")]]
        self.assertEqual(rounds.validate(dict(q, focus=bad), 2), q)
        for result in (rounds.validate(dict(q, focus=[dict(pin, url="drop"), note]), 2),
                       rounds.prepare_bid(dict(q, focus=[pin, note]), {"pages": 2}, 0)):
            self.assertEqual(result["focus"], [pin, note])
        self.assertNotIn("focus", rounds.validate(dict(DRAFT, focus=[pin]), 1))


class CountSources(unittest.TestCase):
    def test_priorities_belong_to_valid_findings(self):
        check = dict(discrepancy="Select model", cost="Ordinary confirmation",
                     priority=dict(discrepancy="resolve", cost="talk", missing="cost", total=8))
        self.assertEqual(rounds.plan_check(check)["priority"], {"discrepancy": "resolve", "cost": "talk"})
        self.assertEqual(rounds.plan_check(dict(missing="See P1", priority=dict(missing="bogus"))), {"missing": "See P1"})
        for prompt in (rounds.PROMPT, rounds.TAKEOFF):
            self.assertIn("planCheck.priority", prompt)

    def test_plan_check_is_advisory_and_stays_on_its_fixture(self):
        for schema, key in [(rounds.SCHEMA, "lines"), (rounds.BID_SCHEMA, "items")]:
            self.assertIn("planCheck", schema["properties"][key]["items"]["required"])
        finding = {"discrepancy": "P1 two sinks, P2 three", "missing": "Check L1 size"}
        check = dict(finding, rate=5, comparison="X" * 241, cost=99)
        saved = rounds.validate(dict(DRAFT, lines=[dict(DRAFT["lines"][0], planCheck=check)]), 2)
        self.assertEqual(saved["lines"][0]["planCheck"], finding)
        evidence = rounds.bid_evidence(saved, {"entries": ["Lav", rounds.TRAVEL], "miles": 10}, 2)
        self.assertEqual(evidence["fixtures"][0]["planCheck"], finding)
        item = dict(ref=1, section="fixture", page=1, qty=2, hours=1, book=1,
                    planCheck={"cost": " Verify L1 carrier in P2. ", "missing": "", "amount": 5})
        extras = dict(item, ref=0, section="other")
        priced = rounds.prepare_bid(dict(kind="estimate", sheets=["P1","P2"], items=[extras,item]), evidence, 10)
        self.assertNotIn("planCheck", priced["items"][0])
        self.assertEqual(priced["items"][1]["planCheck"], {"cost": "Verify L1 carrier in P2."})

    def test_separate_geometry_survives_pricing_and_bad_plot_is_ignored(self):
        row = dict(ref=0, section="other", page=1, qty=2, hours=1, book=1, plot="1:12,35 18,29")
        ev = {"pages": 1, "book": {"1": "Drain"}, "fixtures": []}
        value = dict(kind="estimate", scales="1:0,50,10,50,5", sheets=["P1"],
                     items=[row, dict(row, plot="<script>")])
        sealed = rounds.prepare_bid(value, ev, 0)
        self.assertEqual(sealed["scales"], "1:0,50,10,50,5")
        self.assertEqual(sealed["items"][0]["plot"], "1:12,35 18,29")
        self.assertNotIn("plot", sealed["items"][1])
        self.assertEqual(sealed["items"][1]["qty"], 2)

    def test_large_drafts_keep_issues_before_optional_summaries(self):
        check = dict(comparison="A" * 230, cost="Verify carrier")
        rows = [dict(DRAFT["lines"][0], source="S" * 150, planCheck=check) for _ in range(140)]
        result = rounds.validate(dict(DRAFT, lines=rows), 2)
        self.assertLessEqual(len(json.dumps(result).encode()), 62000)
        self.assertTrue(all(row["planCheck"]["cost"] == "Verify carrier" for row in rows))
        self.assertNotIn("comparison", rows[-1]["planCheck"])

    def test_pages_and_roles_stay_with_quantity(self):
        desc = dict(role="description", page=2, source="P6 L1")
        detail = dict(role="installation", page=2, source="P6 detail 1")
        links = [dict(desc, url="discard"), desc, detail, dict(desc, page=True),
                 dict(desc, page=3), dict(desc, role="quantity"), None, dict(desc, source=" ")]
        draft = rounds.validate(dict(DRAFT, lines=[dict(DRAFT["lines"][0], links=links)]), 2)
        self.assertEqual(draft["pages"], 2)
        self.assertEqual(draft["lines"][0]["links"], [desc, detail])
        self.assertEqual(draft["lines"][0]["page"], 1)

    def test_pricing_adds_missing_roles_only(self):
        desc = dict(role="description", page=2, source="P6 L1")
        detail = dict(role="installation", page=3, source="P7 detail 1")
        draft = dict(DRAFT, lines=[dict(DRAFT["lines"][0], links=[desc])])
        evidence = rounds.bid_evidence(draft, {"entries": ["Lav", rounds.TRAVEL], "miles": 10}, 3)
        row = dict(ref=1, section="fixture", page=1, qty=2, hours=2, book=1,
                   links=[dict(desc, page=1), detail])
        result = rounds.prepare_bid(dict(kind="estimate", sheets=["P1","P6","P7"], items=[row]), evidence, 10)
        self.assertEqual(result["items"][0]["links"], [detail])


class Runner(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.thread = uid()
        self.ticket = dict(state="claimed", run=uid(), event=uid(), lease=uid(),
                           seal=1, digest=None)
        self.ops = []
        self.launch = Mock(return_value=(self.thread, DRAFT))
        self.login = Mock(return_value=True)
        self.pulse = "active"
        self.lost = 0

    def edge(self, op, **data):
        self.ops.append((op, data))
        if op == "claim":
            return self.ticket
        self.assertEqual(data["event"], self.ticket["event"])
        if op == "inputs":
            return {"state": "inputs", "names": ["Lav"], "pdf": base64.b64encode(PDF).decode()}
        if op == "pulse":
            return {"state": self.pulse}
        if op == "finish" and self.lost:
            self.lost -= 1
            raise TimeoutError()
        return {"state": "saved", "event": data["event"]}

    def once(self):
        return rounds.run_once(self.edge, self.root, "fake", "fake", login=self.login,
                               model=self.launch, raster=lambda *_: ["one.png"])

    def resume(self):
        self.ticket.update(digest=hashlib.sha256(PDF).hexdigest())

    def test_isolated_second_look(self):
        self.resume()
        ask = dict(question="Include tank on P1?", sheet="P1", prompt="Is this existing?")
        self.ticket.update(clarification=ask, counts=DRAFT)
        self.launch.return_value = (uid(), dict(verdict="withdrawn", reply="P1 says existing.", lines=[1]))
        self.lost = 1
        self.assertEqual(self.once(), "saved")
        self.launch.assert_called_once()
        self.assertIsNone(self.launch.call_args.args[2])
        self.assertEqual(self.launch.call_args.args[4], {"clarification": ask})
        self.assertEqual(self.ops[-1][1]["result"], dict(kind="clarification", verdict="withdrawn", reply="P1 says existing."))
        self.assertEqual(self.ops[-1], self.ops[-2])

    def test_second_look_rejects_change_or_draft(self):
        self.ticket.update(clarification={}, digest="wrong")
        self.assertEqual(self.once(), "held")
        self.launch.assert_not_called()
        self.ticket.update(digest=hashlib.sha256(PDF).hexdigest())
        self.assertEqual(self.once(), "held")
        for bad in [dict(verdict="approved", reply="ok"), dict(verdict="explained", reply=" ")]:
            with self.assertRaises(rounds.Hold):
                rounds.clarification_reply(bad)

    def test_full_bid_uses_own_checkpoint_and_fresh_turn(self):
        self.ticket.update(full=True,digest=hashlib.sha256(PDF).hexdigest(),counts=DRAFT)
        def bridge(op, **data):
            reply=self.edge(op,**data)
            if op == 'inputs':
                reply['names']={'entries':['Lav',rounds.TRAVEL],'miles':22,'labor':{'Lav':2}}
            return reply
        self.launch.return_value=(self.thread,{'kind':'estimate','sheets':['P1 fixture scope'],
            'items':[{'ref':1,'section':'fixture','page':1,'book':1,'hours':4,'qty':2}]})
        self.assertEqual(rounds.run_once(bridge,self.root,'fake','fake',login=self.login,
                         model=self.launch,raster=lambda *_:['one.png']),'saved')
        self.assertEqual(self.ops[-1][1]['result']['items'][0]['entry'],'Lav')
        self.assertEqual([d['step'] for op,d in self.ops if op=='pulse'],['reading','takeoff','pricing'])
        self.assertIsNone(self.launch.call_args.args[2])
        self.assertNotIn('rate',self.launch.call_args.args[4]['fixtures'][0])

    def test_reject_partial_bid(self):
        ev=rounds.bid_evidence(DRAFT,{'entries':['Lav',rounds.TRAVEL],'miles':10},1)
        row={'ref':1,'section':'fixture','page':1,'book':1,'hours':4,'qty':2}
        for items in [[dict(row,book=2)],[dict(row,qty=1)],[dict(row),dict(row)],[],[dict(row,page=2)]]:
            with self.assertRaises(rounds.Hold):
                rounds.prepare_bid({'kind':'estimate','sheets':['P1'],'items':items},ev,10)
        with self.assertRaisesRegex(rounds.Hold,'pricing'):
            rounds.bid_evidence(DRAFT,{'entries':['Lav'],'miles':10},1)
        self.assertEqual(rounds.prepare_bid({'kind':'question','question':'Which tier?'},ev,10)['kind'],'question')

    def test_no_idle_cli(self):
        for state in ("idle", "busy", "stopped", "stale"):
            self.ticket["state"] = state
            self.assertEqual(self.once(), state)
        self.login.assert_not_called()
        self.launch.assert_not_called()

    def test_no_fallback_on_auth_failure(self):
        self.login.return_value = False
        self.assertEqual(self.once(), "held")
        self.launch.assert_not_called()
        self.assertEqual(self.ops[-1][1]["reason"], "login")

    def test_lost_receipt_retries_only_commit(self):
        self.lost = 1
        self.assertEqual(self.once(), "saved")
        self.assertEqual(self.ops[-1], self.ops[-2])
        self.launch.assert_called_once()
        self.assertIsNone(self.launch.call_args.args[2])
        self.assertFalse(list(self.root.iterdir()))

    def test_ambiguous_double_loss(self):
        self.lost = 2
        self.assertEqual(self.once(), "unconfirmed")
        self.launch.assert_called_once()
        self.assertNotIn("fail", [x[0] for x in self.ops])

    def test_continue_has_no_thread_or_review(self):
        self.resume()
        self.ticket.update(fable={"total": "SECRET"}, reviews=["SECRET"], choice="SECRET")
        self.assertEqual(self.once(), "saved")
        self.assertIsNone(self.launch.call_args.args[2])
        self.assertEqual(self.launch.call_args.args[4], dict(continuing=True, fixture_names=["Lav"]))
        self.assertEqual(self.ops[-1][1]["result"]["seal"], 1)
        self.assertNotIn("SECRET", str(self.launch.call_args))

    def test_old_claims_and_invalid_pages_fail_closed(self):
        self.resume()
        for key, value in (("history", [{"answer":"other robot 123"}]), ("thread", self.thread), ("seal", None)):
            self.ticket[key] = value
            self.assertEqual(self.once(), "held")
            del self.ticket[key]
        self.launch.assert_not_called()
        self.ticket["seal"] = 1
        self.launch.return_value = (uid(), dict(DRAFT, lines=[dict(DRAFT["lines"][0], page=2)]))
        self.assertEqual(self.once(), "held")
        self.assertNotIn("finish", [x[0] for x in self.ops])

    def test_invalid_row_surfaces_only_field_and_index(self):
        bad = dict(DRAFT["lines"][0], page=42, source="text that must stay local")
        self.launch.return_value = (self.thread, dict(DRAFT, lines=[DRAFT["lines"][0], bad]))
        self.assertEqual(self.once(), "held")
        op, report = self.ops[-1]
        self.assertEqual((op, report["reason"], report["step"]), ("fail", "invalid", "fixture_page:2"))
        self.assertNotIn("local", str(report))
        self.assertNotIn("finish", [name for name, data in self.ops])

    def test_missing_rate_and_mileage_are_distinct(self):
        for book, code in (({"miles": 2}, "travel_rate"), ({"entries": [rounds.TRAVEL]}, "mileage")):
            with self.assertRaises(rounds.Check) as caught:
                rounds.bid_evidence(DRAFT, book, 1)
            self.assertEqual(caught.exception.step, code)

    def test_bad_takeoff_match_reports_only_row(self):
        ev = rounds.bid_evidence(DRAFT, {"entries": ["Lav", rounds.TRAVEL], "miles": 2}, 1)
        for book, qty, code in ((2, 2, "book:1"), (1, 3, "mismatch:1")):
            row = dict(ref=1, book=book, qty=qty, page=1, section="fixture", hours=2)
            with self.assertRaises(rounds.Check) as caught:
                rounds.prepare_bid({"kind": "estimate", "items": [row], "sheets": ["P1"]}, ev, 2)
            self.assertEqual(caught.exception.step, code)

    def test_changed_or_missing_checkpoint(self):
        self.resume()
        self.ticket["digest"] = "changed"
        self.assertEqual(self.once(), "held")
        self.ticket["thread"] = None
        self.assertEqual(self.once(), "held")
        self.launch.assert_not_called()

    def test_heartbeat_loss(self):
        def delayed(op, **data):
            if op == "pulse" and not any(x[0]=="pulse" for x in self.ops):
                self.ops.append((op,data))
                raise TimeoutError()
            return self.edge(op, **data)
        self.assertEqual(rounds.run_once(delayed,self.root,"fake","fake",login=self.login,
            model=self.launch,raster=lambda *_:["p1.png"]),"saved")
        self.launch.assert_called_once()
        self.assertEqual(self.ops[2], self.ops[3])

    def test_heartbeat_outage_is_bounded(self):
        def delayed(op, **data):
            if op == "pulse":
                self.ops.append((op,data))
                raise TimeoutError()
            return self.edge(op, **data)
        self.assertEqual(rounds.run_once(delayed,self.root,"fake","fake",login=self.login,
            model=self.launch,raster=lambda *_:["p1.png"]),"held")
        self.launch.assert_not_called()
        self.assertEqual(sum(x[0]=="pulse" for x in self.ops),2)
        self.assertEqual(self.ops[-1][1]["reason"],"interrupted")

    def test_stop_before_launch(self):
        self.pulse = "lost"
        self.assertEqual(self.once(), "held")
        self.launch.assert_not_called()

    def test_single_flight(self):
        (self.root / "seat").touch(mode=0o600)
        with (self.root / "busy").open("w") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            self.assertEqual(rounds.tick(self.root, "fake", "fake"), "busy")

    def test_offline_setup_does_not_poll_or_replace_a_key(self):
        with patch.object(rounds.sys.stdin, "isatty", return_value=True), \
                patch.object(rounds, "logged_in", return_value=True), \
                patch.object(rounds.getpass, "getpass", return_value="ptt_" + "a" * 64), \
                patch.object(rounds, "Edge") as edge:
            previous = os.umask(0o077)
            try:
                rounds.configure(self.root, "fake")
                self.assertEqual((self.root / "seat").stat().st_mode & 0o777, 0o600)
                with self.assertRaises(FileExistsError):
                    rounds.configure(self.root, "fake")
                edge.assert_not_called()
            finally:
                os.umask(previous)

    def test_plist_and_no_secret_in_subprocess(self):
        agent = plistlib.loads(plistlib.dumps(rounds.agent("/codex", "/poppler")))
        self.assertEqual(agent["StartInterval"], 60)
        self.assertIn("--once", agent["ProgramArguments"])
        with patch.dict(os.environ, OPENAI_API_KEY="dummy", CODEX_API_KEY="dummy", TWIN_TOKEN="dummy"):
            self.assertNotIn("dummy", rounds.cli_env("/fake").values())

    @unittest.skipUnless(shutil.which("pdftoppm"), "Poppler absent")
    def test_render(self):
        images = rounds.render(PDF, self.root, shutil.which("pdftoppm"))
        self.assertEqual(len(images), 1)
        self.assertTrue(images[0].read_bytes().startswith(b"\x89PNG"))

    def stub(self, slow=False):
        path = self.root / "fake"
        path.write_text("#!" + os.sys.executable + "\n" + """
import sys, json, pathlib, time
args = sys.argv
assert '--last' not in args
assert args[args.index('-m')+1] == 'gpt-6.3-astra'
assert args[-1] == '-'
assert 'base-only' in sys.stdin.read() and 'base-only' not in args
assert 'resume' not in args and '--ephemeral' in args and 'project_doc_max_bytes=0' in args
pathlib.Path(args[args.index('-o')+1]).write_text(json.dumps({'kind':'question','question':'Which option?'}))
print(json.dumps({'type':'thread.started','thread_id':'THREAD'}))
time.sleep(DELAY)
print(json.dumps({'type':'turn.completed'}))
""".replace("THREAD", self.thread).replace("DELAY", "5" if slow else "0"))
        path.chmod(0o700)
        return str(path)

    def test_subprocess_cannot_resume(self):
        with self.assertRaises(rounds.Hold):
            rounds.invoke(self.stub(), self.root, self.thread, [], ["base-only"], lambda _: None)
        for thread in (None,):
            session, body = rounds.invoke(self.stub(), self.root, thread, ["p.png"], ["base-only"], lambda _: None)
            self.assertEqual(session, self.thread)
            self.assertEqual(rounds.validate(body, 1)["kind"], "question")

    def test_interrupt_process(self):
        with patch.object(rounds, "PULSE", 0.05), patch.object(rounds, "TIMEOUT", 0.01):
            with self.assertRaisesRegex(rounds.Hold, "timeout"):
                rounds.invoke(self.stub(True), self.root, None, ["p.png"], ["base-only"], lambda _: None)


@unittest.skipUnless(shutil.which("pdftoppm") and shutil.which("pdfinfo"), "Poppler absent")
class Drawings(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base = Path(tmp.name)
        self.pdf = PDF
        self.exe = shutil.which("pdftoppm")
        self.pulse = Mock()

    def test_real_render_renews(self):
        with patch.object(rounds, "PULSE", 0.005):
            files = rounds.render(self.pdf, self.base, self.exe, self.pulse)
        self.assertEqual(len(files), 1)
        self.assertTrue(files[0].read_bytes().startswith(b"\x89PNG"))
        self.pulse.assert_called_with("reading")

    def test_stopped_render(self):
        self.pulse.side_effect = rounds.Hold("lost")
        with patch.object(rounds, "PULSE", 0.001):
            with self.assertRaisesRegex(rounds.Hold, "lost"):
                rounds.render(self.pdf, self.base, self.exe, self.pulse)

    def test_over_limit(self):
        with patch.object(rounds, "PAGES", 0):
            with self.assertRaisesRegex(rounds.Hold, "plans"):
                rounds.render(self.pdf, self.base, self.exe)
        self.assertFalse(list(self.base.glob("*.png")))

    def test_incomplete(self):
        with patch.object(subprocess, "run", return_value=Mock(stdout=b"Pages: 2\n")):
            with self.assertRaisesRegex(rounds.Hold, "plans"):
                rounds.render(self.pdf, self.base, self.exe)

    def test_deadline(self):
        with patch.object(rounds,"PULSE",0.001), patch("rounds.time.monotonic",side_effect=[0,301]):
            with self.assertRaisesRegex(rounds.Hold, "plans"):
                rounds.render(self.pdf, self.base, self.exe, self.pulse)

if __name__ == "__main__":
    unittest.main()
