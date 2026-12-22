# `npm test` Failure Report by Functional Requirement

**Command Executed:** `npm test` (`jest --runInBand`)  
**Working Directory:** `D:\SEM V\AI Assisted Software Development\Project\EcoLink-AI\test_cases`  
**Total Execution Time:** `27.947 s`

---

## 1. Overall Summary

| Metric | Count |
|---|---:|
| **Test Suites Total** | 6 |
| **Test Suites Passed** | 5 |
| **Test Suites Failed** | 1 |
| **Total Test Cases** | 351 |
| **Passed Test Cases** | 331 |
| **Failed Test Cases** | 20 |

---

## 2. Results by Functional Requirement / Test Suite

| Test Suite | Functional Requirement / Scope | Status | Failed Tests |
|---|---|---|---:|
| `functional/FR01_auth.test.js` | **FR01:** User Authentication & RBAC | PASS | 0 |
| `functional/FR02_donations.test.js` | **FR02:** Surplus Food Donation Management | PASS | 0 |
| `functional/FR03_recommendations.test.js` | **FR03:** AI NGO Recommendation Engine | PASS | 0 |
| `functional/FR04_ngo_accept.test.js` | **FR04:** NGO Matching & Claiming | PASS | 0 |
| `functional/FR05_volunteer_tracking.test.js` | **FR05:** Volunteer Dispatch & Tracking | PASS | 0 |
| `selenium/e2eFlows.test.js` | **UI / E2E Flows (FR01–FR05 & Navigation)** | **FAIL** | **20** |

> **Result:** All 5 Functional/API test suites (`FR01`–`FR05`) passed completely (`331 passed`, `0 failed`). All **20 failures** occurred in `selenium/e2eFlows.test.js`.

---

## 3. Failed Test Cases Breakdown (`selenium/e2eFlows.test.js`)

**Root Cause (All 20 Failures):**  
`WebDriverError: unknown error: net::ERR_CONNECTION_REFUSED` (`Session info: chrome=159.0.8154.108`)  
Every Selenium test failed at `await driver.get(\`${FRONTEND_URL}/...\`)` because the frontend dev server was not running at the time `npm test` was executed.

| Test ID | Line | Mapped FR / Area | Test Case Description | Failure Error |
|---|---:|---|---|---|
| `SEL-01` | 27 | UI / Landing | Landing page loads EcoLink AI title and hero heading | `net::ERR_CONNECTION_REFUSED` |
| `SEL-02` | 35 | UI / Landing | Landing page omits removed Watch Demo, Features, Technology, About items | `net::ERR_CONNECTION_REFUSED` |
| `SEL-03` | 44 | UI / Landing | Landing page shows Smart Redistribution banner instead of Live Recovery SF | `net::ERR_CONNECTION_REFUSED` |
| `SEL-04` | 52 | UI / Navigation | Clicking Get Started navigates to `/role-selection` | `net::ERR_CONNECTION_REFUSED` |
| `SEL-05` | 60 | FR01 / Auth UI | RoleSelection renders all 4 role cards (Restaurant, NGO, Volunteer, Administrator) | `net::ERR_CONNECTION_REFUSED` |
| `SEL-06` | 70 | UI / Navigation | Clicking EcoLink AI logo on `/login` navigates back to Landing Page `/` | `net::ERR_CONNECTION_REFUSED` |
| `SEL-07` | 78 | FR01 / Auth UI | Login page toggles between Sign In and Register tabs | `net::ERR_CONNECTION_REFUSED` |
| `SEL-08` | 86 | FR01 / Auth UI | Register role dropdown excludes Admin (only Restaurant, NGO, Volunteer) | `net::ERR_CONNECTION_REFUSED` |
| `SEL-09` | 97 | FR01 / Auth UI | Admin demo shortcut populates `admin@gmail.com` | `net::ERR_CONNECTION_REFUSED` |
| `SEL-10` | 105 | FR01 / Auth UI | Invalid login credentials show error alert and Register suggestion | `net::ERR_CONNECTION_REFUSED` |
| `SEL-11` | 116 | FR01 / Auth & RBAC | Restaurant demo login redirects to `/restaurant` dashboard | `net::ERR_CONNECTION_REFUSED` |
| `SEL-12` | 125 | FR02 & FR03 / Restaurant UI | Restaurant Create Donation page shows Karnataka LIVE AI MATCH sidebar | `net::ERR_CONNECTION_REFUSED` |
| `SEL-13` | 133 | FR03 / Restaurant UI | Restaurant AI Recommendations page shows Karnataka NGOs | `net::ERR_CONNECTION_REFUSED` |
| `SEL-14` | 140 | FR02 / Restaurant Profile UI | Restaurant Settings page includes Restaurant Address field | `net::ERR_CONNECTION_REFUSED` |
| `SEL-15` | 147 | FR01 / RBAC | Protected route redirects Restaurant away from `/ngo` | `net::ERR_CONNECTION_REFUSED` |
| `SEL-16` | 154 | FR01 & FR04 / NGO UI | NGO demo login redirects to `/ngo` dashboard | `net::ERR_CONNECTION_REFUSED` |
| `SEL-17` | 163 | FR01 & FR05 / Volunteer UI | Volunteer demo login redirects to `/volunteer` and renders Leaflet map | `net::ERR_CONNECTION_REFUSED` |
| `SEL-18` | 173 | FR05 / Tracking UI | Volunteer tracking page `/tracking` is accessible without landing redirect | `net::ERR_CONNECTION_REFUSED` |
| `SEL-19` | 180 | FR01 / Admin UI | Admin demo login redirects to `/admin` portal | `net::ERR_CONNECTION_REFUSED` |
| `SEL-20` | 189 | UI / Layout | Footer copyright text is absent across pages | `net::ERR_CONNECTION_REFUSED` |
