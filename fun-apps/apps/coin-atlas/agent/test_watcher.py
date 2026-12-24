"""python3 -m unittest discover -s agent   (from apps/coin-atlas). No network, no model."""
import base64, io, json, threading, unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlparse

import requests
from PIL import Image

import watcher as w

GOOD = {"kind": "coin", "name": "2 Kroner", "issuer_code": "NO", "issuer_name": "Norway", "year": "1957", "weight_g": 7,
        "value_low_usd": 1.5, "value_high_usd": None, "confidence": 0.9, "alternatives": [], "status": "sneaky"}


def photo(side="front"):
    b = io.BytesIO()
    Image.new("RGB", (60, 40), "gray").save(b, "JPEG")
    return {"side": side, "url": "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode()}


def entry(status="review", agent="waiting", photos=None):
    return {"status": status, "agent": {"status": agent}, "guess": None, "country": "", "items": [{"id": "a", "photos": photos or [photo()]}]}


class Fake(BaseHTTPRequestHandler):
    """Enough of Firestore's REST API: the waiting query, and masked updates with an updateTime precondition."""
    docs, version = {}, {}

    def reply(self, code, body):
        self.send_response(code); self.end_headers(); self.wfile.write(json.dumps(body).encode())

    def body(self):
        return json.loads(self.rfile.read(int(self.headers["Content-Length"])))

    def do_POST(self):
        self.body()
        self.reply(200, [{"readTime": "x"}] + [
            {"document": {"name": n, "updateTime": self.version[n], "fields": w.enc(d)["mapValue"]["fields"]}}
            for n, d in self.docs.items() if (d.get("agent") or {}).get("status") == "waiting"])

    def do_PATCH(self):
        u = urlparse(self.path); q = parse_qs(u.query); name = u.path.lstrip("/")
        fields = w.dec({"mapValue": self.body()})
        if self.version.get(name) != q["currentDocument.updateTime"][0]:
            return self.reply(400, {"error": {"status": "FAILED_PRECONDITION"}})
        for k in q["updateMask.fieldPaths"]:
            self.docs[name][k] = fields[k]
        self.version[name] += "+"
        self.reply(200, {})

    def log_message(self, *a): pass


class WatcherTest(unittest.TestCase):
    def setUp(self):
        self.srv = HTTPServer(("127.0.0.1", 0), Fake)
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.db = w.Firestore(requests.Session(), "test", f"http://127.0.0.1:{self.srv.server_port}")
        Fake.docs, Fake.version = {}, {}
        w.log.disabled = True

    def tearDown(self):
        self.srv.shutdown(); self.srv.server_close()

    def add(self, e, name="projects/p/e1"):
        Fake.docs[name], Fake.version[name] = e, "v1"
        return name

    def run_one(self, reply):
        return w.handle(self.db, *self.db.waiting()[0], ask=reply, pause=0)

    def test_writes_only_guess_and_agent(self):
        before = entry(photos=[photo(), photo("back")]); n = self.add(json.loads(json.dumps(before)))
        self.assertTrue(self.run_one(lambda p, i: "warning line\n" + json.dumps(GOOD) + "\nsession_id: x"))
        after = Fake.docs[n]
        self.assertEqual(after["agent"], {"status": "done"})
        self.assertEqual(after["guess"], {k: v for k, v in GOOD.items() if k != "status"})
        self.assertEqual({k: after[k] for k in ("status", "items", "country")}, {k: before[k] for k in ("status", "items", "country")})
        self.assertEqual(self.db.waiting(), [])

    def test_ignores_confirmed_entries(self):
        self.add(entry(status="confirmed"))
        self.assertEqual(self.db.waiting(), [])

    def test_retake_during_identification_is_not_overwritten(self):
        n = self.add(entry())
        def slow(p, i):
            Fake.version[n] = "v2"
            return json.dumps(GOOD)
        self.assertFalse(self.run_one(slow))
        self.assertIsNone(Fake.docs[n]["guess"])

    def test_retries_then_fails_politely(self):
        n = self.add(entry()); calls = []
        self.run_one(lambda p, i: calls.append(1) or "no idea")
        self.assertEqual(len(calls), w.TRIES)
        self.assertEqual(Fake.docs[n]["agent"]["status"], "failed")
        self.assertIsNone(Fake.docs[n]["guess"])

    def test_not_a_coin_is_reported_once(self):
        n = self.add(entry()); calls = []
        self.run_one(lambda p, i: calls.append(1) or '{"error": "This looks like a button."}')
        self.assertEqual((len(calls), Fake.docs[n]["agent"]["error"]), (1, "This looks like a button."))

    def test_refuses_other_hosts(self):
        for url in ("http://127.0.0.1/x", "https://evil.example/x.jpg", "file:///etc/passwd", "https://firebasestorage.googleapis.com@evil.example/x"):
            with self.assertRaises(w.Unreadable):
                w.load_photo(url)

    def test_prompt_comes_from_the_app(self):
        s = w.instructions()
        self.assertIn("yugoslavia (Yugoslavia, 1918–2003)", s)
        self.assertNotIn("${", s)

    def test_rejects_bad_confidence(self):
        for c in (None, "high", 90, True):
            with self.assertRaises(ValueError):
                w.parse(json.dumps({**GOOD, "confidence": c}))


if __name__ == "__main__":
    unittest.main()
