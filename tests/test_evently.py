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

        # Customer books a ticket for the newly approved event
        tt_id = app_ev["ticket_types"][0]["id"]
        st_bk, bk = self._req(
            "POST",
            "/bookings",
            token=guest_token,
            body={
                "event_id": ev_id,
                "items": [{"ticket_type_id": tt_id, "quantity": 1}],
                "attendee_name": "Guest One",
                "attendee_email": "guest@evently.test",
            },
        )
        self.assertEqual(st_bk, 201)
        self.assertEqual(bk["status"], "confirmed")
        self.assertEqual(len(bk["tickets"]), 1)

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


if __name__ == "__main__":
    unittest.main()
