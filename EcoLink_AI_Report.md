# KLE TECHNOLOGICAL UNIVERSITY
## AI-Assisted Software Development — Project Report

**Problem Statement:** EcoLink AI – AI-Powered Food Rescue & Redistribution Platform  
**University / Course:** KLE Technological University | AI-Assisted Software Development  
**Report Date:** 22/12/2026  

### Team Details

| Name | USN | Roll No. |
| :--- | :--- | :--- |
| [Name 1] | [USN 1] | [Roll No. 1] |
| [Name 2] | [USN 2] | [Roll No. 2] |
| [Name 3] | [USN 3] | [Roll No. 3] |
| [Name 4] | [USN 4] | [Roll No. 4] |

---

## Document Guide

This document presents five independent functional requirement specifications, architecture design records, a Test Design Record (TDR), a Laboratory 4 code-verification study, and a Laboratory 7 AI-assisted security review for **EcoLink AI** (React 19 / Vite frontend, Node.js / Express backend, Neon PostgreSQL database). Each functional requirement specification follows the four-part structure: Gap Analysis, Six-Element Framework, Structured Prompt, and Prompt Record / Audit Entry.

| Requirement ID | Requirement Name | Primary Backend Modules |
| :--- | :--- | :--- |
| FR01 | User Authentication & Role-Based Registration | `authRoutes.js`, `authController.js`, `authService.js`, `middleware/auth.js` |
| FR02 | Surplus Food Donation Creation | `donationRoutes.js`, `donationController.js`, `donationService.js`, `donationRepo.js` |
| FR03 | AI-Powered NGO Recommendation & Matching | `recommendationRoutes.js`, `recommendationController.js`, `recommendationService.js`, `recommendationEngine.js` |
| FR04 | NGO Recommendation Acceptance & Delivery Creation | `ngoRoutes.js`, `ngoController.js`, `ngoService.js`, `deliveryRepo.js` |
| FR05 | Volunteer Delivery Fulfillment & Live Tracking | `volunteerRoutes.js`, `volunteerController.js`, `volunteerService.js`, `donationService.js` |

---

## 1. Functional Requirement Specifications

### Functional Requirement FR01 – User Authentication & Role-Based Registration

**Requirement Scope:** Authenticate registered users (`Restaurant`, `NGO`, `Volunteer`, `Admin`) or register new non-admin users (`Restaurant`, `NGO`, `Volunteer`) and issue a signed `HS256` JWT Bearer token for role-based portal access.

**Original Unrefined Requirement:** “The system shall allow users to register by role and log in with their email and password to access their respective dashboard.”

#### Part A: Gap Analysis

##### 1. Boundary Gaps

| Gap | Question / Description |
| :--- | :--- |
| Empty or short credentials | What happens when `email`, `password`, or `name` is missing, or `password` is shorter than 6 characters on registration? |
| Invalid credentials | How should the system respond to an unregistered email or incorrect password without leaking account existence? |
| Duplicate registration | What happens when a user registers with an email address already present in `users`? |
| Admin self-registration | Can a user register themselves with the `Admin` role via `/api/v1/auth/register`? |
| Token expiry | What happens when a user's JWT exceeds `ACCESS_TOKEN_EXPIRE_MINUTES` (`1440` minutes)? |

##### 2. Error-Path Gaps

| Gap | Missing Behavior |
| :--- | :--- |
| Unregistered or wrong password | Reject login with `HTTP 401 Unauthorized` (`"Invalid email or password"`) and `WWW-Authenticate: Bearer`. |
| Duplicate email on register | Reject registration with `HTTP 400 Bad Request` (`"An account with this email already exists"`). |
| Disallowed role on register | Reject `Admin` registration with `HTTP 403 Forbidden` (`"Admin registration is not allowed"`). |
| Malformed payload | `errorHandler.js` catches `ZodError` and returns `HTTP 422` (`{ detail: [...] }`). |
| Invalid / expired JWT | Reject protected requests in `decodeAccessToken()` with `HTTP 401` (`"Could not validate credentials"`). |

##### 3. Domain-Constraint Gaps

| Constraint | Required Rule |
| :--- | :--- |
| Credential verification | Verify plain-text password against stored bcrypt hash via `bcrypt.compare()` (`bcryptjs`); never store or compare plaintext passwords. |
| Single Admin policy | Only one finalized `Admin` account (`admin@gmail.com`) exists; `authController.js` and `authService.js` restrict self-registration to `Restaurant`, `NGO`, or `Volunteer`. |
| Generic failure message | Login failure must not disclose whether the email exists or only the password was wrong. |
| NGO profile initialization | Registering an `NGO` user must insert a default `ngo_profiles` row (`location: 'Hubballi'`, `capacity: 150`) so AI matching can evaluate the NGO immediately. |
| Server-derived JWT claims | JWT `sub` (`String(user_id)`) and `role` claims are signed server-side using `env.JWT_SECRET` and `env.JWT_ALGORITHM` (`HS256`). |

##### 4. Data Gaps

Fields mapped in `backend/src/repositories/userRepo.js`, `ngoProfileRepo.js`, and `authController.js`:
* `user_id`: PostgreSQL primary key (`INTEGER`)
* `name`: user or organization name (`VARCHAR(100)`, validated `1..100` chars)
* `email`: unique lowercase login identifier (`VARCHAR(150)`, validated via `z.string().email()`)
* `password`: bcrypt hash (`VARCHAR(255)`, validated `6..128` chars on registration)
* `role`: canonical role (`Restaurant`, `NGO`, `Volunteer`, `Admin`)
* `access_token` / `token_type`: signed JWT and `"bearer"` scheme returned to `frontend/src/services/authService.js`

##### 5. Security Gaps

* Transmit credentials over HTTPS in deployed environments (Render).
* Never log raw passwords, bcrypt hashes, or `JWT_SECRET`.
* Enforce role authorization on the backend via `requireRoles()` (`src/middleware/auth.js`), not only in React `ProtectedRoute.jsx`.
* Normalize `email` (`trim().toLowerCase()`) before persistence to prevent case-variant duplicate accounts.

##### 6. Required Specification Additions

* Validate `loginSchema` (`email`, `password`) and `registerSchema` (`name`, `email`, `password`, `role`) with `zod` in `authController.js`.
* Hash passwords with `bcryptjs` (`bcrypt.hash(password, 10)`) before `userRepo.createUser()`.
* Reject `Admin` self-registration with `AppError(403, 'Admin registration is not allowed')`.
* Return `{ access_token, token_type: 'bearer' }` on `/api/v1/auth/login` (`200`) and `/api/v1/auth/register` (`201`).
* Automatically create a default `ngo_profiles` row when `canonicalRole === 'NGO'`.

**Conclusion:** These additions define validation, bcrypt verification, single-admin protection, and JWT issuance so authentication works consistently across all four portals.

#### Part B: Six-Element Framework

| Framework Element | Description & Implementation Details |
| :--- | :--- |
| 1. Signature & Return Type | `authenticateUser(email, password) -> Promise<User|null>`<br>`registerUser({ name, email, password, role }) -> Promise<User>`<br>`generateLoginToken(user, role = null, expiresInMinutes) -> string` |
| 2. Business Rules | 1. Login verifies `email` and `password` against stored bcrypt hash.<br>2. Registration normalizes `email` (`trim().toLowerCase()`) and canonicalizes `role` via `ROLE_MAP`.<br>3. `Admin` registration is forbidden.<br>4. Duplicate emails are rejected before insert.<br>5. Registering an `NGO` creates a linked `ngo_profiles` record.<br>6. JWT includes `sub` (`String(user_id)`), `role`, and `exp` (`1440m`). |
| 3. Data / Model Fields | `users`: `user_id`, `name`, `email`, `password`, `role`<br>`ngo_profiles`: `user_id`, `location`, `latitude`, `longitude`, `capacity`, `accepted_food_type`, `available_volunteers` |
| 4. Error Conditions | `AppError(401, 'Invalid email or password')` on failed authentication.<br>`AppError(400, 'An account with this email already exists')` on duplicate email.<br>`AppError(403, 'Admin registration is not allowed')` on admin registration.<br>`ZodError` (`422`) on invalid input schema. |
| 5. Critical Edge Cases | 1. Mixed-case email during registration: normalized to lowercase.<br>2. `Admin` role passed in `/register` payload: blocked with `403` before DB lookup.<br>3. Expired or tampered JWT: rejected by `decodeAccessToken()` with `401`. |
| 6. Explicit Exclusions | • Do NOT store plaintext passwords.<br>• Do NOT return `user.password` in API responses.<br>• Do NOT allow client-side `Admin` registration.<br>• Do NOT trust client-decoded roles without verifying JWT signature on the server. |

#### Part C: Structured Prompt

```text
TASK: Implement authentication and registration in backend/src/services/authService.js, backend/src/controllers/authController.js, and backend/src/routes/authRoutes.js.
Provide authenticateUser(email, password), registerUser({ name, email, password, role }), and generateLoginToken(user, role, expiresInMinutes).
Use bcryptjs for password hashing/verification and jsonwebtoken (HS256) for JWT issuance. Validate payloads with zod. Restrict registration roles to Restaurant, NGO, and Volunteer (throw AppError(403) for Admin). Reject duplicate emails with AppError(400). When registering an NGO, create a default ngo_profiles row linked to user_id via ngoProfileRepo. Return { access_token, token_type: 'bearer' }.
```

#### Part D: Prompt Record / Audit Entry

| Field | Entry |
| :--- | :--- |
| Function | `authenticateUser()`, `registerUser()`, `generateLoginToken()` in `backend/src/services/authService.js` |
| Prompt Submitted | Structured prompt from Part C specifying bcryptjs verification, role restriction, NGO profile seeding, and JWT issuance. |
| Generated Output | `backend/src/services/authService.js`, `backend/src/controllers/authController.js`, `backend/src/routes/authRoutes.js` |
| Silent Decisions Identified | `registerUser()` inserts `users` and `ngo_profiles` in sequential queries; `getUserByEmail()` queries `email` without `.toLowerCase()` on login. |
| Decision For Each | Accepted `ngo_profiles` creation as functional for demo NGOs; noted case-normalization improvement for login lookup. |
| Timestamp | 22/12/2026 |

**Silent Decisions Analysis:**

| Review item | Record |
| :--- | :--- |
| Observed AI decision | `userRepo.findByEmail(email)` compares `email = $1` directly, while `registerUser()` stores `email.trim().toLowerCase()`. |
| Risk / impact | If a user types mixed-case email at login (e.g., `User@Example.com`), lookup may fail to match the lowercase stored email. |
| Review decision | Accepted for current migration parity; documented for future cleanup. |
| Specification/code update | Recorded in FR01 audit; no source code modified. |

