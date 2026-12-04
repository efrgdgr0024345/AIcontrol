"""One public file, private release, and real HTTP routing in a subdirectory.

Installer update decisions use fixture responses for the GitHub transport.
"""

import base64
import hashlib
import io
import json
import os
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import tempfile
import time
import unittest
import urllib.error
import urllib.parse
import urllib.request
import http.cookiejar
import re
import zipfile

ROOT = Path(__file__).resolve().parents[1]
PHP = os.environ.get("PHP_BINARY", "php")


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class StandaloneSmokeTest(unittest.TestCase):
    def test_one_file_bootstrap_and_private_release(self):
        with tempfile.TemporaryDirectory(prefix="aicontrol-one-file-") as temporary:
            temporary = Path(temporary)
            public = temporary / "public"
            control = public / "control"
            control.mkdir(parents=True)
            fixture = temporary / "github.json"
            loader_path = control / "loader.php"
            loader = (ROOT / "loader.php").read_text()
            transport = "    public static function request(string $url): string\n    {\n"
            stub = """        $responses = json_decode(file_get_contents(getenv('AICONTROL_GITHUB_FIXTURE')), true, 32, JSON_THROW_ON_ERROR);
        if (!isset($responses[$url])) { throw new RuntimeException('Unexpected GitHub request in the installer fixture.'); }
        return base64_decode($responses[$url], true);
"""
            self.assertEqual(loader.count(transport), 1)
            loader_path.write_text(loader.replace(transport, transport + stub))
            sessions = temporary / "sessions"
            sessions.mkdir(mode=0o700)
            home = temporary / "private"
            home.mkdir(mode=0o700)
            releases = home / "releases"
            releases.mkdir(mode=0o700)
            sha = "a" * 40
            release = releases / sha
            release.mkdir(mode=0o700)
            manifest = json.loads((ROOT / "release-manifest.json").read_text())
            for name in manifest["files"]:
                destination = release / name
                destination.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy(ROOT / name, destination)
            shutil.copy(loader_path, release / ".bootstrap-loader.php")
            manifest["bootstrap"]["sha256"] = hashlib.sha256(loader_path.read_bytes()).hexdigest()
            manifest_bytes = json.dumps(manifest).encode()
            (release / "release-manifest.json").write_bytes(manifest_bytes)
            password = secrets.token_urlsafe(32)
            subprocess.run([PHP, "bin/setup.php", "--access-mode=testing", f"--private-dir={home / 'runtime'}", f"--public-root={public}"], cwd=ROOT, input=password, text=True, check=True, capture_output=True)
            def private_json(path, value, prefix=""):
                path.write_text(prefix + json.dumps(value))
                path.chmod(0o600)

            state = {"sha": sha, "manifest_hash": hashlib.sha256(manifest_bytes).hexdigest()}
            private_json(home / "current.json", state)

            def serve_release(commit, candidate_manifest, archive=None):
                base = "https://api.github.com/repos/efrgdgr0024345/AIcontrol"
                entries = {
                    "/commits/main": {"sha": commit, "commit": {"message": "Standalone release fixture"}},
                    f"/commits/{commit}/check-runs?per_page=100": {"check_runs": [
                        {"name": "planning-panel", "head_sha": commit, "status": "completed",
                         "conclusion": "success", "app": {"slug": "github-actions"}}
                    ]},
                    f"/contents/release-manifest.json?ref={commit}": {"content": base64.b64encode(candidate_manifest).decode()},
                }
                responses = {base + path: base64.b64encode(json.dumps(body).encode()).decode() for path, body in entries.items()}
                if archive is not None:
                    responses[base + "/zipball/" + commit] = base64.b64encode(archive).decode()
                fixture.write_text(json.dumps(responses))

            serve_release(sha, manifest_bytes)
            with socket.socket() as listener:
                listener.bind(("127.0.0.1", 0))
                port = listener.getsockname()[1]
            environment = dict(os.environ, AICONTROL_LOCAL_DEV="1", AICONTROL_GITHUB_FIXTURE=str(fixture))
            server = subprocess.Popen([PHP, "-d", f"session.save_path={sessions}", "-S", f"127.0.0.1:{port}", "-t", str(public)], cwd=ROOT, env=environment, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            def new_session():
                return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()), NoRedirect())

            first_session = new_session()

            def request(query="", fields=None, client=None, headers=None):
                data = None if fields is None else urllib.parse.urlencode(fields).encode()
                outgoing = urllib.request.Request(f"http://127.0.0.1:{port}/control/loader.php{query}", data=data, headers=headers or {})
                try:
                    result = (client or first_session).open(outgoing, timeout=5)
                except urllib.error.HTTPError as error:
                    result = error
                with result:
                    return result.status, result.headers, result.read().decode()

            try:
                for _ in range(100):
                    try:
                        status, _, page = request()
                        break
                    except urllib.error.URLError:
                        time.sleep(0.05)
                else:
                    self.fail("Standalone server did not start")
                self.assertEqual(status, 200)
                self.assertIn("Set your PIN", page)
                self.assertNotIn("Check GitHub", page)
                pin_csrf = re.search(r'name="pin_csrf" value="([a-f0-9]+)"', page).group(1)
                status, _, page = request(fields={"pin_action": "setup", "pin": "123456", "pin_confirm": "123456", "pin_csrf": pin_csrf})
                self.assertEqual(status, 200)
                self.assertIn("PIN saved", page)
                self.assertNotIn("Check GitHub", page)
                status, _, page = request()
                self.assertIn("Enter your PIN", page)
                pin_csrf = re.search(r'name="pin_csrf" value="([a-f0-9]+)"', page).group(1)
                self.assertEqual(request(fields={"pin_action": "login", "pin": "123456", "pin_csrf": pin_csrf})[0], 303)
                status, _, page = request()
                self.assertIn("Check GitHub", page)
                self.assertNotIn('name="home"', page)
                self.assertNotIn('name="roots"', page)
                self.assertNotIn('name="ref"', page)
                self.assertNotIn('type="password"', page)
                self.assertNotIn("Panel password", page)
                private_json(control / ".aicontrol-location.php", {"home": str(home), "roots": [str(public)]}, "<?php exit; ?>\n")
                status, _, page = request()
                self.assertEqual(status, 200)
                self.assertIn("Overview", page)
                self.assertNotIn('type="password"', page)
                self.assertIn('<style nonce="', page)
                self.assertIn('.app-sidebar', page)
                self.assertNotIn('href="/control/loader.php?asset=panel.css"', page)
                self.assertIn('<script nonce="', page)
                for session in sessions.glob("sess_*"):
                    raw = session.read_text()
                    if "pin_until|i:" in raw:
                        session.write_text(re.sub(r"pin_until\|i:\d+;", "pin_until|i:1;", raw))
                guest_status, _, guest_body = request("?view=research&research_api=1", {"action": "research_status"}, headers={"Accept": "application/json"})
                self.assertEqual(guest_status, 401)
                renewal = json.loads(guest_body)
                self.assertTrue(renewal["pin_required"])
                status, headers, body = request("?pin_api=1", {"pin_action": "login", "pin": "123456", "pin_csrf": renewal["pin_csrf"]})
                self.assertEqual(status, 200)
                self.assertIsNone(headers.get("Location"))
                self.assertEqual(json.loads(body), {"signed_in": True})
                status, _, body = request("?pin_api=1")
                self.assertEqual(status, 200)
                session_state = json.loads(body)
                self.assertTrue(session_state["signed_in"])
                self.assertRegex(session_state["csrf"], r"^[a-f0-9]{64}$")
                status, _, body = request("?view=research&research_api=1", {"action": "research_status", "run_id": "999", "csrf": session_state["csrf"]}, headers={"Accept": "application/json"})
                self.assertEqual(status, 404)
                self.assertEqual(json.loads(body)["error"], "Research run is unavailable.")
                self.assertEqual(request("?asset=panel.css")[0], 200)
                self.assertEqual(json.loads(request("?health=1")[2])["scope"], "metadata_panel_only")
                self.assertIn("Check GitHub", request("?installer=1")[2])
                self.assertNotIn('type="password"', request("?installer=1")[2])
                self.assertEqual(set(p.name for p in control.iterdir()), {"loader.php", ".aicontrol-location.php", ".aicontrol-pin.php"})
                app = release / "app.php"
                original = app.read_bytes()
                app.write_bytes(original + b"modified")
                self.assertEqual(request()[0], 503)
                app.write_bytes(original)
                self.assertEqual(request()[0], 200)
                private_json(home / "journal.json", {"phase": "activating", "previous": state})
                private_json(home / "current.json", {"sha": "b" * 40, "manifest_hash": "c" * 64})
                self.assertEqual(request()[0], 200)
                self.assertEqual(json.loads((home / "journal.json").read_text())["phase"], "recovered")
                recovered = []
                for receipt_file in (home / "receipts").glob("*.json"):
                    receipt = json.loads(receipt_file.read_text())
                    payload = json.loads(base64.b64decode(receipt["payload"]))
                    if payload["event"] == "update.recovered":
                        recovered.append((payload["receipt_id"], receipt))
                self.assertEqual(len(recovered), 1)
                self.assertEqual(json.loads(request("?receipt=" + recovered[0][0])[2]), recovered[0][1])
                (home / "runtime/config.json").rename(home / "runtime/config.saved")
                self.assertEqual(request()[0], 503)
                self.assertFalse((home / "runtime/config.json").exists())
                (home / "runtime/config.saved").rename(home / "runtime/config.json")
                status, _, public_identity = request("?identity=1")
                self.assertEqual(status, 200)
                identity = json.loads(public_identity)
                self.assertEqual(identity["algorithm"], "Ed25519")
                self.assertNotIn("private_key", identity)
                self.assertEqual(json.loads(request("?identity=1")[2]), identity)

                installer = "?installer=1"
                csrf = re.search(r'name="csrf" value="([a-f0-9]+)"', request(installer)[2]).group(1)
                check = {"action": "check", "csrf": csrf}
                current_path = home / "current.json"
                installed = current_path.read_bytes()
                for checked in (sha, "b" * 40):
                    serve_release(checked, manifest_bytes)
                    status, _, page = request(installer, check)
                    self.assertEqual(status, 200)
                    self.assertIn(f'data-update-current="{checked}"', page)
                    self.assertIn("You’re up to date.", page)
                    self.assertNotIn('<form method="post" data-update-install', page)
                    self.assertEqual(current_path.read_bytes(), installed)
                    self.assertFalse((home / "last-update.json").exists())
                    api_status = json.loads(request("?update_api=status")[2])
                    self.assertEqual((api_status["state"], api_status["installed_sha"], api_status["latest_sha"]), ("up_to_date", sha, checked))

                # The workspace files are identical, but the public loader has a new hash.
                new_sha = "d" * 40
                new_loader = loader_path.read_bytes() + b"\n// Loader-only update fixture.\n"
                new_manifest = json.dumps(manifest | {"bootstrap": {"path": "loader.php", "sha256": hashlib.sha256(new_loader).hexdigest()}}).encode()
                archive = io.BytesIO()
                with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED) as zipped:
                    prefix = f"AIcontrol-{new_sha}/"
                    zipped.writestr(prefix + "release-manifest.json", new_manifest)
                    zipped.writestr(prefix + "loader.php", new_loader)
                    for name in manifest["files"]:
                        zipped.write(release / name, prefix + name)
                serve_release(new_sha, new_manifest, archive.getvalue())
                status, _, page = request(installer, check)
                self.assertEqual(status, 200)
                self.assertIn("A loader update is available. The workspace files already match.", page)
                self.assertIn('<form method="post" data-update-install', page)

                # A separate owner session applies the loader update before this review tab submits.
                second_session = new_session()
                login = request(client=second_session)[2]
                pin_csrf = re.search(r'name="pin_csrf" value="([a-f0-9]+)"', login).group(1)
                self.assertEqual(request(fields={"pin_action": "login", "pin": "123456", "pin_csrf": pin_csrf}, client=second_session)[0], 303)
                second_csrf = re.search(r'name="csrf" value="([a-f0-9]+)"', request(installer, client=second_session)[2]).group(1)
                self.assertEqual(request(installer, {"action": "check", "csrf": second_csrf}, second_session)[0], 200)
                status, _, stream = request(installer + "&stream=1", {"action": "install", "sha": new_sha, "csrf": second_csrf}, second_session)
                self.assertEqual(status, 200)
                events = [json.loads(line) for line in stream.splitlines()]
                self.assertEqual([event["step"] for event in events[:-1]], list(range(1, 10)))
                self.assertEqual(events[-1]["event"], "complete")
                self.assertTrue(events[-1]["summary"]["loader_updated"])
                self.assertEqual(events[-1]["summary"]["changes"], {"added": [], "changed": [], "removed": []})
                self.assertEqual(loader_path.read_bytes(), new_loader)
                last_update = home / "last-update.json"
                installed = current_path.read_bytes()
                self.assertEqual(json.loads(installed)["sha"], new_sha)
                history = last_update.read_bytes()
                receipts = set((home / "receipts").iterdir())

                serve_release(new_sha, new_manifest)  # This stale submission must never download an archive.
                status, headers, stream = request(installer + "&stream=1", {"action": "install", "sha": new_sha, "csrf": csrf})
                self.assertEqual(status, 200)
                self.assertEqual(headers.get_content_type(), "application/x-ndjson")
                events = [json.loads(line) for line in stream.splitlines()]
                self.assertEqual([event["step"] for event in events[:-1]], [1, 2])
                self.assertEqual(events[-1]["event"], "up_to_date")
                self.assertIsNone(events[-1]["summary"])
                self.assertEqual(current_path.read_bytes(), installed)
                self.assertEqual(last_update.read_bytes(), history)
                self.assertEqual(set((home / "receipts").iterdir()), receipts)
                self.assertEqual(request(installer, {"action": "install", "sha": new_sha, "csrf": csrf})[0], 503)

                key_path = home / "signing/identity.json"
                secret = json.loads(key_path.read_text())["private_key"]
                self.assertTrue(secret not in public_identity, "private key leaked")
                key_path.unlink()
                self.assertEqual(request()[0], 503)
                self.assertFalse(key_path.exists(), "lost signing key must not be regenerated")
            finally:
                server.terminate()
                server.wait(timeout=5)


if __name__ == "__main__":
    unittest.main()
