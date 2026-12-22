# EcoLink AI — Failed Test Cases Analysis (Requirement Gaps)

This document describes the **6 failed test cases** in `test_cases/functional/`. Each failure is a **genuine requirement gap** derived from the SRS and security specifications—not a synthetic failure—where the current backend implementation is more lenient than required.

---

## Summary Table

| Test ID | Functional Requirement | Test File | Expected (SRS) | Actual Behavior | Root Cause Location |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `FR01-GAP-01` | FR01 – User Authentication | `functional/FR01_auth.test.js` | `200 OK` | `401 Unauthorized` | `backend/src/services/authService.js` |
| `FR01-GAP-02` | FR01 – User Registration | `functional/FR01_auth.test.js` | `400` / `422` | `201 Created` | `backend/src/controllers/authController.js` |
| `FR02-GAP-01` | FR02 – Donation Creation | `functional/FR02_donations.test.js` | `401` / `403` | `201 Created` | `backend/src/routes/donationRoutes.js` |
| `FR02-GAP-02` | FR02 – Donation Creation | `functional/FR02_donations.test.js` | `422` | `201 Created` | `backend/src/controllers/donationController.js` |
| `FR03-GAP-01` | FR03 – AI Matching | `functional/FR03_recommendations.test.js` | `401` / `403` | `200 OK` | `backend/src/routes/recommendationRoutes.js` |
| `FR05-GAP-01` | FR05 / Security – CORS | `functional/FR05_volunteer_tracking.test.js` | Untrusted origin blocked | Origin reflected | `backend/src/config/cors.js` |

---

## Detailed Breakdown of Failed Test Cases

### 1. `FR01-GAP-01` — Case-Insensitive Email Login Lookup
* **File:** `test_cases/functional/FR01_auth.test.js`
* **Test Input:** `POST /api/v1/auth/login` with `email: "Demo.Restaurant@Example.com"` when `"demo.restaurant@example.com"` is stored in `users`.
* **Expected (SRS):** `200 OK` (email addresses must be matched case-insensitively, consistent with registration normalizing emails to lowercase).
* **Actual Behavior:** Returns `401 Unauthorized` (`"Invalid email or password"`).
* **Root Cause:** `registerUser()` in `backend/src/services/authService.js` stores `email.trim().toLowerCase()`, whereas `authenticateUser()` passes the raw mixed-case email to `userRepo.findByEmail()` (`WHERE email = $1`) without lowercasing.

---

### 2. `FR01-GAP-02` — Password Complexity Enforcement on Registration
* **File:** `test_cases/functional/FR01_auth.test.js`
* **Test Input:** `POST /api/v1/auth/register` with weak password `"abcdef"` (all lowercase, no digits or special characters).
* **Expected (SRS):** `400 Bad Request` or `422 Unprocessable Entity` rejecting weak passwords.
* **Actual Behavior:** Returns `201 Created` and issues a JWT token.
* **Root Cause:** `registerSchema` in `backend/src/controllers/authController.js` only validates `z.string().min(6).max(128)` without enforcing uppercase, numeric, or special-character complexity.

---

### 3. `FR02-GAP-01` — Strict Restaurant RBAC on `POST /api/v1/donations`
* **File:** `test_cases/functional/FR02_donations.test.js`
* **Test Input:** Unauthenticated `POST /api/v1/donations` (no `Authorization: Bearer` token).
* **Expected (SRS):** `401 Unauthorized` or `403 Forbidden` (only authenticated `Restaurant` users should create donations).
* **Actual Behavior:** Returns `201 Created`.
* **Root Cause:** `backend/src/routes/donationRoutes.js` (line 11) uses `getCurrentUserOptional` instead of `requireRoles(ROLE_RESTAURANT)`, and `donationService.createDonation()` falls back to querying/seeding `restaurant@ecolink.ai` when `restaurantId` is `null`.

---

### 4. `FR02-GAP-02` — Positive Quantity & Future Expiry Validation
* **File:** `test_cases/functional/FR02_donations.test.js`
* **Test Input:** `POST /api/v1/donations` with `quantity: -5` and an `expiry_time` 1 hour in the past.
* **Expected (SRS):** `422 Unprocessable Entity` rejecting non-positive quantities and already-expired food.
* **Actual Behavior:** Returns `201 Created`.
* **Root Cause:** `createDonationSchema` in `backend/src/controllers/donationController.js` uses `z.coerce.number().int()` without `.positive()` and `Date.parse(val)` without verifying the timestamp is in the future.

---

### 5. `FR03-GAP-01` — Strict Restaurant RBAC on `POST /api/v1/recommendations/generate`
* **File:** `test_cases/functional/FR03_recommendations.test.js`
* **Test Input:** Unauthenticated `POST /api/v1/recommendations/generate` (no `Authorization: Bearer` token).
* **Expected (SRS):** `401 Unauthorized` or `403 Forbidden`.
* **Actual Behavior:** Returns `200 OK`, creates a fallback donation, and runs the MCDA engine.
* **Root Cause:** `backend/src/routes/recommendationRoutes.js` (lines 7–11) uses `getCurrentUserOptional` instead of `requireRoles(ROLE_RESTAURANT)`.

---

### 6. `FR05-GAP-01` — CORS Origin Whitelist Enforcement
* **File:** `test_cases/functional/FR05_volunteer_tracking.test.js`
* **Test Input:** `GET /` with header `Origin: http://malicious-site.com`.
* **Expected (Security SRS):** The `Access-Control-Allow-Origin` header must **not** echo `http://malicious-site.com` (untrusted origins must be blocked by a whitelist).
* **Actual Behavior:** Response includes `Access-Control-Allow-Origin: http://malicious-site.com`.
* **Root Cause:** `backend/src/config/cors.js` (lines 3–8) configures `cors({ origin: true, credentials: true })`, which reflects any arbitrary `Origin` header.
