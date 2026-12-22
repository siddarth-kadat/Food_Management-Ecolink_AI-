# EcoLink AI — Test Execution Summary

> **Execution Status:** `[Pending Local Re-Run]` — Run `npm run test:functional` inside `d:\SEM V\AI Assisted Software Development\Project\EcoLink-AI\test_cases` to confirm the updated **326 Passed, 6 Failed (332 Functional)** results (and `npm test` for **352 Total** including the 20 Selenium WebDriver E2E tests).

---

## 1. Suite Overview (332 Functional + 20 Selenium = 352 Total)

| Suite / Functional Requirement | File | Planned Cases | Intentional Gap Failures |
| :--- | :--- | :---: | :---: |
| **FR01** – Authentication & Role-Based Registration | `functional/FR01_auth.test.js` | 73 | 2 (`FR01-GAP-01`, `FR01-GAP-02`) |
| **FR02** – Surplus Food Donation Creation & History | `functional/FR02_donations.test.js` | 68 | 2 (`FR02-GAP-01`, `FR02-GAP-02`) |
| **FR03** – AI NGO Recommendation & MCDA Engine | `functional/FR03_recommendations.test.js` | 66 | 1 (`FR03-GAP-01`) |
| **FR04** – NGO Recommendation Accept & Inventory | `functional/FR04_ngo_accept.test.js` | 60 | 0 |
| **FR05** – Volunteer Fulfillment, Tracking & CORS | `functional/FR05_volunteer_tracking.test.js` | 65 | 1 (`FR05-GAP-01`) |
| **Functional Subtotal** | — | **332** | **6** |
| **Selenium E2E** – Headless Chrome UI & Portal Flows | `selenium/e2eFlows.test.js` | 20 | 0 |

---

## 2. Genuine Requirement-Gap Tests Included (6 Real Gaps)

These 6 tests are derived strictly from SRS / security requirements (without copying implementation assumptions) and expose genuine gaps in the current backend code:

| Test ID | Requirement Violated | Expected (SRS) | Actual Code Behavior | Source Location |
| :--- | :--- | :--- | :--- | :--- |
| `FR01-GAP-01` | Case-insensitive login email lookup | `Demo.Restaurant@Example.com` matches stored lowercase email (`200 OK`) | `authenticateUser` passes raw mixed-case email to `findByEmail` without `.toLowerCase()` (`401`) | `backend/src/services/authService.js:24-30` |
| `FR01-GAP-02` | Password complexity policy | Weak password `"abcdef"` rejected (`400`/`422`) | `registerSchema` only checks `min(6)` (`201 Created`) | `backend/src/controllers/authController.js:12` |
| `FR02-GAP-01` | Strict Restaurant RBAC on donation creation | Unauthenticated `POST /api/v1/donations` rejected (`401`/`403`) | Uses `getCurrentUserOptional` and seeds/falls back to `restaurant@ecolink.ai` (`201`) | `backend/src/routes/donationRoutes.js:11` |
| `FR02-GAP-02` | Positive quantity & future expiry validation | `quantity: -5` and past `expiry_time` rejected (`422`) | `createDonationSchema` allows negative integers and past dates (`201`) | `backend/src/controllers/donationController.js:5-12` |
| `FR03-GAP-01` | Strict Restaurant RBAC on AI match generation | Unauthenticated `POST /api/v1/recommendations/generate` rejected (`401`/`403`) | Uses `getCurrentUserOptional` (`200 OK`) | `backend/src/routes/recommendationRoutes.js:7-11` |
| `FR05-GAP-01` | Explicit CORS Origin whitelist | Untrusted `Origin: http://malicious-site.com` blocked | `cors({ origin: true, credentials: true })` reflects any `Origin` | `backend/src/config/cors.js:3-8` |

---

## 3. How to Run Locally

```powershell
cd "d:\SEM V\AI Assisted Software Development\Project\EcoLink-AI\test_cases"
npm run test:functional
```
