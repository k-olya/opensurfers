#!/usr/bin/env python3
"""Dev server with no-cache headers so module reloads always pick up edits."""
import http.server
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(os.environ.get("PORT", "8734"))

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *a):
        pass

if __name__ == "__main__":
    os.chdir(ROOT)
    http.server.ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()