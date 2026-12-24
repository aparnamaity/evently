import glob
import json
import os
import socket
import subprocess
import sys
import time
import unittest
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


class EventlyBackendIntegrationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.port = _free_port()
        cls.base_url = f"http://127.0.0.1:{cls.port}"
        cls.db_path = os.path.abspath("test_suite_evently.db").replace("\\", "/")
        for p in glob.glob("test_suite_evently.db*"):
            os.remove(p)

        env = os.environ.copy()
        env["DATABASE_URL"] = f"sqlite:///{cls.db_path}"
        env["ENV"] = "production"
        env["ENABLE_DEMO_AUTH"] = "false"
        env["AUTO_SEED_IF_EMPTY"] = "false"
        env["SECRET_KEY"] = "test-suite-jwt-signing-secret-2026"
        env["ADMIN_NAME"] = "Suite Admin"
        env["ADMIN_EMAIL"] = "suite-admin@evently.test"
        env["ADMIN_PASSWORD"] = "StrongAdminPass#2026"
        env["AI_PROVIDER"] = "builtin"
        env["AI_RATE_LIMIT_PER_MIN"] = "5"

        cls.server = subprocess.Popen(
            [sys.executable, "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", str(cls.port)],
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
        )

        for _ in range(40):
            try:
                status, body = cls._req("GET", "/health")
                if status == 200 and body.get("status") == "ok":
                    break
            except Exception:
                time.sleep(0.25)
        else:
            cls.server.terminate()
            out, _ = cls.server.communicate(timeout=5)
            raise RuntimeError(f"Uvicorn test server failed to start:\n{out}")

    @classmethod
    def tearDownClass(cls):
        cls.server.terminate()
        try:
            cls.server.wait(timeout=5)
        except Exception:
            cls.server.kill()
        if cls.server.stdout:
            cls.server.stdout.close()
        for p in glob.glob("test_suite_evently.db*"):
            try:
                os.remove(p)
            except Exception:
                pass

    @classmethod
    def _req(cls, method: str, path: str, body=None, token: str = None, form: dict = None):
        url = f"{cls.base_url}{path}"
        headers = {}
        data = None
        if form is not None:
            data = urllib.parse.urlencode(form).encode("utf-8")
            headers["Content-Type"] = "application/x-www-form-urlencoded"
        elif body is not None:
            data = json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"
        if token:
            headers["Authorization"] = f"Bearer {token}"

        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=5) as resp:
                raw = resp.read().decode("utf-8")
                return resp.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as err:
            raw = err.read().decode("utf-8")
            err.close()
            try:
                parsed = json.loads(raw)
            except Exception:
                parsed = {"detail": raw}
            return err.code, parsed

    def test_01_signup_blocks_admin_and_creates_customer_and_organizer(self):
        st, _ = self._req(
            "POST",
            "/auth/signup",
            body={
                "name": "Malicious User",
                "email": "hack@evently.test",
                "password": "Password123!",
                "role": "admin",
            },
        )
        self.assertEqual(st, 422)

        st_c, res_c = self._req(
            "POST",
            "/auth/signup",
            body={
                "name": "Guest One",
                "email": "guest@evently.test",
                "password": "GuestPassword123",
                "role": "customer",
            },
        )
        self.assertEqual(st_c, 201)
        self.assertEqual(res_c["user"]["role"], "customer")

        st_o, res_o = self._req(
            "POST",
            "/auth/signup",
            body={
                "name": "Organizer One",
                "email": "org@evently.test",
                "password": "OrgPassword123",
                "role": "organizer",
            },
        )
        self.assertEqual(st_o, 201)
        self.assertEqual(res_o["user"]["role"], "organizer")

    def test_02_admin_provisioning_and_dedicated_admin_login_rbac(self):
        # Customer/Organizer rejected from dedicated /auth/admin/login
        st_cust, _ = self._req(
            "POST",
            "/auth/admin/login",
            form={"username": "guest@evently.test", "password": "GuestPassword123"},
        )
        self.assertEqual(st_cust, 403)

        st_org, _ = self._req(
            "POST",
            "/auth/admin/login",
            form={"username": "org@evently.test", "password": "OrgPassword123"},
        )
        self.assertEqual(st_org, 403)

        # Provisioned admin logs in successfully
        st_adm, res_adm = self._req(
            "POST",
            "/auth/admin/login",
            form={"username": "suite-admin@evently.test", "password": "StrongAdminPass#2026"},
        )
        self.assertEqual(st_adm, 200)
        self.assertEqual(res_adm["user"]["role"], "admin")
        admin_token = res_adm["access_token"]

        # Customer / Organizer cannot hit admin dashboard
        _, res_c = self._req(
            "POST",
            "/auth/login",
            form={"username": "guest@evently.test", "password": "GuestPassword123"},
        )
        guest_token = res_c["access_token"]
        st_403, _ = self._req("GET", "/admin/dashboard", token=guest_token)
        self.assertEqual(st_403, 403)

        # Admin cannot create events on organizer route
        st_org_block, _ = self._req(
            "POST",
            "/events",
            token=admin_token,
            body={
                "title": "Admin Attempt",
                "category": "Concerts",
                "city": "Mumbai",
                "venue": "Arena",
                "event_date": (datetime.now() + timedelta(days=10)).isoformat(),
                "ticket_types": [{"name": "VIP", "price": 1000, "total_quantity": 10}],
            },
        )
        self.assertEqual(st_org_block, 403)

    def test_03_event_submission_rejection_reason_approval_and_visibility(self):
        _, res_o = self._req(
            "POST",
            "/auth/login",
            form={"username": "org@evently.test", "password": "OrgPassword123"},
        )
        org_token = res_o["access_token"]

        _, res_adm = self._req(
            "POST",
            "/auth/admin/login",
            form={"username": "suite-admin@evently.test", "password": "StrongAdminPass#2026"},
        )
        admin_token = res_adm["access_token"]

        _, res_c = self._req(
            "POST",
            "/auth/login",
            form={"username": "guest@evently.test", "password": "GuestPassword123"},
        )
        guest_token = res_c["access_token"]

        # Create pending event as organizer
        st_ev, ev = self._req(
            "POST",
            "/events",
            token=org_token,
            body={
                "title": "Indie Twilight Fest",
                "artist": "Twilight Trio",
                "category": "Concerts",
                "city": "Bengaluru",
                "venue": "Palace Grounds",
                "event_date": (datetime.now() + timedelta(days=14)).isoformat(),
                "description": "Live acoustic sunset session at Palace Grounds.",
                "ticket_types": [
                    {"name": "VIP", "price": 2499, "total_quantity": 10},
                    {"name": "General", "price": 999, "total_quantity": 20},
                ],
            },
        )
        self.assertEqual(st_ev, 201)
        self.assertEqual(ev["status"], "pending")
        ev_id = ev["id"]

        # Public Explore & customer GET /events/{id} hide pending event
        st_pub, pub_list = self._req("GET", "/events")
        self.assertEqual(st_pub, 200)
        self.assertFalse(any(e["id"] == ev_id for e in pub_list))

        st_priv, _ = self._req("GET", f"/events/{ev_id}", token=guest_token)
        self.assertEqual(st_priv, 404)

        # Rejecting without a reason returns 400
        st_no_reason, _ = self._req(
            "PATCH",
            f"/admin/events/{ev_id}",
            token=admin_token,
            body={"status": "rejected"},
        )
        self.assertEqual(st_no_reason, 400)

        # Rejecting with reason persists & appears in Organizer Dashboard
        reason_text = "Please include door-opening timing in the schedule."
        st_rej, rej_ev = self._req(
            "PATCH",
            f"/admin/events/{ev_id}",
            token=admin_token,
            body={"status": "rejected", "rejection_reason": reason_text},
        )
        self.assertEqual(st_rej, 200)
        self.assertEqual(rej_ev["status"], "rejected")
        self.assertEqual(rej_ev["rejection_reason"], reason_text)

        st_dash, dash = self._req("GET", "/organizer/dashboard", token=org_token)
        self.assertEqual(st_dash, 200)
        matched = next(e for e in dash["events"] if e["id"] == ev_id)
        self.assertEqual(matched["status"], "rejected")
        self.assertEqual(matched["rejection_reason"], reason_text)

        # Approving clears rejection_reason and makes event visible in Explore + bookable
        st_app, app_ev = self._req(
            "PATCH",
            f"/admin/events/{ev_id}",
            token=admin_token,
            body={"status": "approved"},
        )
        self.assertEqual(st_app, 200)
        self.assertEqual(app_ev["status"], "approved")
        self.assertIsNone(app_ev["rejection_reason"])

        _, pub_after = self._req("GET", "/events")
        self.assertTrue(any(e["id"] == ev_id for e in pub_after))

        # Customer books 2 tickets for the newly approved event & tests idempotency
        tt_id = app_ev["ticket_types"][0]["id"]
        idemp = "E2E-TEST-BOOKING-2-TICKETS"
        st_bk, bk = self._req(
            "POST",
            "/bookings",
            token=guest_token,
            body={
                "event_id": ev_id,
                "items": [{"ticket_type_id": tt_id, "quantity": 2}],
                "attendee_name": "Guest One",
                "attendee_email": "guest@evently.test",
                "idempotency_key": idemp,
            },
        )
        self.assertEqual(st_bk, 201)
        self.assertEqual(bk["status"], "confirmed")
        self.assertEqual(bk["quantity"], 2)
        self.assertEqual(len(bk["tickets"]), 2)

        # Duplicate submit with same idempotency_key does not double book
        st_dup, bk_dup = self._req(
            "POST",
            "/bookings",
            token=guest_token,
            body={
                "event_id": ev_id,
                "items": [{"ticket_type_id": tt_id, "quantity": 2}],
                "attendee_name": "Guest One",
                "attendee_email": "guest@evently.test",
                "idempotency_key": idemp,
            },
        )
        self.assertEqual(st_dup, 201)
        self.assertEqual(bk_dup["id"], bk["id"])

        # Customer My Tickets shows the booking
        st_my, my_list = self._req("GET", "/bookings/my", token=guest_token)
        self.assertEqual(st_my, 200)
        self.assertTrue(any(b["id"] == bk["id"] and b["quantity"] == 2 for b in my_list))

        # Organizer Dashboard synchronizes exact booking metrics, attendees & per-event summary
        st_dash2, dash2 = self._req("GET", "/organizer/dashboard", token=org_token)
        self.assertEqual(st_dash2, 200)
        self.assertEqual(dash2["stats"]["tickets_sold"], 2)
        self.assertEqual(dash2["stats"]["total_revenue"], bk["total_amount"])
        self.assertEqual(len(dash2["attendees"]), 2)
        self.assertTrue(all(a["attendee_name"] == "Guest One" for a in dash2["attendees"]))
        ev_card = next(e for e in dash2["events"] if e["id"] == ev_id)
        self.assertEqual(ev_card["bookings_count"], 1)
        self.assertEqual(ev_card["tickets_sold"], 2)
        self.assertEqual(ev_card["revenue"], bk["total_amount"])
        self.assertEqual(len(ev_card["recent_bookings"]), 1)

        # Organizer per-event sales endpoint matches
        st_sales, sales_res = self._req("GET", f"/organizer/events/{ev_id}/sales", token=org_token)
        self.assertEqual(st_sales, 200)
        self.assertEqual(sales_res["total_sold"], 2)
        self.assertEqual(sales_res["revenue"], bk["total_amount"])

    def test_04_ai_writing_suggestions_and_rate_limit(self):
        _, res_o = self._req(
            "POST",
            "/auth/login",
            form={"username": "org@evently.test", "password": "OrgPassword123"},
        )
        org_token = res_o["access_token"]

        _, res_c = self._req(
            "POST",
            "/auth/login",
            form={"username": "guest@evently.test", "password": "GuestPassword123"},
        )
        guest_token = res_c["access_token"]

        # Customer blocked
        st_c, _ = self._req(
            "POST",
            "/organizer/ai/description-suggestions",
            token=guest_token,
            body={"title": "Test", "description": "the audince will recieve good vibes"},
        )
        self.assertEqual(st_c, 403)

        # Organizer gets grammar/clarity/engaging suggestions
        st_ok, ai_res = self._req(
            "POST",
            "/organizer/ai/description-suggestions",
            token=org_token,
            body={
                "title": "Monsoon Acoustic Night",
                "category": "Concerts",
                "city": "Mumbai",
                "venue": "Royal Opera House",
                "description": "the the audince will recieve a great live performence",
                "mode": "auto",
            },
        )
        self.assertEqual(st_ok, 200)
        self.assertEqual(ai_res["source"], "builtin")
        grammar = next(s for s in ai_res["suggestions"] if s["type"] == "grammar")
        self.assertIn("audience", grammar["suggested_text"])
        self.assertIn("receive", grammar["suggested_text"])
        self.assertIn("performance", grammar["suggested_text"])
        self.assertNotIn("the the", grammar["suggested_text"].lower())

        # Exhaust remaining AI_RATE_LIMIT_PER_MIN=5 quota and verify HTTP 429
        hit_429 = False
        for _ in range(6):
            st_rl, _ = self._req(
                "POST",
                "/organizer/ai/description-suggestions",
                token=org_token,
                body={"title": "Test", "description": "Sample draft text for event"},
            )
            if st_rl == 429:
                hit_429 = True
                break
        self.assertTrue(hit_429, "Expected HTTP 429 when exceeding AI suggestion rate limit")

    def test_06_organizer_image_upload_validation_and_persistence(self):
        _, res_o = self._req(
            "POST",
            "/auth/login",
            form={"username": "org@evently.test", "password": "OrgPassword123"},
        )
        org_token = res_o["access_token"]

        def _upload(files):
            boundary = "----EventlyBoundary987654"
            body = bytearray()
            for fname, ctype, raw_bytes in files:
                body.extend(f"--{boundary}\r\n".encode())
                body.extend(
                    f'Content-Disposition: form-data; name="files"; filename="{fname}"\r\n'.encode()
                )
                body.extend(f"Content-Type: {ctype}\r\n\r\n".encode())
                body.extend(raw_bytes)
                body.extend(b"\r\n")
            body.extend(f"--{boundary}--\r\n".encode())
            req = urllib.request.Request(
                f"{self.base_url}/events/upload-images",
                data=bytes(body),
                headers={
                    "Authorization": f"Bearer {org_token}",
                    "Content-Type": f"multipart/form-data; boundary={boundary}",
                },
                method="POST",
            )
            try:
                with urllib.request.urlopen(req, timeout=5) as r:
                    return r.status, json.loads(r.read().decode("utf-8"))
            except urllib.error.HTTPError as err:
                raw = err.read().decode("utf-8")
                err.close()
                return err.code, json.loads(raw)

        # Reject invalid non-image extension / signature
        st_bad, _ = _upload([("malware.txt", "text/plain", b"not an image")])
        self.assertEqual(st_bad, 400)

        # Upload 1 valid PNG poster + 1 valid JPEG gallery image
        tiny_png = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15c4"
        tiny_jpg = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"
        st_up, up_res = _upload([
            ("poster.png", "image/png", tiny_png),
            ("stage.jpg", "image/jpeg", tiny_jpg),
        ])
        self.assertEqual(st_up, 200)
        imgs = up_res["images"]
        self.assertEqual(len(imgs), 2)
        self.assertTrue(imgs[0]["url"].startswith("/events/media/"))

        # Verify uploaded bytes serve cleanly via GET /events/media/{id}
        with urllib.request.urlopen(f"{self.base_url}{imgs[0]['url']}", timeout=5) as r_img:
            self.assertEqual(r_img.status, 200)
            self.assertEqual(r_img.read(), tiny_png)

        # Create event referencing uploaded poster & gallery URLs and verify persistence
        st_ev, created = self._req(
            "POST",
            "/events",
            token=org_token,
            body={
                "title": "Uploaded Photos Showcase",
                "artist": "Studio Band",
                "category": "Concerts",
                "city": "Mumbai",
                "venue": "Mehboob Studio",
                "event_date": (datetime.now() + timedelta(days=20)).isoformat(),
                "description": "Event with persistent uploaded poster and gallery images.",
                "poster_url": imgs[0]["url"],
                "gallery_urls": [imgs[0]["url"], imgs[1]["url"]],
                "ticket_types": [{"name": "General", "price": 799, "total_quantity": 30}],
            },
        )
        self.assertEqual(st_ev, 201)
        self.assertEqual(created["poster_url"], imgs[0]["url"])
        self.assertEqual(created["gallery_urls"], [imgs[0]["url"], imgs[1]["url"]])