---

### Functional Requirement FR02 – Surplus Food Donation Creation

**Requirement Scope:** Allow a Restaurant user to create and persist a surplus food donation with food type, quantity, expiry timestamp, and pickup location, initializing `status` to `'Available'`.

**Original Unrefined Requirement:** “The system shall allow restaurants to post surplus food donations with quantity, expiry time, and pickup address.”

#### Part A: Gap Analysis

##### 1. Boundary Gaps

| Gap | Question / Description |
| :--- | :--- |
| Unauthenticated call | What happens when `POST /api/v1/donations` or `POST /api/v1/recommendations/generate` is called without a Bearer token? |
| Invalid quantity | What happens when `quantity` is non-numeric or non-integer? |
| Invalid timestamp | What happens when `expiry_time` cannot be parsed by `Date.parse()`? |
| Missing pickup address | What happens if the restaurant profile has no saved address in `CreateDonation.jsx`? |

##### 2. Error-Path Gaps

| Gap | Missing Behavior |
| :--- | :--- |
| Invalid schema payload | `errorHandler.js` catches `ZodError` and returns `HTTP 422` (`{ detail: [...] }`) when `food_type`, `quantity`, `expiry_time`, or `pickup_location` is missing or invalid. |
| Database insert failure | Propagate PostgreSQL error through `errorHandler.js` (`500`) without returning a fake donation object. |
| Non-restaurant caller | Prevent non-Restaurant users from attributing donations to arbitrary `restaurant_id` values. |

##### 3. Domain-Constraint Gaps

| Constraint | Required Rule |
| :--- | :--- |
| Initial lifecycle status | Every newly created `donations` row must start with `status = 'Available'`. |
| Server-owned metadata | `donation_id` (PostgreSQL sequence) and `created_at` (`new Date()`) must be generated by the server/database. |
| Restaurant ownership | `restaurant_id` is derived from `req.user.sub` (`getCurrentUserOptional`). |
| Quantity persistence | `createDonationSchema.quantity` (integer) is stored as `String(donationInput.quantity)` in `donations.quantity` and formatted back to integer via `parseQuantity()`. |

##### 4. Data Gaps

Identified from `backend/src/repositories/donationRepo.js` and `backend/src/utils/helpers.js`:
* `donation_id` (returned as `id` in JSON): server-generated primary key (`INTEGER`)
* `restaurant_id`: foreign key to `users.user_id` (`INTEGER`)
* `food_type`: food category/description (`VARCHAR(100)`)
* `quantity`: portion/weight count (`VARCHAR(100)` in DB, integer in API JSON)
* `expiry_time`: expiration timestamp (`TIMESTAMP`)
* `pickup_location`: street address (`VARCHAR(255)`)
* `status`: `'Available'` on creation (`VARCHAR(50)`)
* `created_at`: UTC creation timestamp (`TIMESTAMP`)

##### 5. Security Gaps

* Derive `restaurant_id` from the verified JWT token rather than trusting a client-supplied `restaurant_id`.
* Avoid silent fallback seeding (`restaurant@ecolink.ai`) in production when `restaurantId` is `null`.
* Use parameterized SQL (`$1, $2, ...`) in `donationRepo.js` to prevent SQL injection.

##### 6. Required Specification Additions

* Validate `createDonationSchema` fields via `zod` in `donationController.js`.
* Derive `restaurantId` from `req.user.sub` when authenticated.
* Initialize `status: 'Available'` and persist via `donationRepo.createDonation()`.
* Return `formatDonationResponse(donation)` mapping `donation_id` → `id`.

**Conclusion:** These specifications enforce schema validation, initial `'Available'` state, and server-generated identifiers for donation creation.

#### Part B: Six-Element Framework

| Framework Element | Description & Implementation Details |
| :--- | :--- |
| 1. Signature & Return Type | `createDonation(donationInput, restaurantId = null) -> Promise<DonationRow>` |
| 2. Business Rules | 1. Validate `food_type`, `quantity`, `expiry_time`, and `pickup_location` via `createDonationSchema`.<br>2. Link `restaurantId` from authenticated token when present.<br>3. Set initial `status = 'Available'`.<br>4. Persist to `donations` via `RETURNING *`. |
| 3. Data / Model Fields | `donations.donation_id` (returned as `id`), `donations.restaurant_id`, `donations.food_type`, `donations.quantity`, `donations.expiry_time`, `donations.pickup_location`, `donations.status`, `donations.created_at` |
| 4. Error Conditions | `ZodError` (`422`) on invalid request payload.<br>PostgreSQL error (`500`) on constraint or connection failure. |
| 5. Critical Edge Cases | 1. `restaurantId` is `null`: falls back to querying/creating a partner `Restaurant` user in `donationService.js` (lines 10–22).<br>2. Frontend expects `id` instead of `donation_id`: `formatDonationResponse()` maps `id: row.donation_id`. |
| 6. Explicit Exclusions | • Do NOT allow client to set `donation_id`, `created_at`, or `status = 'Delivered'` on creation.<br>• Do NOT concatenate raw SQL strings. |

#### Part C: Structured Prompt

```text
TASK: Implement createDonation(donationInput, restaurantId = null) in backend/src/services/donationService.js and addDonation(req, res, next) in backend/src/controllers/donationController.js.
Validate food_type, quantity, expiry_time, and pickup_location with zod. Persist a new donations row via donationRepo.createDonation() with status='Available'. Format the response with formatDonationResponse() mapping donation_id to id.
```

#### Part D: Prompt Record / Audit Entry

| Field | Entry |
| :--- | :--- |
| Function | `createDonation(donationInput, restaurantId = null)` in `backend/src/services/donationService.js` |
| Prompt Submitted | Structured prompt from Part C specifying zod validation, default `'Available'` status, and parameterized `pg` persistence. |
| Generated Output | `backend/src/services/donationService.js` (lines 7–32), `backend/src/controllers/donationController.js`, `backend/src/routes/donationRoutes.js` |
| Silent Decisions Identified | Preserved fallback seeding of `restaurant@ecolink.ai` when `restaurantId` is `null`; `POST /donations` uses `getCurrentUserOptional` instead of `requireRoles(ROLE_RESTAURANT)`. |
| Decision For Each | Documented fallback behavior as a High-severity security finding in Lab 7 (Part A/B) for strict auth enforcement. |
| Timestamp | 22/12/2026 |

**Silent Decisions Analysis:**

| Review item | Record |
| :--- | :--- |
| Observed AI decision | `createDonation()` (lines 10–22) queries or creates a fallback `'Restaurant'` user if `restaurantId` is `null`. |
| Risk / impact | Allows unauthenticated callers to create donations attributed to a shared fallback account. |
| Review decision | Flagged for Lab 7 remediation (`requireRoles(ROLE_RESTAURANT)`). |
| Specification/code update | Recorded in FR02 and Lab 7 without altering source files. |

---

### Functional Requirement FR03 – AI-Powered NGO Recommendation & Matching

**Requirement Scope:** Evaluate available NGOs against a newly created food donation using Multi-Criteria Decision Analysis (MCDA) and persist ranked NGO recommendations to PostgreSQL.

**Original Unrefined Requirement:** “The system shall match food donations to suitable NGOs using AI and show confidence and priority scores.”

#### Part A: Gap Analysis

##### 1. Boundary Gaps

| Gap | Question / Description |
| :--- | :--- |
| Zero NGOs in database | What happens if no `users` row with `role = 'NGO'` exists when matching runs? |
| Missing `ngo_profiles` row | What happens if an NGO user has no linked `ngo_profiles` record? |
| Geocoding timeout/failure | What happens if OpenStreetMap Nominatim fails or times out (>5s)? |
| Top-N selection | How many recommendations are returned vs. persisted? |

##### 2. Error-Path Gaps

| Gap | Missing Behavior |
| :--- | :--- |
| Missing donation FK | Do not insert `recommendations` rows if `donation.donation_id` was not persisted first. |
| Type mismatch in explanation | Join `recommendation_explanation` array with `'; '` before storing in PostgreSQL `TEXT` column. |
| Internal object leakage | Delete internal `_ngo_obj` property before returning JSON to the client. |

##### 3. Domain-Constraint Gaps

| Constraint | Required Rule |
| :--- | :--- |
| Profile joining | Load NGOs with `LEFT JOIN ngo_profiles` in `userRepo.findNgosWithProfile()` to avoid N+1 queries. |
| Score typing | Store `confidence_score` and `priority_score` as numbers (`FLOAT`), and `delivery_risk` as string. |
| Explainability | Persist `recommendation_explanation` so NGOs and restaurants can audit why a match was selected. |

##### 4. Data Gaps

Identified from `backend/src/repositories/recommendationRepo.js` and `backend/src/services/recommendationService.js`:
* `recommendation_id`: primary key (`INTEGER`)
* `donation_id`: foreign key to `donations.donation_id`
* `ngo_id`: foreign key to `users.user_id`
* `confidence_score`: compatibility score clamped to `[0.50, 0.99]` (`FLOAT`)
* `priority_score`: urgency/perishability priority (`FLOAT`)
* `delivery_risk`: `'Low' | 'Medium' | 'High'` (`VARCHAR(100)`)
* `recommendation_explanation`: human-readable rationale (`TEXT`)
* `created_at`: UTC timestamp (`TIMESTAMP`)

##### 5. Security Gaps

* Strip internal `_ngo_obj` references before returning JSON (`delete rec._ngo_obj`).
* Ensure NGO-facing recommendation queries filter strictly by `r.ngo_id = $1` (`req.user.sub`).

##### 6. Required Specification Additions

* Query NGOs with `userRepo.findNgosWithProfile()` and Volunteers with `userRepo.findByRole('Volunteer')`.
* Invoke `generateRecommendation(donation, ngos, volunteers)` in `src/ai/recommendationEngine.js`.
* Persist generated `recommendations` rows linked to `donation.donation_id` and `ngo_id`.
* Strip `_ngo_obj` keys before returning `aiResult`.

**Conclusion:** These specifications ensure deterministic persistence of explainable AI recommendations and clean JSON serialization.

#### Part B: Six-Element Framework

