"""Serves the chord progression generator, using only the Python standard library.

The app itself is a single page (app/static/index.html) that runs in the browser;
this server delivers it and answers a /health check for the test server.

Run it:  python3 app/server.py          (settings come from environment variables)
"""
import json
import mimetypes
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
HOST = os.environ.get("HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "8001"))  # 8001 so it can run beside the other webapp on 8000
APP_ENV = os.environ.get("APP_ENV", "development")

# Content-Security-Policy: the page loads SheetJS (Excel export) from cdnjs and uses inline script/style.
# connect-src allows https: so a RATINGS_ENDPOINT set in index.html can be reached.
# media-src allows the Songs view's public-domain reference recordings, streamed from Wikimedia Commons.
CSP = (
    "default-src 'self'; "
    "script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; "
    "style-src 'self' 'unsafe-inline'; "
    "connect-src 'self' https:; "
    "img-src 'self' data:; "
    "media-src 'self' https://upload.wikimedia.org; "
    "base-uri 'none'; frame-ancestors 'none'"
)


def resolve_static(url_path):
    """Map a URL path to a file under STATIC_DIR, or return None.

    Refuses anything that would leave STATIC_DIR (e.g. /../server.py) and hidden files.
    """
    rel = unquote(url_path).lstrip("/")
    if rel == "" or rel.endswith("/"):
        rel += "index.html"
    if any(part.startswith(".") for part in Path(rel).parts):
        return None
    target = (STATIC_DIR / rel).resolve()
    if not target.is_relative_to(STATIC_DIR.resolve()) or not target.is_file():
        return None
    return target


class Handler(BaseHTTPRequestHandler):
    server_version = "ChordGenerator"
    sys_version = ""

    def do_GET(self):
        self._handle(send_body=True)

    def do_HEAD(self):
        self._handle(send_body=False)

    def _handle(self, send_body):
        path = urlsplit(self.path).path
        if path == "/health":
            body = json.dumps({"status": "ok", "env": APP_ENV}).encode()
            return self._send(200, body, "application/json", send_body)

        target = resolve_static(path)
        if target is None:
            return self._send(404, b"Not found\n", "text/plain; charset=utf-8", send_body)

        ctype = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/javascript", "application/json"):
            ctype += "; charset=utf-8"
        self._send(200, target.read_bytes(), ctype, send_body)

    def _send(self, status, body, ctype, send_body):
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        if ctype.startswith("text/html"):
            self.send_header("Content-Security-Policy", CSP)
        self.end_headers()
        if send_body:
            self.wfile.write(body)

    def log_message(self, fmt, *args):
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))


def make_server(host=HOST, port=PORT):
    return ThreadingHTTPServer((host, port), Handler)


def main():
    srv = make_server()
    host, port = srv.server_address[:2]
    print(f"Chord generator ({APP_ENV}) running at http://{'localhost' if host in ('127.0.0.1', '0.0.0.0') else host}:{port}", flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        srv.server_close()


if __name__ == "__main__":
    main()