class EventlyAutoSeedAndPersistenceTests(unittest.TestCase):
    def test_05_sample_events_auto_seed_with_admin_env_and_restart_persistence(self):
        persist_db = os.path.abspath("test_persist_evently.db").replace("\\", "/")
        for p in glob.glob("test_persist_evently.db*"):
            os.remove(p)

        def _boot_server():
            port = _free_port()
            env = os.environ.copy()
            env["DATABASE_URL"] = f"sqlite:///{persist_db}"
            env["ENV"] = "production"
            env["ENABLE_DEMO_AUTH"] = "true"
            env["AUTO_SEED_IF_EMPTY"] = "true"
            env["SECRET_KEY"] = "persist-test-secret-key-2026"
            env["AUTO_APPROVE_EVENTS"] = "false"
            env["ADMIN_NAME"] = "Persist Admin"
            env["ADMIN_EMAIL"] = "persist-admin@evently.test"
            env["ADMIN_PASSWORD"] = "PersistAdmin#2026"

            proc = subprocess.Popen(
                [sys.executable, "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", str(port)],
                env=env,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
            )
            base = f"http://127.0.0.1:{port}"
            for _ in range(40):
                try:
                    with urllib.request.urlopen(f"{base}/health", timeout=2) as r:
                        if r.status == 200:
                            return proc, base
                except Exception:
                    time.sleep(0.25)
            proc.terminate()
            out, _ = proc.communicate(timeout=5)
            raise RuntimeError(f"Persistence server failed to start:\n{out}")

        def _http(base, method, path, body=None, token=None, form=None):
            headers = {}
            data = None
            if form is not None:
                data = urllib.parse.urlencode(form).encode("utf-8")
                headers["Content-Type"] = "application/x-www-form-urlencoded"
            elif body is not None:
                data = json.dumps(body).encode("utf-8")
                headers["Content-Type"] = "application/json"
            if token:
                headers["Authorization"] = f"Bearer {token}"
            req = urllib.request.Request(f"{base}{path}", data=data, headers=headers, method=method)
            with urllib.request.urlopen(req, timeout=5) as r:
                return r.status, json.loads(r.read().decode("utf-8"))

        proc1 = None
        proc2 = None
        try:
            proc1, base1 = _boot_server()

            # Even though ADMIN_EMAIL provisioned a user first, sample events MUST still seed
            _, evs1 = _http(base1, "GET", "/events")
            self.assertGreaterEqual(len(evs1), 15)
            self.assertTrue(any(e["title"] == "Arijit Singh: Soulful Melodies Live (Demo Concert)" for e in evs1))
            initial_event_count = len(evs1)

            # Public /auth/demo-login blocks admin role by default; /auth/admin/login works with env admin
            try:
                _http(base1, "POST", "/auth/demo-login", body={"role": "admin"})
                self.fail("Expected 403 for public demo admin login")
            except urllib.error.HTTPError as err:
                self.assertEqual(err.code, 403)
                err.close()
            _, env_adm = _http(
                base1,
                "POST",
                "/auth/admin/login",
                form={"username": "persist-admin@evently.test", "password": "PersistAdmin#2026"},
            )
            self.assertEqual(env_adm["user"]["role"], "admin")

            # Past-dated event creation is rejected (400), while future event starts as pending until Admin approves
            _, demo_org_first = _http(base1, "POST", "/auth/demo-login", body={"role": "organizer"})
            try:
                _http(
                    base1,
                    "POST",
                    "/events",
                    token=demo_org_first["access_token"],
                    body={
                        "title": "Past Invalid Event",
                        "category": "Concerts",
                        "city": "Mumbai",
                        "venue": "Old Hall",
                        "event_date": (datetime.now() - timedelta(days=2)).isoformat(),
                        "ticket_types": [{"name": "General", "price": 500, "total_quantity": 10}],
                    },
                )
                self.fail("Expected 400 when creating past-dated event")
            except urllib.error.HTTPError as err:
                self.assertEqual(err.code, 400)
                err.close()

            _, pending_ev = _http(
                base1,
                "POST",
                "/events",
                token=demo_org_first["access_token"],
                body={
                    "title": "Pending Approval Event",
                    "category": "Concerts",
                    "city": "Mumbai",
                    "venue": "Demo Arena",
                    "event_date": (datetime.now() + timedelta(days=12)).isoformat(),
                    "ticket_types": [{"name": "General", "price": 500, "total_quantity": 25}],
                },
            )
            self.assertEqual(pending_ev["status"], "pending")
            _, evs_before_approve = _http(base1, "GET", "/events")
            self.assertFalse(any(e["id"] == pending_ev["id"] for e in evs_before_approve))

            # Pending event in seeded DB + newly submitted event appear on admin dashboard and go live after approval
            _, adm_dash = _http(base1, "GET", "/admin/dashboard", token=env_adm["access_token"])
            pending_cnt = len(adm_dash["pending_events"])
            self.assertGreaterEqual(pending_cnt, 1)
            _http(
                base1,
                "PATCH",
                f"/admin/events/{pending_ev['id']}",
                token=env_adm["access_token"],
                body={"status": "approved"},
            )
            _, evs_after_approve = _http(base1, "GET", "/events")
            self.assertTrue(any(e["id"] == pending_ev["id"] for e in evs_after_approve))

            expected_event_count = initial_event_count + 1

            target_pending_id = adm_dash["pending_events"][0]["id"]
            if target_pending_id != pending_ev["id"]:
                _http(
                    base1,
                    "PATCH",
                    f"/admin/events/{target_pending_id}",
                    token=env_adm["access_token"],
                    body={"status": "approved"},
                )
                expected_event_count += 1

            # Customer books 2 tickets on a sample event owned by Demo Organizer
            _, demo_cust = _http(base1, "POST", "/auth/demo-login", body={"role": "customer"})
            _, demo_org = _http(base1, "POST", "/auth/demo-login", body={"role": "organizer"})
            _, dash_before = _http(base1, "GET", "/organizer/dashboard", token=demo_org["access_token"])

            sample_ev = evs1[0]
            tt_id = sample_ev["ticket_types"][0]["id"]
            _, bk = _http(
                base1,
                "POST",
                "/bookings",
                token=demo_cust["access_token"],
                body={
                    "event_id": sample_ev["id"],
                    "items": [{"ticket_type_id": tt_id, "quantity": 2}],
                    "attendee_name": "Persist Customer",
                    "attendee_email": "aparna@evently.com",
                },
            )
            self.assertEqual(bk["quantity"], 2)

            _, dash_after = _http(base1, "GET", "/organizer/dashboard", token=demo_org["access_token"])
            self.assertEqual(dash_after["stats"]["tickets_sold"], dash_before["stats"]["tickets_sold"] + 2)
            self.assertEqual(
                dash_after["stats"]["total_revenue"],
                dash_before["stats"]["total_revenue"] + bk["total_amount"],
            )

            # Restart backend cleanly against same DB file
            proc1.terminate()
            proc1.wait(timeout=5)
            if proc1.stdout:
                proc1.stdout.close()
            proc1 = None

            proc2, base2 = _boot_server()

            # Sample events were NOT duplicated; previously approved event stays approved; booking & metrics persist
            _, evs2 = _http(base2, "GET", "/events")
            self.assertEqual(len(evs2), expected_event_count)

            _, demo_org2 = _http(base2, "POST", "/auth/demo-login", body={"role": "organizer"})
            _, dash_restarted = _http(base2, "GET", "/organizer/dashboard", token=demo_org2["access_token"])
            self.assertEqual(dash_restarted["stats"]["tickets_sold"], dash_after["stats"]["tickets_sold"])
            self.assertEqual(dash_restarted["stats"]["total_revenue"], dash_after["stats"]["total_revenue"])
            self.assertEqual(len(dash_restarted["attendees"]), len(dash_after["attendees"]))
        finally:
            for p in (proc1, proc2):
                if p:
                    p.terminate()
                    try:
                        p.wait(timeout=5)
                    except Exception:
                        p.kill()
                    if p.stdout:
                        p.stdout.close()
            for f in glob.glob("test_persist_evently.db*"):
                try:
                    os.remove(f)
                except Exception:
                    pass

    def test_07_env_admin_syncs_rotated_password_and_short_password(self):
        sync_db = os.path.abspath("test_admin_sync_evently.db").replace("\\", "/")
        for p in glob.glob("test_admin_sync_evently.db*"):
            os.remove(p)

        def _boot_with_admin(email: str, password: str):
            port = _free_port()
            env = os.environ.copy()
            env["DATABASE_URL"] = f"sqlite:///{sync_db}"
            env["ENV"] = "production"
            env["AUTO_SEED_IF_EMPTY"] = "false"
            env["SECRET_KEY"] = "admin-sync-test-secret-2026"
            env["ADMIN_EMAIL"] = email
            env["ADMIN_PASSWORD"] = password
            proc = subprocess.Popen(
                [sys.executable, "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", str(port)],
                env=env,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
            )
            base = f"http://127.0.0.1:{port}"
            for _ in range(40):
                try:
                    with urllib.request.urlopen(f"{base}/health", timeout=2) as r:
                        if r.status == 200:
                            return proc, base
                except Exception:
                    time.sleep(0.25)
            proc.terminate()
            out, _ = proc.communicate(timeout=5)
            raise RuntimeError(f"Admin sync server failed to start:\n{out}")

        p1 = p2 = None
        try:
            # First boot with a short password (no length restriction for env-provisioned admin)
            p1, b1 = _boot_with_admin("render-admin@evently.test", "1234")
            data = urllib.parse.urlencode(
                {"username": "render-admin@evently.test", "password": "1234"}
            ).encode("utf-8")
            req1 = urllib.request.Request(
                f"{b1}/auth/admin/login",
                data=data,
                headers={"Content-Type": "application/x-www-form-urlencoded"},
                method="POST",
            )
            with urllib.request.urlopen(req1, timeout=5) as resp1:
                self.assertEqual(resp1.status, 200)
                login_body = json.loads(resp1.read().decode("utf-8"))
                self.assertEqual(login_body["user"]["role"], "admin")
                from jose import jwt as jose_jwt
                claims = jose_jwt.get_unverified_claims(login_body["access_token"])
                self.assertNotIn("exp", claims)

            p1.terminate()
            p1.wait(timeout=5)
            if p1.stdout:
                p1.stdout.close()
            p1 = None

            # Rotate ADMIN_PASSWORD in environment and reboot against the same DB
            p2, b2 = _boot_with_admin("render-admin@evently.test", "RotatedAdmin99")
            data2 = urllib.parse.urlencode(
                {"username": "render-admin@evently.test", "password": "RotatedAdmin99"}
            ).encode("utf-8")
            req2 = urllib.request.Request(
                f"{b2}/auth/admin/login",
                data=data2,
                headers={"Content-Type": "application/x-www-form-urlencoded"},
                method="POST",
            )
            with urllib.request.urlopen(req2, timeout=5) as resp2:
                self.assertEqual(resp2.status, 200)
                self.assertEqual(json.loads(resp2.read().decode("utf-8"))["user"]["role"], "admin")
        finally:
            for p in (p1, p2):
                if p:
                    p.terminate()
                    try:
                        p.wait(timeout=5)
                    except Exception:
                        p.kill()
                    if p.stdout:
                        p.stdout.close()
            for f in glob.glob("test_admin_sync_evently.db*"):
                try:
                    os.remove(f)
                except Exception:
                    pass

    def test_08_preexisting_db_upgrades_legacy_or_expired_featured_concert_to_arijit_singh(self):
        upgrade_db = os.path.abspath("test_arijit_upgrade.db").replace("\\", "/")
        for p in glob.glob("test_arijit_upgrade.db*"):
            os.remove(p)

        # Simulate an older DB seeded with Aarav Sen & Taylor Swift before the Arijit Singh change
        from sqlalchemy import create_engine
        from sqlalchemy.orm import sessionmaker
        from database import Base as DBBase
        from models.user import User as DBUser
        from models.event import Event as DBEvent
        from security import hash_password as hp

        eng = create_engine(f"sqlite:///{upgrade_db}")
        DBBase.metadata.create_all(bind=eng)
        Sess = sessionmaker(bind=eng)
        db = Sess()
        try:
            org = DBUser(name="Demo Organizer", email="org@demo.com", password_hash=hp("organizer123"), role="organizer")
            db.add(org)
            db.flush()
            db.add(
                DBEvent(
                    organizer_id=org.id,
                    title="Aarav Sen: Indie Nights (Demo Concert)",
                    artist="Aarav Sen & The Indie Collective",
                    category="Concerts",
                    city="Kolkata",
                    venue="Salt Lake Stadium Arena",
                    event_date=datetime.now() - timedelta(days=2),
                    featured=True,
                    trending=True,
                    status="approved",
                )
            )
            db.add(
                DBEvent(
                    organizer_id=org.id,
                    title="Taylor Swift: The Eras Symphony (Demo Concert)",
                    artist="Inspired by Taylor Swift",
                    category="Concerts",
                    city="Mumbai",
                    venue="DY Patil Stadium Arena",
                    event_date=datetime.now() + timedelta(days=1),
                    featured=True,
                    trending=True,
                    status="approved",
                )
            )
            db.commit()
        finally:
            db.close()
            eng.dispose()

        port = _free_port()
        env = os.environ.copy()
        env["DATABASE_URL"] = f"sqlite:///{upgrade_db}"
        env["ENV"] = "production"
        env["AUTO_SEED_IF_EMPTY"] = "true"
        env["SECRET_KEY"] = "arijit-upgrade-test-secret-2026"
        proc = subprocess.Popen(
            [sys.executable, "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", str(port)],
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
        )
        base = f"http://127.0.0.1:{port}"
        try:
            for _ in range(40):
                try:
                    with urllib.request.urlopen(f"{base}/health", timeout=2) as r:
                        if r.status == 200:
                            break
                except Exception:
                    time.sleep(0.25)
            with urllib.request.urlopen(f"{base}/events", timeout=5) as r_evs:
                evs = json.loads(r_evs.read().decode("utf-8"))
            self.assertTrue(
                any(e["title"] == "Arijit Singh: Soulful Melodies Live (Demo Concert)" for e in evs),
                f"Expected Arijit Singh demo concert to be synced & upcoming, got: {[e['title'] for e in evs]}",
            )
        finally:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except Exception:
                proc.kill()
            if proc.stdout:
                proc.stdout.close()
            for f in glob.glob("test_arijit_upgrade.db*"):
                try:
                    os.remove(f)
                except Exception:
                    pass

    def test_09_expired_events_are_removed_from_database_and_listings(self):
        purge_db = os.path.abspath("test_purge_expired.db").replace("\\", "/")
        for p in glob.glob("test_purge_expired.db*"):
            os.remove(p)

        from sqlalchemy import create_engine
        from sqlalchemy.orm import sessionmaker
        from database import Base as DBBase
        from models.user import User as DBUser
        from models.event import Event as DBEvent
        from security import hash_password as hp

        eng = create_engine(f"sqlite:///{purge_db}")
        DBBase.metadata.create_all(bind=eng)
        Sess = sessionmaker(bind=eng)
        db = Sess()
        try:
            org = DBUser(name="Purge Org", email="purge-org@evently.test", password_hash=hp("OrgPass123"), role="organizer")
            db.add(org)
            db.flush()
            expired_ev = DBEvent(
                organizer_id=org.id,
                title="Expired Concert Should Be Removed",
                artist="Past Artist",
                category="Concerts",
                city="Mumbai",
                venue="Old Arena",
                event_date=datetime.now() - timedelta(minutes=10),
                featured=True,
                trending=True,
                status="approved",
            )
            future_ev = DBEvent(
                organizer_id=org.id,
                title="Future Live Concert Stays",
                artist="Live Artist",
                category="Concerts",
                city="Mumbai",
                venue="New Arena",
                event_date=datetime.now() + timedelta(days=5),
                featured=True,
                trending=True,
                status="approved",
            )
            db.add_all([expired_ev, future_ev])
            db.commit()
            expired_id = expired_ev.id
        finally:
            db.close()
            eng.dispose()

        port = _free_port()
        env = os.environ.copy()
        env["DATABASE_URL"] = f"sqlite:///{purge_db}"
        env["ENV"] = "production"
        env["AUTO_SEED_IF_EMPTY"] = "false"
        env["SECRET_KEY"] = "purge-test-secret-2026"
        env["ADMIN_EMAIL"] = "purge-admin@evently.test"
        env["ADMIN_PASSWORD"] = "PurgeAdmin#2026"
        proc = subprocess.Popen(
            [sys.executable, "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", str(port)],
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
        )
        base = f"http://127.0.0.1:{port}"
        try:
            for _ in range(40):
                try:
                    with urllib.request.urlopen(f"{base}/health", timeout=2) as r:
                        if r.status == 200:
                            break
                except Exception:
                    time.sleep(0.25)

            with urllib.request.urlopen(f"{base}/events", timeout=5) as r_evs:
                evs = json.loads(r_evs.read().decode("utf-8"))
            self.assertEqual([e["title"] for e in evs], ["Future Live Concert Stays"])

            # Direct GET and Admin Dashboard must no longer contain the expired event
            try:
                urllib.request.urlopen(f"{base}/events/{expired_id}", timeout=5)
                self.fail("Expected 404 for expired removed event")
            except urllib.error.HTTPError as err:
                self.assertEqual(err.code, 404)
                err.close()

            adm_form = urllib.parse.urlencode(
                {"username": "purge-admin@evently.test", "password": "PurgeAdmin#2026"}
            ).encode("utf-8")
            adm_req = urllib.request.Request(
                f"{base}/auth/admin/login",
                data=adm_form,
                headers={"Content-Type": "application/x-www-form-urlencoded"},
                method="POST",
            )
            with urllib.request.urlopen(adm_req, timeout=5) as r_adm:
                adm_token = json.loads(r_adm.read().decode("utf-8"))["access_token"]

            dash_req = urllib.request.Request(
                f"{base}/admin/dashboard",
                headers={"Authorization": f"Bearer {adm_token}"},
                method="GET",
            )
            with urllib.request.urlopen(dash_req, timeout=5) as r_dash:
                all_titles = [e["title"] for e in json.loads(r_dash.read().decode("utf-8"))["all_events"]]
            self.assertNotIn("Expired Concert Should Be Removed", all_titles)
            self.assertIn("Future Live Concert Stays", all_titles)
        finally:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except Exception:
                proc.kill()
            if proc.stdout:
                proc.stdout.close()
            for f in glob.glob("test_purge_expired.db*"):
                try:
                    os.remove(f)
                except Exception:
                    pass


if __name__ == "__main__":
    unittest.main()
