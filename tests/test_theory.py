"""Runs the JavaScript tests (tests/*.test.js: chord theory and guitar synth) under unittest.

The theory engine is JavaScript inside app/static/index.html, so its tests run in Node.
If Node isn't installed (for example on a bare test server) this test is skipped, not failed.

Run:  python3 -m unittest discover -s tests -v
"""
import shutil
import subprocess
import unittest
from pathlib import Path

JS_TESTS = sorted(str(p) for p in Path(__file__).resolve().parent.glob("*.test.js"))


class TheoryTest(unittest.TestCase):
    def test_every_chord_in_every_key(self):
        node = shutil.which("node")
        if node is None:
            self.skipTest("node not installed - chord theory tests not run")
        result = subprocess.run([node, "--test", *JS_TESTS],
                                capture_output=True, text=True, timeout=120)
        self.assertEqual(result.returncode, 0,
                         "JavaScript tests failed:\n" + result.stdout[-4000:] + result.stderr[-2000:])


if __name__ == "__main__":
    unittest.main()