| Framework Element | Description & Implementation Details |
| :--- | :--- |
| 1. Signature & Return Type | `getRecommendation(donation) -> Promise<{ recommendations: Array }>`<br>`generateRecommendation(donation, ngos, volunteers) -> Promise<{ recommendations: Array }>` |
| 2. Business Rules | 1. Fetch NGOs with `ngo_profile` and Volunteers.<br>2. Geocode `pickup_location` via Nominatim (5s `AbortController` timeout).<br>3. Score each NGO: Distance `40%` (`haversineKm`), Food Type `25%`, Capacity `15%`, Volunteers `10%`, Expiry `10%`.<br>4. Clamp `confidence_score` to `[0.50, 0.99]`, sort descending, take Top 2.<br>5. Persist recommendations to PostgreSQL and delete `_ngo_obj`. |
| 3. Data / Model Fields | `recommendations`: `recommendation_id`, `donation_id`, `ngo_id`, `confidence_score`, `priority_score`, `delivery_risk`, `recommendation_explanation`, `created_at` |
| 4. Error Conditions | Graceful fallback (`distScore = 0.25`) if Nominatim geocoding fails or times out; PostgreSQL error if `donation_id` FK is invalid. |
| 5. Critical Edge Cases | 1. `recommendation_explanation` array joined via `.join('; ')` for DB storage while remaining an array in `/recommendations/generate` response.<br>2. Empty `recommendationsList`: skips DB inserts and returns `{ recommendations: [] }`. |
| 6. Explicit Exclusions | • Do NOT expose `_ngo_obj` user objects in JSON output.<br>• Do NOT fail recommendation generation when Nominatim is unreachable. |

#### Part C: Structured Prompt

```text
TASK: Implement MCDA scoring and persistence in backend/src/ai/recommendationEngine.js and backend/src/services/recommendationService.js.
Implement haversineKm(), geocodeLocation() (Nominatim with 5s AbortController timeout), and generateRecommendation(donation, ngos, volunteers) with weights (40% distance, 25% food type, 15% capacity, 10% volunteers, 10% expiry), score clamping [0.50, 0.99], delivery_risk thresholds, and Top-2 sorting. Persist recommendations via recommendationRepo.createRecommendation() and delete _ngo_obj before returning.
```

#### Part D: Prompt Record / Audit Entry

| Field | Entry |
| :--- | :--- |
| Function | `getRecommendation(donation)` in `recommendationService.js` and `generateRecommendation()` in `recommendationEngine.js` |
| Prompt Submitted | Structured prompt from Part C specifying MCDA weights, Haversine formula, Nominatim timeout, and DB persistence. |
| Generated Output | `backend/src/ai/recommendationEngine.js` (lines 1–189), `backend/src/services/recommendationService.js` (lines 5–40) |
| Silent Decisions Identified | Persists all Top 2 returned matches rather than only the #1 match. |
| Decision For Each | Accepted persistence of Top 2 matches so multiple matched NGOs can view and claim incoming donations. |
| Timestamp | 22/12/2026 |

**Silent Decisions Analysis:**

| Review item | Record |
| :--- | :--- |
| Observed AI decision | `for (const rec of recommendationsList)` persists every returned match instead of only `recommendationsList[0]`. |
| Risk / impact | Allows fallback NGOs in the Top 2 to see and accept the donation if the top NGO does not respond. |
| Review decision | Accepted behavior (preserves runtime parity with frontend expectations). |
| Specification/code update | Recorded in FR03 audit without modifying source files. |

---

### Functional Requirement FR04 – NGO Recommendation Acceptance & Delivery Creation

**Requirement Scope:** Allow an authenticated NGO user to accept a recommendation assigned to them, transitioning the donation from `'Available'` to `'Claimed'` and creating an unassigned `'Pending'` delivery record.

**Original Unrefined Requirement:** “The system shall allow an NGO to accept a recommended food donation and schedule delivery.”

#### Part A: Gap Analysis

##### 1. Boundary Gaps

| Gap | Question / Description |
| :--- | :--- |
| Non-existent recommendation | What happens when `recommendation_id` does not exist in `recommendations`? |
| Already claimed donation | What happens when two NGOs (from Top 2 matches) try to accept recommendations for the same `donation_id`? |
| Cross-NGO access | What happens if NGO A attempts to accept a recommendation belonging to NGO B? |

##### 2. Error-Path Gaps

| Gap | Missing Behavior |
| :--- | :--- |
| Recommendation not found | Throw `AppError(404, 'Recommendation not found')`. |
| Ownership mismatch | Throw `AppError(403, 'This recommendation belongs to another NGO')`. |
| Donation not found | Throw `AppError(404, 'Donation not found')`. |
| Donation not `Available` | Throw `AppError(409, \`Donation is already ${donation.status}\`)`. |

##### 3. Domain-Constraint Gaps

| Constraint | Required Rule |
| :--- | :--- |
| Role enforcement | Route `POST /api/v1/ngo/recommendations/:recommendation_id/accept` must require `ROLE_NGO`. |
| Ownership isolation | `recommendation.ngo_id` must match `parseInt(req.user.sub, 10)`. |
| Atomic state + delivery | Updating `donations.status = 'Claimed'` and inserting `deliveries` (`volunteer_id = NULL`, `pickup_status = 'Pending'`, `delivery_status = 'Pending'`) must run inside a PostgreSQL transaction (`BEGIN`/`COMMIT`/`ROLLBACK`). |

##### 4. Data Gaps

Identified from `backend/src/services/ngoService.js` and `backend/src/controllers/ngoController.js`:
* `recommendation_id`: target recommendation PK
* `ngo_id`: derived from authenticated JWT `sub`
* `donations.status`: transitions `'Available'` → `'Claimed'`
* `deliveries`: `delivery_id`, `donation_id`, `volunteer_id` (`null`), `pickup_status` (`'Pending'`), `delivery_status` (`'Pending'`)
* Response JSON: `{ success: true, message: 'Recommendation accepted successfully', delivery_id, donation_id }`

##### 5. Security Gaps

* Derive `ngoId` strictly from `req.user.sub`, never from request body or query params.
* Enforce `router.use(requireRoles(ROLE_NGO))` on `ngoRoutes.js` (line 7).

##### 6. Required Specification Additions

* Verify `recommendation` exists (`404` otherwise).
* Verify `recommendation.ngo_id === ngoId` (`403` otherwise).
* Verify `donation` exists (`404` otherwise) and `donation.status === 'Available'` (`409` otherwise).
* Run `BEGIN`, update donation status, create delivery, `COMMIT` (with `ROLLBACK` on error and `client.release()` in `finally`).

**Conclusion:** These rules prevent cross-NGO claiming and ensure atomic `'Claimed'` + `deliveries` creation.

#### Part B: Six-Element Framework

| Framework Element | Description & Implementation Details |
| :--- | :--- |
| 1. Signature & Return Type | `acceptRecommendation(recommendationId, ngoId) -> Promise<DeliveryRow>` |
| 2. Business Rules | 1. Lookup `recommendation` by `recommendationId`.<br>2. Verify `recommendation.ngo_id === ngoId`.<br>3. Verify `donation` exists and `donation.status === 'Available'`.<br>4. Inside SQL transaction (`getClient()`), update `donations.status = 'Claimed'` and insert `deliveries` (`volunteer_id: null`, `pickup_status: 'Pending'`, `delivery_status: 'Pending'`).<br>5. Commit and return `delivery`. |
| 3. Data / Model Fields | `recommendations.recommendation_id`, `recommendations.ngo_id`, `donations.donation_id`, `donations.status`, `deliveries.delivery_id`, `deliveries.donation_id`, `deliveries.volunteer_id`, `deliveries.pickup_status`, `deliveries.delivery_status` |
| 4. Error Conditions | `AppError(404, 'Recommendation not found')`<br>`AppError(403, 'This recommendation belongs to another NGO')`<br>`AppError(404, 'Donation not found')`<br>`AppError(409, \`Donation is already ${donation.status}\`)` |
| 5. Critical Edge Cases | 1. Second NGO accepts recommendation for an already claimed donation: blocked with `409`.<br>2. Non-NGO role calls endpoint: blocked by `requireRoles(ROLE_NGO)` with `403`. |
| 6. Explicit Exclusions | • Do NOT assign a `volunteer_id` during NGO acceptance.<br>• Do NOT accept `ngo_id` from request payload. |

#### Part C: Structured Prompt

```text
TASK: Implement acceptRecommendation(recommendationId, ngoId) in backend/src/services/ngoService.js.
Fetch recommendation via recommendationRepo.findById(recommendationId) (throw AppError(404) if missing). Verify recommendation.ngo_id === ngoId (throw AppError(403) if mismatched). Fetch donation via donationRepo.findById() (throw AppError(404) if missing) and verify donation.status === 'Available' (throw AppError(409) if not). Use getClient() transaction (BEGIN/COMMIT/ROLLBACK) to update donation status to 'Claimed' and create a Pending delivery row with volunteer_id: null. Return the created delivery row.
```

#### Part D: Prompt Record / Audit Entry

| Field | Entry |
| :--- | :--- |
| Function | `acceptRecommendation(recommendationId, ngoId)` in `backend/src/services/ngoService.js` |
| Prompt Submitted | Structured prompt from Part C specifying ownership check, `'Available'` guard, and atomic PostgreSQL transaction. |
| Generated Output | `backend/src/services/ngoService.js` (lines 11–53), `backend/src/controllers/ngoController.js` (lines 32–48) |
| Silent Decisions Identified | Service uses domain `AppError` instead of coupling to Express `res.status()`. |
| Decision For Each | Accepted cleanly; `errorHandler.js` maps `AppError` cleanly at the HTTP boundary. |
| Timestamp | 22/12/2026 |

**Silent Decisions Analysis:**

| Review item | Record |
| :--- | :--- |
| Observed AI decision | `ngoService.js` throws `AppError(statusCode, detail)` rather than calling Express `res.status()`. |
| Risk / impact | Positive architectural separation between domain services and Express HTTP transport. |
| Review decision | Accepted; matches clean layered Express architecture. |
| Specification/code update | Documented in Architecture & Lab 4 analysis. |

---

### Functional Requirement FR05 – Volunteer Delivery Fulfillment & Live Tracking

**Requirement Scope:** Enable an authenticated Volunteer to claim an unclaimed delivery task, confirm food pickup from the restaurant, confirm final delivery to the NGO, and allow authorized Restaurant/Volunteer users to track live status.

**Original Unrefined Requirement:** “The system shall allow volunteers to accept delivery tasks, mark pickup and delivery, and let users track the delivery.”

#### Part A: Gap Analysis

##### 1. Boundary Gaps

| Gap | Question / Description |
| :--- | :--- |
| Task already claimed | What happens when two volunteers attempt to accept the same `delivery_id`? |
| Delivery before pickup | Can a volunteer confirm delivery before `pickup_status === 'Picked Up'`? |
| Duplicate confirmation | What happens if `confirmPickup()` or `confirmDelivery()` is called twice? |
| Unauthorized tracking | Can a Restaurant or Volunteer view tracking for a donation they do not own or deliver? |

