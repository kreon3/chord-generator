"""Checks app/static/dev-stats.json, which feeds the "Built with Claude" stats bar.

Run:  python3 -m unittest discover -s tests -v
"""
import json
import sys
import threading
import unittest
import urllib.request
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STATS = ROOT / "app" / "static" / "dev-stats.json"
TOKEN_KINDS = ("input", "cacheWrite", "cacheRead", "output")

sys.path.insert(0, str(ROOT / "app"))
import server  # noqa: E402


class DevStatsFileTest(unittest.TestCase):
    def setUp(self):
        self.data = json.loads(STATS.read_text(encoding="utf-8"))

    def test_has_sessions(self):
        self.assertIsInstance(self.data.get("sessions"), list)
        self.assertGreater(len(self.data["sessions"]), 0)

    def test_each_session_is_well_formed(self):
        for i, s in enumerate(self.data["sessions"]):
            with self.subTest(session=i):
                self.assertIsInstance(s.get("summary"), str)
                self.assertIsInstance(s.get("requests"), int)
                self.assertGreaterEqual(s["requests"], 0)
                for kind in TOKEN_KINDS:
                    self.assertIsInstance(s["tokens"].get(kind), int, kind)
                    self.assertGreaterEqual(s["tokens"][kind], 0, kind)
                datetime.fromisoformat(s["updated"])  # must parse
                datetime.fromisoformat(s["started"])

    def test_snapshots_are_consistent(self):
        now = datetime.now().astimezone()
        for i, sess in enumerate(self.data["sessions"]):
            snaps = sess.get("snapshots", [])
            with self.subTest(session=i):
                self.assertGreater(len(snaps), 0, "each session needs at least one snapshot")
                started = datetime.fromisoformat(sess["started"])
                prev_time, prev = started, {"requests": 0, "tokens": {k: 0 for k in TOKEN_KINDS}}
                for snap in snaps:
                    t = datetime.fromisoformat(snap["time"])
                    self.assertGreaterEqual(t, prev_time, "snapshots must be in time order")
                    self.assertLessEqual(t, now, "snapshot time is in the future")
                    self.assertIsInstance(snap.get("label"), str)
                    self.assertGreaterEqual(snap["requests"], prev["requests"], "running totals only go up")
                    for kind in TOKEN_KINDS:
                        self.assertGreaterEqual(snap["tokens"][kind], prev["tokens"][kind], kind)
                    prev_time, prev = t, snap
                # the bar's totals are the latest snapshot
                self.assertEqual(sess["requests"], snaps[-1]["requests"])
                self.assertEqual(sess["tokens"], snaps[-1]["tokens"])
                self.assertEqual(sess["updated"], snaps[-1]["time"])

    def test_page_reads_it(self):
        html = (ROOT / "app" / "static" / "index.html").read_text(encoding="utf-8")
        self.assertIn("fetch('dev-stats.json'", html)
        self.assertIn('id="devStats"', html)


class DevStatsServedTest(unittest.TestCase):
    def test_served_as_json(self):
        srv = server.make_server("127.0.0.1", 0)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        try:
            url = f"http://127.0.0.1:{srv.server_address[1]}/dev-stats.json"
            with urllib.request.urlopen(url, timeout=5) as r:
                self.assertEqual(r.status, 200)
                self.assertTrue(r.headers["Content-Type"].startswith("application/json"))
                json.loads(r.read())
        finally:
            srv.shutdown()
            srv.server_close()


if __name__ == "__main__":
    unittest.main()
