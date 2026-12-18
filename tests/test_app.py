"""End-to-end tests: start the app on a random port and drive it over HTTP.

Run:  python3 -m unittest discover -s tests -v
"""
import json
import sys
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "app"))
import server  # noqa: E402


class AppTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.srv = server.make_server("127.0.0.1", 0)
        cls.base = f"http://127.0.0.1:{cls.srv.server_address[1]}"
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()

    def get(self, path, method="GET"):
        req = urllib.request.Request(self.base + path, method=method)
        try:
            with urllib.request.urlopen(req, timeout=5) as r:
                return r.status, r.headers, r.read()
        except urllib.error.HTTPError as e:
            return e.code, e.headers, e.read()

    def test_health(self):
        status, headers, body = self.get("/health")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body)["status"], "ok")

    def test_home_page_serves_app(self):
        status, headers, body = self.get("/")
        self.assertEqual(status, 200)
        self.assertTrue(headers["Content-Type"].startswith("text/html"))
        self.assertIn(b"<title>Chord Progression Generator</title>", body)
        self.assertIn(b'id="keyInput"', body)
        self.assertIn(b"Music theory engine", body)

    def test_index_html_path_and_head(self):
        self.assertEqual(self.get("/index.html")[0], 200)
        status, headers, body = self.get("/", method="HEAD")
        self.assertEqual(status, 200)
        self.assertEqual(body, b"")
        self.assertGreater(int(headers["Content-Length"]), 1000)

    def test_security_headers(self):
        _, headers, _ = self.get("/")
        self.assertEqual(headers["X-Content-Type-Options"], "nosniff")
        csp = headers["Content-Security-Policy"]
        self.assertIn("https://cdnjs.cloudflare.com", csp)  # Excel export library
        self.assertIn("frame-ancestors 'none'", csp)

    def test_csp_allows_commons_recordings_only_for_media(self):
        _, headers, _ = self.get("/")
        csp = headers["Content-Security-Policy"]
        self.assertIn("media-src 'self' https://upload.wikimedia.org", csp)
        self.assertNotIn("upload.wikimedia.org", csp.split("media-src")[0])

    def test_unknown_path_is_404(self):
        self.assertEqual(self.get("/nope.html")[0], 404)

    def test_cannot_read_files_outside_static(self):
        for path in ("/../server.py", "/%2e%2e/server.py", "/..%2fserver.py",
                     "/static/../../README.md", "/%2e%2e/%2e%2e/.gitignore"):
            with self.subTest(path=path):
                status, _, body = self.get(path)
                self.assertEqual(status, 404)
                self.assertNotIn(b"import", body)

    def test_hidden_files_not_served(self):
        self.assertIsNone(server.resolve_static("/.env"))
        self.assertIsNone(server.resolve_static("/sub/.git/config"))


if __name__ == "__main__":
    unittest.main()