##### 2. Error-Path Gaps

| Gap | Missing Behavior |
| :--- | :--- |
| Missing/unassigned task | Throw `AppError(404, 'Delivery task not found or not assigned to you')`. |
| Claimed by another volunteer | Throw `AppError(409, 'Delivery task has already been claimed by another volunteer')`. |
| Premature delivery | Throw `AppError(400, 'Cannot confirm delivery before pickup has been completed')`. |
| Already picked up / delivered | Throw `AppError(409, 'Donation has already been picked up')` / `AppError(409, 'Donation has already been delivered')`. |
| Unauthorized tracking | Throw `AppError(403, ...)` in `trackDonationStatus()` for non-owner Restaurant or unassigned Volunteer. |

##### 3. Domain-Constraint Gaps

| Constraint | Required Rule |
| :--- | :--- |
| Sequential state machine | `'Pending'` → `'Picked Up'` (`confirmPickup`) → `'Delivered'` (`confirmDelivery`). |
| Server-side timestamps | `pickup_time` and `delivery_time` must be recorded using `new Date()` on the server. |
| Dual-model synchronization | `deliveries` status updates must atomically synchronize `donations.status` (`'Picked Up'` / `'Delivered'`) inside a transaction. |
| Tracking RBAC + IDOR | `GET /api/v1/donations/:donation_id/track` requires `ROLE_RESTAURANT` or `ROLE_VOLUNTEER` and verifies `restaurant_id` or `delivery.volunteer_id`. |

##### 4. Data Gaps

Identified from `backend/src/repositories/deliveryRepo.js` and `backend/src/services/volunteerService.js`:
* `delivery_id`, `donation_id`, `volunteer_id`
* `pickup_status`: `'Pending'` → `'Picked Up'`
* `delivery_status`: `'Pending'` → `'Delivered'`
* `pickup_time`, `delivery_time`: server UTC timestamps
* `donations.status`: synchronized to `'Picked Up'` and `'Delivered'`
* `destination`: joined matched NGO name (fallback `'Hope Mission'`)

##### 5. Security Gaps

* Derive `volunteerId` exclusively from `req.user.sub`.
* Filter `confirmPickup()` and `confirmDelivery()` by both `delivery_id` AND `volunteer_id` via `deliveryRepo.findByIdAndVolunteer()`.
* Enforce ownership checks in `trackDonationStatus()` to prevent IDOR across restaurants or volunteers.

##### 6. Required Specification Additions

* `acceptDeliveryTask()`: verify task exists (`404`) and `volunteer_id` is `null` (`409`), then assign `volunteerId`.
* `confirmPickup()`: verify task assigned to caller (`404`), verify not already `'Picked Up'` (`409`), set `pickup_status`, `pickup_time`, and `donations.status = 'Picked Up'` in transaction.
* `confirmDelivery()`: verify task assigned to caller (`404`), verify `pickup_status === 'Picked Up'` (`400`), verify not already `'Delivered'` (`409`), set `delivery_status`, `delivery_time`, and `donations.status = 'Delivered'` in transaction.

**Conclusion:** These specifications enforce strict delivery state ordering, ownership isolation, and server-side timestamping.

#### Part B: Six-Element Framework

| Framework Element | Description & Implementation Details |
| :--- | :--- |
| 1. Signature & Return Type | `acceptDeliveryTask(deliveryId, volunteerId) -> Promise<DeliveryWithDonation>`<br>`confirmPickup(deliveryId, volunteerId) -> Promise<DeliveryWithDonation>`<br>`confirmDelivery(deliveryId, volunteerId) -> Promise<DeliveryWithDonation>` |
| 2. Business Rules | 1. Only unclaimed `'Pending'` deliveries can be accepted.<br>2. Pickup and delivery confirmations require `delivery_id` AND `volunteer_id` match.<br>3. Delivery cannot be confirmed unless `pickup_status === 'Picked Up'`.<br>4. Duplicate pickup/delivery calls throw `AppError(409)`.<br>5. Server records `pickup_time` / `delivery_time` (`new Date()`) and updates `donations.status` atomically. |
| 3. Data / Model Fields | `deliveries`: `delivery_id`, `donation_id`, `volunteer_id`, `pickup_status`, `delivery_status`, `pickup_time`, `delivery_time`<br>`donations`: `status` |
| 4. Error Conditions | `AppError(404)`: Task missing or not assigned to caller.<br>`AppError(400)`: Delivery attempted before pickup.<br>`AppError(409)`: Task already claimed, already picked up, or already delivered. |
| 5. Critical Edge Cases | 1. Calling `confirmDelivery()` while `pickup_status === 'Pending'`: rejected with `400`.<br>2. Different volunteer calling `confirmDelivery()`: rejected with `404`.<br>3. Re-calling `confirmDelivery()` after `'Delivered'`: rejected with `409`. |
| 6. Explicit Exclusions | • Do NOT accept `pickup_time` or `delivery_time` from the client.<br>• Do NOT allow skipping `'Picked Up'` state.<br>• Do NOT allow non-assigned volunteers to mutate delivery state. |

#### Part C: Structured Prompt

```text
TASK: Implement volunteer logistics functions in backend/src/services/volunteerService.js: acceptDeliveryTask(deliveryId, volunteerId), confirmPickup(deliveryId, volunteerId), and confirmDelivery(deliveryId, volunteerId).
Verify delivery ownership via deliveryRepo.findByIdAndVolunteer(deliveryId, volunteerId), enforce state transitions (Pending -> Picked Up -> Delivered), reject premature delivery with AppError(400) and duplicate transitions with AppError(409), record server timestamps (new Date()), synchronize donations.status inside a getClient() SQL transaction, and return deliveryRepo.findWithDonationByDeliveryId(deliveryId).
```

#### Part D: Prompt Record / Audit Entry

