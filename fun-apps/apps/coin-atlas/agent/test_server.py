"""python3 -m unittest discover -s agent   (from apps/coin-atlas). No network, no model. Needs node for the relay."""
import base64, datetime, io, json, os, socket, subprocess, tempfile, threading, time, unittest
from pathlib import Path
from unittest import mock

import requests
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from google.auth import crypt, jwt
from PIL import Image

import server as s

GOOD = {"kind": "coin", "name": "2 Kroner", "issuer_code": "NO", "issuer_name": "Norway", "year": "1957", "confidence": 0.9, "status": "sneaky"}
ORIGIN = "https://birkleyg.github.io"


def keypair():
    key = rsa.generate_private_key(65537, 2048)
    name, now = x509.Name([]), datetime.datetime.now(datetime.timezone.utc)
    cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key()).serial_number(1)
            .not_valid_before(now - datetime.timedelta(days=1)).not_valid_after(now + datetime.timedelta(days=1)).sign(key, hashes.SHA256()))
    pem = key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.TraditionalOpenSSL, serialization.NoEncryption())
    return crypt.RSASigner.from_string(pem, "k1"), cert.public_bytes(serialization.Encoding.PEM).decode()


SIGNER, CERT = keypair()
STRANGER, _ = keypair()


def token(signer=SIGNER, **over):
    now = int(time.time())
    return jwt.encode(signer, {"iss": f"https://securetoken.google.com/{s.PROJECT}", "aud": s.PROJECT, "sub": "u", "iat": now, "exp": now + 600,
                               "email": "Me@example.com", "email_verified": True, **over}).decode()


def photo(side="front"):
    b = io.BytesIO()
    Image.new("RGB", (60, 40), "gray").save(b, "JPEG")
    return {"side": side, "type": "base64", "media_type": "image/jpeg", "data": base64.b64encode(b.getvalue()).decode()}


class ServerTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        s.log.disabled = True
        cls.dir = tempfile.TemporaryDirectory()
        s.ALLOW = Path(cls.dir.name) / "allow.txt"
        s.ALLOW.write_text("me@example.com\n")
        cls.certs = mock.patch("google.oauth2.id_token._fetch_certs", return_value={"k1": CERT}); cls.certs.start()
        cls.srv = s.Server(("::", 0), s.Handler)
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()
        with socket.socket() as k:
            k.bind(("127.0.0.1", 0)); port = k.getsockname()[1]
        cls.relay = subprocess.Popen(["node", str(Path(__file__).with_name("relay.mjs"))],
                                     env={**os.environ, "PORT": str(port), "TARGET": f"http://[::1]:{cls.srv.server_address[1]}"})
        cls.url = f"http://127.0.0.1:{port}/identify"
        for _ in range(50):
            try:
                requests.get(f"http://127.0.0.1:{port}/health"); break
            except requests.ConnectionError:
                time.sleep(0.1)

    @classmethod
    def tearDownClass(cls):
        cls.relay.terminate(); cls.relay.wait(); cls.srv.shutdown(); cls.srv.server_close(); cls.certs.stop(); cls.dir.cleanup()

    def setUp(self):
        s.used.clear()

    def send(self, auth=None, body=None, origin=ORIGIN, answer=json.dumps(GOOD)):
        with mock.patch.object(s.identify, "__defaults__", (lambda p, i=None: answer,)):
            return requests.post(self.url, json=body or {"task": "identify", "images": [photo(), photo("back")]},
                                 headers={"Origin": origin, "Authorization": "Bearer " + (auth or token())})

    def test_a_signed_in_scan_gets_a_guess(self):
        r = self.send(answer="warning\n" + json.dumps(GOOD) + "\nsession_id: x")
        self.assertEqual((r.status_code, r.json()), (200, {k: v for k, v in GOOD.items() if k != "status"}))
        self.assertEqual(r.headers["Access-Control-Allow-Origin"], ORIGIN)

    def test_who_is_refused(self):
        now = int(time.time())
        for why, bad, status in [("forged", token(STRANGER), 401), ("expired", token(iat=now - 9000, exp=now - 5000), 401), ("other project", token(aud="else"), 401),
                                 ("other issuer", token(iss="https://evil"), 403), ("not listed", token(email="you@example.com"), 403),
                                 ("unverified email", token(email_verified=False), 403), ("nonsense", "abc", 401)]:
            with self.subTest(why):
                self.assertEqual(self.send(bad).status_code, status)
        self.assertFalse(s.used)

    def test_relay_refuses_other_sites_and_paths(self):
        self.assertEqual(self.send(origin="https://evil.example").status_code, 403)
        self.assertEqual(requests.get(self.url.replace("/identify", "/")).status_code, 404)
        self.assertEqual(requests.options(self.url).status_code, 204)

    def test_not_a_coin(self):
        r = self.send(answer='{"error": "This looks like a button."}')
        self.assertEqual((r.status_code, r.json()["error"]), (422, "This looks like a button."))

    def test_daily_limit(self):
        with mock.patch.object(s, "DAILY", 1):
            self.assertEqual([self.send().status_code for _ in range(2)], [200, 429])

    def test_refuses_other_photo_hosts(self):
        for url in ("http://127.0.0.1/x", "https://evil.example/x.jpg", "file:///etc/passwd", "https://firebasestorage.googleapis.com@evil.example/x"):
            self.assertEqual(self.send(body={"task": "identify", "images": [{"type": "url", "url": url}]}).status_code, 422)

    def test_prompt_comes_from_the_app(self):
        self.assertIn("yugoslavia (Yugoslavia, 1918–2003)", s.instructions())

    def test_passes_on_which_way_up(self):
        g = s.parse(json.dumps({**GOOD, "turn_front": 90, "turn_back": None}))
        self.assertEqual((g["turn_front"], g["turn_back"]), (90, None))

    def test_rejects_bad_confidence(self):
        for c in (None, "high", 90, True):
            with self.assertRaises(ValueError):
                s.parse(json.dumps({**GOOD, "confidence": c}))


if __name__ == "__main__":
    unittest.main()
