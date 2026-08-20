#!/usr/bin/env python3
"""Static server for local review, with caching turned off.

`python -m http.server` sends no Cache-Control at all, so Safari is free to
hold on to a response indefinitely — and it does. The symptom is nasty: the
page keeps rendering a stale index.html that still points at the previous
asset URLs, so edits look like they silently did nothing. bust.py stamps the
assets referenced *inside* the HTML, but nothing could bust the HTML itself.

Sending no-store on every response fixes the whole class of problem, so an
ordinary reload is always enough.

    python3 serve.py [port]        # default 8765
"""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, must-revalidate')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()

    def send_head(self):
        # SimpleHTTPRequestHandler answers 304 to a conditional request, which
        # hands the browser back its own stale copy — the exact failure this
        # server exists to prevent, and worse than plain caching because the
        # request visibly succeeds. Drop the validators so every reply is a
        # full 200 with the current bytes.
        del self.headers['If-Modified-Since']
        del self.headers['If-None-Match']
        return super().send_head()



if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    handler = partial(NoCacheHandler, directory='.')
    print('serving %s on http://localhost:%d (no-store)' % ('.', port))
    ThreadingHTTPServer(('', port), handler).serve_forever()