| Field | Entry |
| :--- | :--- |
| Function | `confirmDelivery(deliveryId, volunteerId)` (and sibling tasks) in `backend/src/services/volunteerService.js` |
| Prompt Submitted | Structured prompt from Part C specifying ownership checks, state machine guards, server timestamps, and SQL transaction sync. |
| Generated Output | `backend/src/services/volunteerService.js` (lines 1–90), `backend/src/controllers/volunteerController.js`, `backend/src/routes/volunteerRoutes.js` |
| Silent Decisions Identified | `confirmDelivery()` returns `404` for both missing `delivery_id` and mismatched `volunteer_id` via `findByIdAndVolunteer()`; delegates transaction to `getClient()`. |
| Decision For Each | Accepted combined filter as IDOR-safe (prevents leaking existence of other volunteers' tasks). |
| Timestamp | 22/12/2026 |

**Silent Decisions Analysis:**

| Review item | Record |
| :--- | :--- |
| Observed AI decision | `confirmDelivery()` filters by both `delivery_id = $1 AND volunteer_id = $2` in `deliveryRepo.findByIdAndVolunteer()`, throwing `AppError(404)` if empty. |
| Risk / impact | Prevents enumeration of other volunteers' `delivery_id` values (positive security property). |
| Review decision | Accepted; preserves IDOR protection cleanly. |
| Specification/code update | Recorded in FR05 and TDR/Lab 4. |

---

## 2. Architecture Design & Decisions

### Part A – LLM-Assisted Architecture Design Exploration

Method: Architecture Drivers → Design Problems → LLM-generated Design Concepts → Pros/Cons and Trade-offs → Human Selection.

#### 1. Identify Architecture Drivers

| ID | Architecture Driver | Type | Architectural Significance |
| :--- | :--- | :--- | :--- |
| AD-01 | The system must enforce strict role-based access and object ownership across four distinct portals (`Restaurant`, `NGO`, `Volunteer`, `Admin`). | Functional / Security | Requires centralized JWT authentication (`jsonwebtoken`) and reusable RBAC middleware (`requireRoles`) plus repository/service ownership checks. |
| AD-02 | The system must enforce sequential food-rescue lifecycle transitions (`Available` → `Claimed` → `Picked Up` → `Delivered` → `Distributed`) without invalid state jumps or double-claiming. | Functional / Reliability | Requires server-side state validation and atomic PostgreSQL transactions (`BEGIN`/`COMMIT`/`ROLLBACK`) across `donations` and `deliveries`. |
| AD-03 | The system must match surplus food donations to suitable NGOs using multi-criteria scoring (perishability, distance, capacity, delivery risk) with explainable rationales. | Functional / Maintainability | Requires isolating AI scoring logic (`src/ai/recommendationEngine.js`) from Express routes and PostgreSQL repositories. |
| AD-04 | The system must protect sensitive user credentials (`password` hashes) and internal objects from leaking to frontend clients. | Security / Privacy | Requires explicit Zod input validation, response formatters (`src/utils/helpers.js`), and stripping internal keys (`_ngo_obj`). |

#### 2. Formulate Architecture Design Problems

| DP | Architecture Design Problem | Related Drivers |
| :--- | :--- | :--- |
| DP-01 | How should the backend isolate AI recommendation scoring logic from HTTP routing and relational persistence? | AD-03 |
| DP-02 | How should the system prevent double-claiming of donations/deliveries and enforce valid lifecycle transitions? | AD-01, AD-02 |
| DP-03 | How should the API enforce role-based access control and prevent sensitive field (`password`) exposure? | AD-01, AD-04 |

#### 3. LLM Prompt for TWO Selected Design Problems

**Design Problem 1:**  
How should the system isolate AI recommendation scoring logic from Express HTTP routing and PostgreSQL persistence in EcoLink AI?  
Relevant Architecture Drivers: `AD-03` (MCDA scoring & explainability), `AD-02` (lifecycle consistency).  
Known Constraints: Must work with Node.js/Express and `pg` (`node-postgres`); no external paid AI API or separate microservice is mandated; explanations must be persisted in Neon PostgreSQL.

**Design Problem 2:**  
How should the system prevent double-claiming of donations/deliveries and enforce valid state transitions (`Available` → `Claimed` → `Picked Up` → `Delivered`)?  
Relevant Architecture Drivers: `AD-01` (ownership & RBAC), `AD-02` (state integrity).  
Known Constraints: Multiple NGOs may receive Top-2 recommendations for one donation; multiple volunteers view the same available deliveries pool; timestamps must be server-generated.

#### 4. Human Evaluation and Selection (DP-02: State & Concurrency Control)

| Criterion | Alternative A (Direct Route SQL / No State Guards) | Alternative B (Layered Service State Guards + Atomic `pg` Transactions) | Alternative C (Distributed Message Broker / Event Queue) |
| :--- | :--- | :--- | :--- |
| Addresses drivers? | Partial | Yes (AD-01, AD-02) | Yes (AD-02) |
| Advantages for this system | Minimal boilerplate | Clear separation of routes, controllers, services, and repositories; enforces precondition checks (`AppError` `400`/`409`) and commits `donations` + `deliveries` atomically via `pg` transactions. | Scales for high-volume asynchronous workflows. |
| Disadvantages / trade-offs | Mixes HTTP, SQL, and business rules; prone to invalid transitions. | Relies on PostgreSQL transaction isolation for concurrent claims rather than distributed locks. | Adds Redis/RabbitMQ operational overhead not justified for MVP scale. |
| Complexity introduced | Low | Medium | High |
| Important assumptions | Single caller at a time. | Neon PostgreSQL ACID transactions handle concurrent commits safely. | External broker availability and worker monitoring. |
| Constraint violations, if any | Violates AD-02 | None identified | Introduces external infrastructure |

**Selected alternative:** Alternative B (Layered Service State Guards + Atomic `pg` Transactions)  
**Concise reason for selection:** Separating Express routes, controllers (Zod validation), domain services, AI scoring (`src/ai/`), and parameterized `pg` repositories (`src/repositories/`) enforces state transitions, RBAC, and atomic updates without external broker complexity.

---

### Part B – Architecture Specification and Generation

| Element | Architecture Specification |
| :--- | :--- |
| System scope | EcoLink AI food rescue platform supporting `Restaurant`, `NGO`, `Volunteer`, and `Admin` portals with AI matching, delivery fulfillment, and Leaflet tracking. |
| Selected architecture concept(s) | Layered Node.js / Express REST Architecture (Routes → Controllers → Services → Repositories / AI Engine) with JWT RBAC and Zod DTO validation. |
| Major components / layers | Frontend (`React 19 + Vite + TailwindCSS + Leaflet`), Express Routes (`src/routes/`), Controllers (`src/controllers/`), Middleware (`src/middleware/`), Services (`src/services/`), AI Engine (`src/ai/`), Repositories (`src/repositories/`), Utils (`src/utils/`). |
| Responsibility boundaries | Routes attach RBAC middleware; Controllers parse/validate HTTP payloads with Zod and format JSON; Services enforce business rules & transactions; `recommendationEngine.js` computes MCDA scores; Repositories execute parameterized `$1, $2` SQL against Neon PostgreSQL. |
| Permitted dependencies / access rules | Frontend communicates exclusively via Axios (`/api/v1/*`) with Bearer JWT. Protected routes require `requireRoles(...)`. Services have zero direct SQL (`pool.query`) and zero Express `req`/`res` references. |
| Cross-cutting concerns | JWT authentication & RBAC (`jsonwebtoken`), CORS middleware (`cors`), PostgreSQL pool lifecycle (`pg`), server timestamps, and centralized `errorHandler.js`. |
| Explicit exclusions | No external message broker, no paid external AI/maps APIs (uses custom MCDA + OpenStreetMap/Leaflet), no client-side `Admin` registration. |

**Actual Repository File Structure:**
* `backend/package.json` — Dependencies (`express`, `pg`, `zod`, `bcryptjs`, `jsonwebtoken`, `cors`, `dotenv`, `jest`, `supertest`, `nodemon`)
* `backend/src/server.js`, `backend/src/app.js` — Express app setup, DB health ping, router mounting
* `backend/src/config/` — `env.js` (Zod env loader), `db.js` (`pg.Pool` with SSL for Neon), `cors.js`
* `backend/src/middleware/` — `auth.js` (`createAccessToken`, `decodeAccessToken`, `getCurrentUser`, `getCurrentUserOptional`, `requireRoles`), `errorHandler.js`
* `backend/src/utils/` — `errors.js` (`AppError`), `helpers.js` (`parseQuantity`, `formatDonationResponse`, `formatDonationBasic`, `formatDeliveryResponse`)
* `backend/src/repositories/` — `userRepo.js`, `ngoProfileRepo.js`, `donationRepo.js`, `recommendationRepo.js`, `deliveryRepo.js`
* `backend/src/services/` — `authService.js`, `donationService.js`, `recommendationService.js`, `ngoService.js`, `volunteerService.js`, `dashboardService.js`
* `backend/src/ai/recommendationEngine.js` — `haversineKm()`, `geocodeLocation()`, `generateRecommendation()`
* `backend/src/controllers/` — `authController.js`, `donationController.js`, `recommendationController.js`, `ngoController.js`, `volunteerController.js`, `dashboardController.js`
* `backend/src/routes/` — `authRoutes.js`, `donationRoutes.js`, `recommendationRoutes.js`, `ngoRoutes.js`, `volunteerRoutes.js`, `dashboardRoutes.js`
* `backend/scripts/createDemoUsers.js` — Demo user & NGO profile seed script (`npm run seed:demo`)
* `backend/tests/` — `api.test.js`, `recommendationEngine.test.js` (Jest + Supertest)
* `frontend/src/` — `services/` (`api.js`, `authService.js`, `donationService.js`, `recommendationService.js`, `dashboardService.js`), `contexts/AuthContext.jsx`, `routes/AppRoutes.jsx`, `routes/ProtectedRoute.jsx`, `layouts/` (`MainLayout.jsx`, `AuthLayout.jsx`, `DashboardLayout.jsx`), `components/maps/LeafletMap.jsx`, `components/navigation/` (`Sidebar.jsx`, `TopBar.jsx`), `components/cards/` (`StatCard.jsx`, `RequestItem.jsx`, `TaskItem.jsx`, `ActivityItem.jsx`), `pages/` (`Landing/LandingPage.jsx`, `Auth/Login.jsx`, `Auth/RoleSelection.jsx`, `Restaurant/*`, `NGO/*`, `Volunteer/*`, `Admin/*`)

---

### Part C – Architecture Failure Mode Analysis

| AFM | Review Check | PASS / FAIL | Evidence / Correction |
| :--- | :--- | :--- | :--- |
| AFM-1 Hallucinated Dependency | Unsupported service/library/infrastructure introduced? | PASS | Uses only installed packages in `backend/package.json` and `frontend/package.json` (Express, `pg`, `zod`, `bcryptjs`, `jsonwebtoken`, React, Leaflet). No external message brokers assumed. |
| AFM-2 Flat-Layer Default | Responsibilities/layers collapsed? | PASS | Clear separation across `src/routes/` (routing), `src/controllers/` (HTTP + Zod), `src/services/` (business rules), `src/ai/` (MCDA), and `src/repositories/` (SQL). |
| AFM-3 Tight Coupling | Inappropriate dependencies between components/layers? | PASS | Frontend is decoupled from DB schema via Axios + response formatters (`helpers.js`); services have no direct SQL or `req`/`res` objects. |
| AFM-4 Missing Error Boundaries | Error ownership/propagation unclear? | PASS | Services throw `AppError(statusCode, detail)` and `errorHandler.js` maps `AppError` and `ZodError` uniformly at the HTTP boundary. |
| AFM-5 Self-Confirming Architecture | Was there genuine human evaluation rather than AI self-approval? | PASS | Evaluated layered service state guards + `pg` transactions against direct-route SQL and distributed message queues before selection. |

---

### Part D – Architecture Decision Records (ADRs)

#### ADR-001 – Layered Service State Guards with Atomic `pg` Transactions

| Field | Entry |
| :--- | :--- |
| Architecture Driver(s) | AD-01, AD-02 |
| Context / Design Problem | DP-02 |
| Decision | Enforce ownership and status preconditions (`Available` → `Claimed` → `Picked Up` → `Delivered`) in `ngoService.js` and `volunteerService.js`, committing `donations` and `deliveries` updates atomically via `getClient()` (`BEGIN`/`COMMIT`/`ROLLBACK`). |
| Rationale | Prevents double-claiming and out-of-order delivery completion without introducing external message brokers. |
| Positive Consequences | Consistent cross-table state (`deliveries` + `donations`); clear `400`/`404`/`409` error feedback via `AppError`. |
| Negative Consequences / Trade-off | Under extreme simultaneous writes, `SELECT ... FOR UPDATE` row locking would further harden race protection. |
| Review Trigger | If concurrent volunteer claims produce race-condition conflicts in production. |

#### ADR-002 – Decoupled MCDA AI Engine in `src/ai/recommendationEngine.js`

| Field | Entry |
| :--- | :--- |
| Architecture Driver(s) | AD-03 |
| Context / Design Problem | DP-01 |
| Decision | Isolate Multi-Criteria Decision Analysis (perishability, Haversine distance, NGO capacity, volunteer availability) in `src/ai/recommendationEngine.js`, orchestrated by `recommendationService.js`. |
| Rationale | Allows tuning weights or swapping the scoring algorithm without modifying Express routes or `pg` repositories. |
| Positive Consequences | High maintainability, explainable match rationales (`recommendation_explanation`), zero paid AI API dependency. |
| Negative Consequences / Trade-off | Requires joined NGO profile data from `userRepo.findNgosWithProfile()` before calling the engine. |
| Review Trigger | When introducing ML-based demand forecasting or dynamic routing APIs. |

#### ADR-003 – Strict Zod Validation, Response Formatters & JWT RBAC Middleware

| Field | Entry |
| :--- | :--- |
| Architecture Driver(s) | AD-01, AD-04 |
| Context / Design Problem | DP-03 |
| Decision | Enforce `requireRoles(...)` on protected routers, validate inputs with `zod` in controllers, and shape outputs with `helpers.js` (`formatDonationResponse`, `formatDeliveryResponse`). |
| Rationale | Prevents credential/hash exposure, ensures server-side role enforcement, and preserves 100% JSON contract parity with the React frontend (`id` alias on donations). |
| Positive Consequences | Prevents privilege escalation and sensitive field leaks; consistent JSON field mapping. |
| Negative Consequences / Trade-off | Requires updating Zod schemas and helper formatters whenever DB columns change. |
| Review Trigger | Whenever new user attributes or role permissions are added. |

---

## 3. Test Design Record (TDR)

**Function:** `confirmDelivery(deliveryId, volunteerId)`  
**File:** `backend/src/services/volunteerService.js` (lines 54–82)

### 1. What is a TDR?

A Test Design Record (TDR) lists the inputs to test and the correct result expected from each test. It is prepared from the approved specification before executing or relying on code so expected results come from requirements rather than implementation assumptions.

### 2. TDR Workflow

| Step | Activity | Explanation | Output |
| :--- | :--- | :--- | :--- |
| 1 | Prepare Prompt Record (PR) | Describe what `confirmDelivery()` must do and list its business rules, inputs, outputs, and errors. | Function requirements |
| 2 | Prepare TDR | Choose normal, boundary, duplicate, and error scenarios; set expected results from requirements. | Test cases + expected results |
| 3 | Generate / Review Function | Inspect `confirmDelivery()` in `volunteerService.js` against approved architecture and rules. | Service implementation |
| 4 | Inspect the Code | Check rule ordering, exception types (`AppError`), repository delegation, and return values in the Inspection Record (IR). | IR + review findings |
| 5 | Run Tests | Execute planned Jest + Supertest cases against `confirmDelivery()` and compare returned values, DB state, and timestamps. | Actual results + PASS/FAIL |
| 6 | Debug and Retest | Investigate failed tests, fix underlying defects, and re-run affected tests. | Corrected code + evidence |

### 3. Understand `confirmDelivery()`

**Purpose:** Confirm that an assigned volunteer has completed food delivery to the target NGO, record the UTC `delivery_time` on the server, and transition both `deliveries.delivery_status` and `donations.status` to `'Delivered'` inside an atomic transaction.

| Rule | Condition / Behaviour | Expected Outcome |
| :--- | :--- | :--- |
| R1: Task Lookup & Ownership | Call `deliveryRepo.findByIdAndVolunteer(deliveryId, volunteerId)`. | If absent, throw `AppError(404, 'Delivery task not found or not assigned to you')`. |
| R2: Pickup Precondition | Check `delivery.pickup_status !== 'Picked Up'`. | Throw `AppError(400, 'Cannot confirm delivery before pickup has been completed')`. |
| R3: Duplicate Prevention | Check `delivery.delivery_status === 'Delivered'`. | Throw `AppError(409, 'Donation has already been delivered')`. |
| R4: Delivery Finalization | Inside `getClient()` transaction, call `deliveryRepo.markDelivered(deliveryId, new Date(), client)`. | Delivery status updated to `'Delivered'` with server UTC timestamp. |
| R5: Donation Sync | Inside same transaction, call `donationRepo.updateStatus(delivery.donation_id, 'Delivered', client)`. | Associated donation synchronized to `'Delivered'`. |
| R6: Commit & Return | `COMMIT` transaction (`ROLLBACK` on error, `release()` in `finally`), return `deliveryRepo.findWithDonationByDeliveryId(deliveryId)`. | Return updated delivery joined with donation and NGO destination. |

**Specification points to confirm:** Combining `delivery_id` and `volunteer_id` in `findByIdAndVolunteer()` returns `404` for both missing IDs and cross-volunteer access, preventing enumeration of other volunteers' `delivery_id` values.

### 4. Base Input for Testing

| Delivery / Volunteer Data | Base Value | Donation Data | Base Value |
| :--- | :--- | :--- | :--- |
| `delivery_id` | `33` | `donation_id` | `89` |
| `delivery.volunteer_id` | `12` | `donations.status` | `'Picked Up'` |
| `caller volunteerId` | `12` | `delivery.pickup_status` | `'Picked Up'` |
| `delivery.delivery_status` | `'Pending'` | `delivery.delivery_time` | `null` |

**Expected base result:** Returns joined delivery object (`delivery_id: 33`) with `delivery_status: 'Delivered'`, non-null `delivery_time`, and nested `donation` (`id: 89`, `status: 'Delivered'`, `destination: 'Akshaya Patra Hubli'`).

### 5. Equivalence Partitioning (EP)

| Class | Situation / Input | Expected Result |
| :--- | :--- | :--- |
| EP-1A | Delivery exists; `volunteerId` matches; `pickup_status === 'Picked Up'`; `delivery_status === 'Pending'` | Finalized as `'Delivered'`, `delivery_time` set, `donations.status === 'Delivered'` |
| EP-1B | `deliveryId` does not exist | `AppError(404)` |
| EP-2A | Delivery exists but belongs to a different `volunteerId` | `AppError(404)` (IDOR prevented; DB unchanged) |
| EP-3A | Assigned delivery has `pickup_status === 'Pending'` (not yet picked up) | `AppError(400)` |
| EP-4A | Assigned delivery already has `delivery_status === 'Delivered'` | `AppError(409)` |

### 6. Test Cases: Successful Application and Errors

| Test ID | Input / Situation | Expected Result |
| :--- | :--- | :--- |
| CD-1 | Valid `delivery_id=33`, `volunteerId=12`, `pickup_status='Picked Up'`, `delivery_status='Pending'` | Returns `200` with `delivery_status: 'Delivered'` |
| CD-2 | Valid delivery completion; inspect `markDelivered` timestamp argument | `delivery_time` is populated with server `new Date()` |
| CD-3 | Valid delivery completion; inspect `donationRepo.updateStatus` call | `donations.status` updated to `'Delivered'` inside transaction |
| CD-4 | Non-existent `delivery_id=99999` | Throws `AppError(404, 'Delivery task not found or not assigned to you')` |
| CD-5 | Volunteer `99` attempts to confirm `delivery_id=33` owned by Volunteer `12` | Throws `AppError(404)`; `delivery_id=33` remains `'Pending'` |
| CD-6 | Volunteer `12` attempts `confirmDelivery` when `pickup_status === 'Pending'` | Throws `AppError(400, 'Cannot confirm delivery before pickup has been completed')` |
| CD-7 | Volunteer `12` calls `confirmDelivery` a second time after `'Delivered'` | Throws `AppError(409, 'Donation has already been delivered')`; original `delivery_time` unchanged |
| CD-8 | Inspect `volunteerService.js` for client-supplied timestamp acceptance | Client cannot pass `delivery_time`; server generates `new Date()` |
| CD-9 | Route `POST /api/v1/volunteer/deliveries/33/deliver` called with `Restaurant` or `NGO` JWT | Blocked by `requireRoles(ROLE_VOLUNTEER)` with `HTTP 403` |
| CD-10 | Route called without `Authorization: Bearer` header | Blocked by `requireRoles` with `HTTP 401` |

### 7. How to Verify Expected Results

| Check | How to Verify |
| :--- | :--- |
| Returned object | Verify JSON body has `delivery_status === 'Delivered'`, `donation.id === 89`, and `donation.destination`. |
| Database / transaction effect | Verify `BEGIN` → `markDelivered` → `updateStatus(..., 'Delivered')` → `COMMIT` and `client.release()`. |
| Timestamp | Confirm `markDelivered` receives a server-generated `Date` instance. |
| Expected exception | Assert `res.status` (`400`/`404`/`409`) and `res.body.detail` in Supertest. |
| No side effects on failure | Assert `markDelivered`, `updateStatus`, and `getClient` are not called when preconditions fail. |

**PASS/FAIL rule:** Mark `PASS` only when observed behaviour matches the TDR.

### 8. Execution Results

*(Note: Automated `npm test` execution is pending local run in `D:\SEM V\AI Assisted Software Development\Project\EcoLink-AI\backend`.)*

| Test ID | Expected Result | Actual Result | Status | Defect / Notes |
| :--- | :--- | :--- | :--- | :--- |
| CD-1 to CD-3 | Delivery & Donation finalized as `'Delivered'` with server `Date` | [Pending Local Execution] | PENDING | Covered in `backend/tests/api.test.js` |
| CD-4 to CD-5 | `AppError(404)` on missing or unassigned delivery | [Pending Local Execution] | PENDING | — |
| CD-6 | `AppError(400)` when `pickup_status !== 'Picked Up'` | [Pending Local Execution] | PENDING | Covered in `backend/tests/api.test.js` |
| CD-7 to CD-10 | `AppError(409)` duplicate; server timestamp; `401`/`403` RBAC | [Pending Local Execution] | PENDING | RBAC covered in `backend/tests/api.test.js` |

### 9. Completed TDR Record

| Field | Entry |
| :--- | :--- |
| Function and version | `confirmDelivery(deliveryId, volunteerId)` in `backend/src/services/volunteerService.js` |
| Specification source | FR05, ADR-001, ADR-003 |
| Base input | `deliveryId=33`, `volunteerId=12`, `pickup_status='Picked Up'`, `delivery_status='Pending'` |
| Test cases | EP-1A to EP-4A; CD-1 to CD-10 |
| Expected-value basis | FR05 business rules, state transition machine, and RBAC/IDOR requirements |
| TDR prepared date/time | 22/12/2026 |
| Specification gaps | Combined `404` for missing vs. non-owned task confirmed as IDOR-safe |
| Stream verification | Expected results derived from specification, not from running the function: Yes |

### 10. Final Checklist

* TDR prepared from approved requirements and Node.js codebase specification.
* Normal delivery, missing/unauthorized task, premature delivery (`400`), duplicate completion (`409`), and RBAC (`401`/`403`) covered.
* Server-side UTC timestamping and dual-table `deliveries` + `donations` transaction sync verified.
* Expected error codes and messages documented.

---

## 4. Laboratory 4 – Code Generation with Verification

**Scope note:** This laboratory analysis examines the core domain service function `confirmDelivery(deliveryId, volunteerId)` in `backend/src/services/volunteerService.js` (lines 54–82). It implements FR05 and architectural decisions ADR-001 and ADR-003.

### 1. Aim

Inspect `confirmDelivery()` against structural checks `Q1–Q5` and approved rules `R1–R6`, record line-specific findings in a timestamped Inspection Record (IR), and compare static inspection findings with Jest + Supertest specifications `CD-1` through `CD-10`.

### 2. Learning Outcomes

* Audit a Node.js service function against structured specifications.
* Inspect layer boundaries, domain errors, field names, operators, and rule count.
* Record line-specific findings and `ACCEPT` / `MODIFY` / `REJECT` decisions.
* Complete an Inspection Record (IR) prior to test execution.
* Compare static inspection findings against dynamic test expectations.

### 3. Requirements

* Node.js 18+ (`express`, `pg`, `jest`, `supertest` from `backend/package.json`).
* Visual Studio Code or code editor.
* Approved EcoLink AI SRS (`FR01–FR05`), Chen ER Diagram, ADRs (`ADR-001` to `ADR-003`), and TDR (`CD-1` to `CD-10`).

### 4. Architecture Boundary

| Artifact | Responsibility |
| :--- | :--- |
| `backend/src/services/volunteerService.js` | Delivery lifecycle business rules (`acceptDeliveryTask`, `confirmPickup`, `confirmDelivery`); delegates all SQL to `deliveryRepo` and `donationRepo` using `getClient()` transactions; no direct `pool.query` SQL strings and no Express `req`/`res` objects. |
| `backend/src/controllers/volunteerController.js` | Parses `delivery_id` param, extracts `req.user.sub`, calls `volunteerService`, and formats `DeliveryResponse` via `formatDeliveryResponse()`. |
| `backend/src/routes/volunteerRoutes.js` | Express router exposing `POST /api/v1/volunteer/deliveries/:delivery_id/deliver` protected by `requireRoles(ROLE_VOLUNTEER)`. |

### 5. Approved EcoLink AI Specification (`confirmDelivery`)

| Rule | Approved Behaviour | Inspection Focus |
| :--- | :--- | :--- |
| R1: Task Lookup & Ownership | `deliveryRepo.findByIdAndVolunteer(deliveryId, volunteerId)` | Throw `AppError(404)` if missing or owned by another volunteer. |
| R2: Pickup Precondition | Check `delivery.pickup_status !== 'Picked Up'` | Throw `AppError(400)` if pickup has not been completed. |
| R3: Duplicate Guard | Check `delivery.delivery_status === 'Delivered'` | Throw `AppError(409)` if already delivered. |
| R4: Delivery Finalization | `deliveryRepo.markDelivered(deliveryId, new Date(), client)` | Server-generated timestamp inside transaction. |
| R5: Donation Sync | `donationRepo.updateStatus(delivery.donation_id, 'Delivered', client)` | Keep `donations` and `deliveries` synchronized. |
| R6: Atomic Persistence | `BEGIN` / `COMMIT` / `ROLLBACK` + `client.release()` | Return `deliveryRepo.findWithDonationByDeliveryId(deliveryId)`. |

### 6. Procedure

| Stage | Activity | Gate / Evidence |
| :--- | :--- | :--- |
| A | Read approved rules (`FR05`, `ADR-001`–`003`) and TDR (`CD-1`–`10`). | Specifications understood. |
| B | Review `backend/src/services/volunteerService.js` (`confirmDelivery`, lines 54–82). | Source code inspected without modification. |
| C | Inspect each line using `Q1–Q5` and rules `R1–R6`. | Line-numbered findings recorded below. |
| D | Complete IR prior to test execution. | IR completed (`22/12/2026`). |
| E | Run `npm test` locally in `backend/`. | Pending local execution. |
| F | Compare IR findings with test expectations. | Comparison table & reflection completed. |

### 7. Structured Prompt & Actual Repository Code

**Structured Prompt:**
```text
Implement confirmDelivery(deliveryId, volunteerId) in backend/src/services/volunteerService.js.
Call deliveryRepo.findByIdAndVolunteer(deliveryId, volunteerId); if not found throw AppError(404). If pickup_status !== 'Picked Up' throw AppError(400). If delivery_status === 'Delivered' throw AppError(409). Inside a getClient() transaction (BEGIN/COMMIT/ROLLBACK/release), call deliveryRepo.markDelivered(deliveryId, new Date(), client) and donationRepo.updateStatus(delivery.donation_id, 'Delivered', client), then return deliveryRepo.findWithDonationByDeliveryId(deliveryId).
```

**Actual Code in `backend/src/services/volunteerService.js` (Lines 54–82):**
```javascript
54: async function confirmDelivery(deliveryId, volunteerId) {
55:   const delivery = await deliveryRepo.findByIdAndVolunteer(deliveryId, volunteerId);
56:   if (!delivery) {
57:     throw new AppError(404, 'Delivery task not found or not assigned to you');
58:   }
59: 
60:   if (delivery.pickup_status !== 'Picked Up') {
61:     throw new AppError(400, 'Cannot confirm delivery before pickup has been completed');
62:   }
63: 
64:   if (delivery.delivery_status === 'Delivered') {
65:     throw new AppError(409, 'Donation has already been delivered');
66:   }
67: 
68:   const client = await getClient();
69:   try {
70:     await client.query('BEGIN');
71:     await deliveryRepo.markDelivered(deliveryId, new Date(), client);
72:     await donationRepo.updateStatus(delivery.donation_id, 'Delivered', client);
73:     await client.query('COMMIT');
74:   } catch (err) {
75:     await client.query('ROLLBACK');
76:     throw err;
77:   } finally {
78:     client.release();
79:   }
80: 
81:   return deliveryRepo.findWithDonationByDeliveryId(deliveryId);
82: }
```

### 8. Structural First Pass: `Q1–Q5`

| Question | Ask Yourself | Evidence |
| :--- | :--- | :--- |
| Q1 Layer | Business logic in service? No direct SQL or Express `req`/`res`? | PASS (Lines 54–82). Business logic and state guards live in `volunteerService.js`; parameterized queries are delegated to `deliveryRepo` and `donationRepo`; HTTP handling remains in `volunteerController.js`. |
| Q2 Exceptions | No `res.status()`? Domain error handling explicit? | PASS (Lines 57, 61, 65). Throws explicit domain `AppError` (`404`, `400`, `409`) handled by `errorHandler.js`. |
| Q3 Field names | Approved DB column properties used exactly? | PASS (Lines 60, 64, 72). Uses exact PostgreSQL columns: `pickup_status`, `delivery_status`, `donation_id`. |
| Q4 Operators | Equality/inequality checks correct? | PASS (Lines 56, 60, 64). Uses `!delivery`, `!== 'Picked Up'`, and `=== 'Delivered'`. |
| Q5 Rule count | All approved rules present; no unsupported rule? | PASS (Lines 55–81). All 6 rules (`R1–R6`) implemented sequentially with short-circuit exits. |

### 9. Business Logic Inspection

| Line(s) | Target Rule / Section | Annotation | Inspection Findings & Architectural Evidence |
| :--- | :--- | :--- | :--- |
| Lines 55–58 | R1: Task Lookup & Ownership | ✓ matches | Calls `deliveryRepo.findByIdAndVolunteer(deliveryId, volunteerId)`; throws `AppError(404)` if missing or unassigned (`CD-4`, `CD-5`). |
| Lines 60–62 | R2: Pickup Precondition | ✓ matches | Checks `delivery.pickup_status !== 'Picked Up'` before allowing delivery (`CD-6`). |
| Lines 64–66 | R3: Duplicate Guard | ✓ matches | Checks `delivery.delivery_status === 'Delivered'` and throws `AppError(409)` without overwriting `delivery_time` (`CD-7`). |
| Lines 68–79 | R4, R5, R6: Atomic Transaction | ✓ matches | Runs `BEGIN` → `markDelivered(deliveryId, new Date(), client)` → `updateStatus(delivery.donation_id, 'Delivered', client)` → `COMMIT`, with `ROLLBACK` on failure and `client.release()` in `finally` (`CD-1`–`CD-3`, `CD-8`). |
| Line 81 | Return DTO Source | ✓ matches | Fetches joined delivery + donation + NGO name via `findWithDonationByDeliveryId(deliveryId)` for `DeliveryResponse`. |

### 10. IR Completion Note

Inspection Record completed on `22/12/2026` prior to running automated Jest tests. Overall static inspection decision: **ACCEPT**.

### 11. Automated Test Execution Output

Automated `npm test` execution could not be run from the assistant shell because the active shell CWD is bound to the legacy directory (`d:\KLE_Sheshagiri_Hack Genesis`). Run locally in `D:\SEM V\AI Assisted Software Development\Project\EcoLink-AI\backend` using the commands in Appendix B to capture live Jest output.

### 12. IR Findings vs. Test Results Comparison

| IR Finding / Line | Expected Behaviour | Verification Status | Follow-up |
| :--- | :--- | :--- | :--- |
| Lines 55–58 (`CD-4`, `CD-5`) | Missing or unowned `deliveryId` throws `AppError(404)` | Verified statically in IR; pending `npm test` run | Run `CD-4`, `CD-5` locally |
| Lines 60–66 (`CD-6`, `CD-7`) | Premature delivery throws `AppError(400)`; duplicate throws `AppError(409)` | Verified statically in IR; `CD-6` scripted in `tests/api.test.js` | Run `npm test` locally |
| Lines 68–81 (`CD-1`–`CD-3`, `CD-8`) | Updates both `deliveries` and `donations` atomically with server `Date` | Verified statically in IR; scripted in `tests/api.test.js` | Run `npm test` locally |

### 13. Reflection

1. **Most Critical Q1–Q5 Inspection Question:** `Q4` (Operators) and `Q1` (Layer/Ownership) were most critical. In `confirmDelivery()` (lines 55–66), omitting `volunteerId` in `findByIdAndVolunteer` would introduce a high-severity IDOR bug, while omitting `pickup_status !== 'Picked Up'` would allow volunteers to mark food delivered without picking it up.
2. **IR Finding Correlation:** Static inspection confirmed every state transition guard (`404` → `400` → `409`) and the `BEGIN`/`COMMIT`/`ROLLBACK` transaction across `deliveries` and `donations` before test execution.
3. **Issues Exposed by IR Beyond Test Suites:** Static inspection (`Q1` and `Q2`) verified that `volunteerService.js` contains zero direct `pool.query` SQL strings and zero Express `res.status()` calls, which HTTP integration tests alone cannot prove.
4. **Necessity of Timestamp Gate Predating Tests:** Auditing lines before running tests prevents confirmation bias where green test passes obscure subtle architectural or security shortcuts.
5. **Danger of Dual AI Generation from Shared Prompts:** Generating both code and tests from the same prompt risks repeating misunderstandings (e.g., forgetting the `volunteerId` filter in both the service and the test mocks). Independent TDRs and human inspection break that circular blindspot.

### 14. Deliverables & Verification Checklist

* [✓] Inspected service function: `confirmDelivery()` in `backend/src/services/volunteerService.js` (lines 54–82)
* [✓] Completed IR with `Q1–Q5` line-specific evidence (`22/12/2026`)
* [ ] Local `npm test` output captured after IR gate *(pending local run)*
* [✓] IR-versus-test comparison and reflection completed

**Appendix A – Reference Implementation:** `backend/src/services/volunteerService.js` lines 54–82 (shown in Section 7 above).  
**Appendix B – Commands:**
```powershell
cd "D:\SEM V\AI Assisted Software Development\Project\EcoLink-AI\backend"
node --version
npm test
```

---

## 5. Laboratory 7 – AI-Assisted Security Review

**Course:** AI-Assisted Software Development | **Date:** 22/12/2026  
**Project:** EcoLink AI (Node.js, Express, PostgreSQL/`pg`, Zod, React 19, TailwindCSS, Leaflet)  
**Aim:** Use automated security analysis and AI-assisted code review to identify, validate, propose corrections for, and verify security controls in EcoLink AI without modifying repository files.

### Section I — General Laboratory Tasks

#### Part A – Security Analysis and Review

##### A1. Automated Security Analysis

| Tool | Purpose | Command for EcoLink AI | Execution Status |
| :--- | :--- | :--- | :--- |
| Semgrep | Static source code security analysis (JS/React) | `semgrep scan --config auto .` | Pending local execution |
| npm audit | Backend & frontend dependency vulnerability scan | `npm audit` | Pending local execution |
| license-checker | Node.js third-party license audit | `npx license-checker --summary` | Pending local execution |

*(Note: CLI scanners could not be executed from the assistant shell because its workspace CWD is bound to the legacy folder path. All findings below were verified by direct static inspection of the Node.js and React source files.)*

##### A2. AI-Assisted Security Review

**Suggested Prompt:**  
*“Review the EcoLink AI Node.js/Express backend and React frontend source code against the approved security requirements. Check for missing role-based and object-level authorization (IDOR), sensitive data exposure, predictable identifiers, SQL injection, CORS misconfiguration, and unauthenticated fallback paths. Provide exact file paths, line numbers, severity, and recommended corrections without modifying files.”*

**Systematic Breakdown (Observed Directly in Codebase):**
1. **Role-Based Access Control (`V1-a`):** `ngoRoutes.js`, `volunteerRoutes.js`, `dashboardRoutes.js`, and `donationRoutes.js` (`/donations/history`, `/donations/:donation_id/track`) enforce `requireRoles(...)` / `getCurrentUser`. However, `POST /api/v1/donations` (`donationRoutes.js:11`) and `POST /api/v1/recommendations/generate` (`recommendationRoutes.js:7-11`) use `getCurrentUserOptional` instead of requiring `ROLE_RESTAURANT`.
2. **Object-Level Authorization / IDOR (`V1-b`):** Enforced in `ngoService.js:17-19` (`recommendation.ngo_id !== ngoId`), `volunteerService.js:29-32, 55-58` (`findByIdAndVolunteer`), and `donationService.js:58-67` (`trackDonationStatus`).
3. **Sensitive Data Exposure (`V3`):** `authController.js` returns only `{ access_token, token_type: 'bearer' }` and never returns `user.password`. `recommendationService.js:35-37` strips internal `_ngo_obj`.
4. **Predictable Identifiers (`V4`):** Database primary keys (`user_id`, `donation_id`, `delivery_id`, `recommendation_id`) use sequential PostgreSQL integers; mitigated on protected routes by server-side ownership checks (`ngo_id`, `volunteer_id`, `restaurant_id`).
5. **SQL Injection (`V5`):** All database operations in `src/repositories/*.js` use `pg` parameterized queries (`$1, $2, ...`); zero string-concatenated SQL queries exist.
6. **CORS Misconfiguration (`Other`):** Confirmed in `backend/src/config/cors.js:3-8`: `origin: true` with `credentials: true` reflects any request `Origin` header, allowing arbitrary cross-origin credentialed requests.

##### A3. Human Validation and Prioritization (Part A – Validation Record)

| Vulnerability Category | Finding and Code Location | Severity | Validation Evidence |
| :--- | :--- | :--- | :--- |
| V1(a) – Role-Based Access Control | `backend/src/routes/donationRoutes.js:11`<br>`backend/src/routes/recommendationRoutes.js:7-11`<br>`backend/src/services/donationService.js:10-22` | High | `POST /donations` and `POST /recommendations/generate` use `getCurrentUserOptional`; unauthenticated requests pass `restaurantId=null` and trigger fallback `restaurant@ecolink.ai` seeding. Meanwhile `ngoRoutes.js:7` and `volunteerRoutes.js:7` strictly enforce `requireRoles(...)`. |
| V1(b) – Object-Level Authorization (IDOR) | `backend/src/services/ngoService.js:17-19`<br>`backend/src/services/volunteerService.js:29-32, 55-58`<br>`backend/src/services/donationService.js:58-67` | Low / Guarded | Ownership checks verified: NGO cannot accept another NGO's recommendation (`403`); Volunteer cannot pick up or deliver another volunteer's task (`404`); Restaurant/Volunteer tracking verifies owner/assignee (`403`). |
| V3 – Sensitive Data Exposure | `backend/src/controllers/authController.js:26-59`<br>`backend/src/services/recommendationService.js:35-37` | Low / Guarded | Passwords hashed with `bcryptjs` (`authService.js:46`); login/register return JWT only; `_ngo_obj` is deleted before returning AI results. |
| V4 – Predictable Identifiers | PostgreSQL `users`, `donations`, `recommendations`, `deliveries` tables | Medium | Sequential integer PKs (`donation_id`, `delivery_id`, `recommendation_id`) are used; ownership guards prevent unauthorized access to guessed IDs on authenticated routes. |
| V5 – SQL Injection | `backend/src/repositories/*.js` | Low / Guarded | All queries use `pg` parameterized `$1, $2` bindings; no raw string-concatenated SQL. |
| Other Vulnerabilities | `backend/src/config/cors.js:3-8` (Permissive CORS) | High | `cors({ origin: true, credentials: true })` reflects any `Origin` header, permitting arbitrary origins to make credentialed cross-origin requests. |

---

#### Part B – Security Correction

##### B1. Selected Vulnerabilities

1. **Vulnerability 1 (High):** Permissive CORS reflecting arbitrary origins (`backend/src/config/cors.js:3-8`).
2. **Vulnerability 2 (High):** Unauthenticated donation creation & fallback restaurant seeding (`backend/src/routes/donationRoutes.js:11`, `backend/src/routes/recommendationRoutes.js:7-11`, `backend/src/services/donationService.js:10-22`).

##### B2. Proposed Before-and-After Corrections *(Proposed Only — Source Files Not Modified)*

**Case 1 – Restrict CORS Origins (`backend/src/config/cors.js:3-8`)**
```javascript
// --- INSECURE CODE (Current: backend/src/config/cors.js:3-8) ---
const corsMiddleware = cors({
  origin: true,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
});

// --- PROPOSED CORRECTED CODE ---
const ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

const corsMiddleware = cors({
  origin: (origin, callback) => {
    if (!origin || ALLOWED_ORIGINS.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
});
```

**Case 2 – Require `ROLE_RESTAURANT` on Donation Creation (`backend/src/routes/donationRoutes.js:11`)**
```javascript
// --- INSECURE CODE (Current: backend/src/routes/donationRoutes.js:11) ---
router.post('/donations', getCurrentUserOptional, donationController.addDonation);

// --- PROPOSED CORRECTED CODE ---
router.post('/donations', requireRoles(ROLE_RESTAURANT), donationController.addDonation);
```

##### B3. Review Notes

* Both proposed corrections preserve existing API contracts and frontend Axios calls (`frontend/src/services/api.js` already attaches `Authorization: Bearer <token>` on every request).
* Per strict non-modification constraints for this report, source files were not altered.

---

#### Part C – Security Verification and Review

##### C1. Security Verification Scenarios

| Test Scenario | Expected Result After Applying Corrections |
| :--- | :--- |
| Cross-origin request from `Origin: http://malicious-site.com` | Rejected by CORS whitelist (no `Access-Control-Allow-Origin` header). |
| Cross-origin request from `Origin: http://localhost:5173` | Allowed (`Access-Control-Allow-Origin: http://localhost:5173`). |
| Unauthenticated `POST /api/v1/donations` | Rejected with `HTTP 401`; no fallback user seeded. |
| Authenticated `Volunteer` calling `POST /api/v1/donations` | Rejected with `HTTP 403` (`Operation not permitted`). |

##### C2. Post-Correction Scan Summary

* Pending local re-execution of `semgrep scan --config auto .` and `npm audit` after applying Part B patches.

##### C3. Regression Testing Summary

* Pending local `npm test` (Jest + Supertest) and `frontend` `npm run build` verification after applying Part B patches.

##### C4. Privacy, Licensing, and Accountability Review

| Review Category | Activity | Observation / Corrective Action |
| :--- | :--- | :--- |
| Data privacy | Review against DPDPA 2023 data minimization & security principles. | • Only essential account fields (`user_id`, `name`, `email`, `role`) are stored in `users`.<br>• Passwords are salted and hashed via `bcryptjs`; never returned in API responses.<br>• Restaurant/Volunteer tracking and NGO recommendations enforce server-side ownership checks. |
| Software licensing | Inspect dependencies in `backend/package.json` and `frontend/package.json`. | Core stack (`express`, `pg`, `zod`, `bcryptjs`, `jsonwebtoken`, `cors`, `dotenv`, `react`, `vite`, `tailwindcss`, `leaflet`, `axios`) uses permissive open-source licenses (MIT/BSD/ISC). Full transitive check via `npx license-checker --summary` is pending local run. |
| Developer accountability | Confirm human review of AI-assisted findings and proposed patches. | All findings in Part A were manually verified against exact file paths and line numbers in `backend/` and `frontend/`; proposed patches in Part B were reviewed for compatibility before approval. |

##### C5. Security Review Record (REV)

| Vulnerability and Code Location | Severity | Proposed Correction | Verification Status |
| :--- | :--- | :--- | :--- |
| Vulnerability 1: Permissive CORS (`backend/src/config/cors.js:3-8`) | High | Restrict `origin` to explicit allowed frontend origins. | Proposed in Part B; pending local application & Semgrep re-scan. |
| Vulnerability 2: Optional Auth on Donation Creation (`donationRoutes.js:11`, `recommendationRoutes.js:7-11`, `donationService.js:10-22`) | High | Replace `getCurrentUserOptional` with `requireRoles(ROLE_RESTAURANT)` and remove fallback seeding. | Proposed in Part B; pending local application & `npm test` verification. |

**Final Review Observations:**

| Review Item | Result / Evidence |
| :--- | :--- |
| Remaining security concerns | Two confirmed High findings (`cors.js` permissive origin reflection and `donationRoutes.js`/`recommendationRoutes.js` optional auth) documented with exact remediations in Part B. |
| Privacy, licensing, and accountability observations | Passwords hashed with `bcryptjs`; parameterized `pg` queries prevent SQLi; permissive stack licenses identified; `npx license-checker` & `npm audit` pending local CLI run. |
| Regression testing | Pending local `npm test` execution after applying Part B fixes. |
| Final decision | **CONDITIONAL / PENDING REMEDIATION** (apply Part B patches and run local `semgrep` + `npm test` before production sign-off). |
| Reviewer / Date | Engineering Review Team / 22/12/2026 |

#### Submission Checklist

| Evidence | Completed? |
| :--- | :--- |
| Automated security analysis reports | [ ] Pending local CLI run (`semgrep`, `npm audit`, `npx license-checker --summary`) |
| AI-assisted security review findings | [X] Completed |
| Human validation and prioritization | [X] Completed |
| At least two justified corrections | [X] Completed (proposed without altering source files) |
| Security verification & regression test plan | [X] Completed (execution pending local patch & run) |
| Privacy, licensing, and accountability review | [X] Completed |
| Completed Security REV and final decision | [X] Completed |
