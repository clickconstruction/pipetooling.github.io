#!/usr/bin/env python3
"""Read a page in Chrome on the Android emulator, over Chrome's remote debugging port.

docs/ANDROID_EMULATOR.md has the whole recipe. `scripts/android-emulator.sh cdp ...` forwards the port
and calls this file:

    scripts/android-emulator.sh cdp tabs
    scripts/android-emulator.sh cdp eval 'document.title'
    scripts/android-emulator.sh cdp console 8            # listen 8 s
    scripts/android-emulator.sh cdp console 8 --reload   # reload, then listen
    scripts/android-emulator.sh cdp text                 # the page's visible words
    scripts/android-emulator.sh cdp --tab settings eval 'location.pathname'

Standard library only, because the port speaks WebSocket and an older Node has none of its own.
It reads. `eval` runs whatever script it is given, so give it reads. `tabs` prints each address
without its query or fragment, which is where a sign-in token rides. Never pass a sign-in link
or a secret on the command line.
"""
import base64, json, os, socket, struct, sys, time, urllib.request

PORT = int(os.environ.get("CDP_PORT", "9222"))


def tabs():
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{PORT}/json/list", timeout=5) as r:
            return json.load(r)
    except OSError:
        sys.exit("Chrome does not answer on the debugging port. Open a page first, so Chrome is running.")


def page_target(match=None):
    pages = [t for t in tabs() if t["type"] == "page"]
    if match:
        pages = [t for t in pages if match in t["url"]]
    if not pages:
        sys.exit("no page tab found (is Chrome open, and the port forwarded?)")
    if len(pages) > 1:
        # Several tabs match (an `open` can add a tab, and the home-screen app is a page too):
        # take the one on screen, so a read and a tap speak of the same page.
        for t in pages:
            try:
                if evaluate(WS(t["webSocketDebuggerUrl"]), "document.visibilityState") == "visible":
                    return t
            except Exception:
                continue
    return pages[0]


class WS:
    def __init__(self, url):
        path = url.split(f":{PORT}", 1)[1]
        self.s = socket.create_connection(("127.0.0.1", PORT), timeout=10)
        key = base64.b64encode(os.urandom(16)).decode()
        self.s.sendall((
            f"GET {path} HTTP/1.1\r\nHost: 127.0.0.1:{PORT}\r\nUpgrade: websocket\r\n"
            f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n"
        ).encode())
        buf = b""
        while b"\r\n\r\n" not in buf:
            chunk = self.s.recv(4096)
            if not chunk:
                sys.exit("debugging port closed the connection")
            buf += chunk
        if b" 101 " not in buf.split(b"\r\n", 1)[0]:
            sys.exit("handshake refused: " + buf.split(b"\r\n", 1)[0].decode())
        self.buf = buf.split(b"\r\n\r\n", 1)[1]
        self.n = 0

    def _read(self, n):
        while len(self.buf) < n:
            chunk = self.s.recv(65536)
            if not chunk:
                raise ConnectionError("closed")
            self.buf += chunk
        out, self.buf = self.buf[:n], self.buf[n:]
        return out

    def send(self, method, params=None):
        self.n += 1
        data = json.dumps({"id": self.n, "method": method, "params": params or {}}).encode()
        mask = os.urandom(4)
        head = b"\x81"
        if len(data) < 126:
            head += bytes([0x80 | len(data)])
        elif len(data) < 65536:
            head += bytes([0x80 | 126]) + struct.pack(">H", len(data))
        else:
            head += bytes([0x80 | 127]) + struct.pack(">Q", len(data))
        self.s.sendall(head + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))
        return self.n

    def recv(self, timeout=10):
        """One whole message as a dict, or None when the wait runs out."""
        self.s.settimeout(timeout)
        parts = b""
        try:
            while True:
                b1, b2 = self._read(2)
                ln = b2 & 0x7F
                if ln == 126:
                    ln = struct.unpack(">H", self._read(2))[0]
                elif ln == 127:
                    ln = struct.unpack(">Q", self._read(8))[0]
                payload = self._read(ln)
                op = b1 & 0x0F
                if op == 8:
                    raise ConnectionError("closed")
                if op in (9, 10):
                    continue
                parts += payload
                if b1 & 0x80:
                    return json.loads(parts)
        except socket.timeout:
            return None

    def call(self, method, params=None, timeout=15):
        i = self.send(method, params)
        end = time.time() + timeout
        while time.time() < end:
            m = self.recv(max(0.1, end - time.time()))
            if m and m.get("id") == i:
                return m
        sys.exit(f"no answer to {method}")


def evaluate(ws, expr):
    m = ws.call("Runtime.evaluate", {"expression": expr, "returnByValue": True, "awaitPromise": True})
    r = m.get("result", {})
    if "exceptionDetails" in r:
        return "EXCEPTION: " + json.dumps(r["exceptionDetails"].get("exception", {}).get("description", r["exceptionDetails"].get("text")))
    v = r.get("result", {})
    return v.get("value", v.get("description", v.get("type")))


def main():
    a = sys.argv[1:]
    if not a or a[0] in ("-h", "--help"):
        sys.exit(__doc__)
    match = None
    if "--tab" in a:
        i = a.index("--tab"); match = a[i + 1]; del a[i:i + 2]
    if a[0] == "tabs":
        for t in tabs():
            print(t["type"], t["url"].split("?")[0].split("#")[0][:120])
        return
    ws = WS(page_target(match)["webSocketDebuggerUrl"])
    if a[0] == "eval":
        v = evaluate(ws, a[1])
        print(v if isinstance(v, str) else json.dumps(v, indent=1))
    elif a[0] == "text":
        print(evaluate(ws, "document.body.innerText"))
    elif a[0] == "console":
        secs = float(a[1]) if len(a) > 1 and not a[1].startswith("--") else 5
        ws.call("Runtime.enable"); ws.call("Log.enable")
        if "--reload" in a:
            ws.call("Page.enable"); ws.send("Page.reload", {"ignoreCache": False})
        end = time.time() + secs
        seen = 0
        while time.time() < end:
            m = ws.recv(max(0.1, end - time.time()))
            if not m or "method" not in m:
                continue
            p = m["params"]
            if m["method"] == "Runtime.consoleAPICalled":
                words = " ".join(str(x.get("value", x.get("description", x.get("type")))) for x in p["args"])
                print(f"[{p['type']}] {words[:500]}"); seen += 1
            elif m["method"] == "Runtime.exceptionThrown":
                d = p["exceptionDetails"]
                print("[uncaught]", (d.get("exception", {}).get("description") or d.get("text", ""))[:500]); seen += 1
            elif m["method"] == "Log.entryAdded":
                e = p["entry"]
                print(f"[{e['source']}:{e['level']}] {e['text'][:400]} {e.get('url', '')[:120]}"); seen += 1
        print(f"-- {seen} lines in {secs:g} s")
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
