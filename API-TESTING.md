# SpareLab CMS API testing guide

**Audience** - developers and QA testing the Express backend against a disposable local database. This guide covers all 55 registered operations. Use the companion `SpareLab.postman_collection.json` for executable requests. Send requests individually. An entire folder includes conflicting actions such as approve and reject.

[Setup](#1-local-setup) | [Postman](#2-first-postman-run) | [Search](#3-finding-pages-and-fields) | [Authentication](#4-authentication) | [Pages](#5-pages) | [Drafts and publishing](#6-document-operations) | [Public API](#7-public-api) | [Test cases](#8-test-matrix) | [Troubleshooting](#9-troubleshooting)

## Quick health check

Open http://localhost:4000/api/v1/health?name=Deepak in a browser. Expect 200 and message "Hello, Deepak!". Without a name, expect "Hello, Guest!". No login is required. The optional name is a display label, not an authenticated identity.

Check cpu.usagePercent (0-100 across the operating system over about 250 ms, or null if unavailable). cpu.status reads high at 90% or above. uptimeSeconds.process measures the Node process and uptimeSeconds.system measures the OS visible to Node. Top-level status ok means Express responded. This endpoint does not test PostgreSQL.

## 1. Local setup

The examples use Ubuntu/WSL, Node 24.24 or the version pinned in .nvmrc, npm and PostgreSQL. Postman can run on Windows. The website, Redis, S3 and mail server are unnecessary for the basic text-editing test. Start in the backend directory.

```bash
cd ~/cmsbackend
nvm install
nvm use
npm ci
npm test
```

The automated tests type-check the new TypeScript modules and run tests using isolated PGlite storage. They do not start a persistent API. If you need local PostgreSQL, install and start it, then create a dedicated role and database once. Skip creation if they already exist.

```bash
sudo apt update
sudo apt install postgresql postgresql-client
sudo service postgresql start
sudo -u postgres createuser --pwprompt sparelab_qa
sudo -u postgres createdb -O sparelab_qa sparelab_qa
pg_isready -h localhost -p 5432
cp -n .env.example .env
openssl rand -hex 32
```

Edit .env locally. Use the random output for JWT_SECRET and a separate unique admin password. URL-encode special characters in the database password. Keep .env and all credentials private.

```dotenv
PORT=4000
SITE_ORIGIN=http://localhost:3000
DATABASE_URL=postgresql://sparelab_qa:REPLACE_DB_PASSWORD@localhost:5432/sparelab_qa
JWT_SECRET=REPLACE_WITH_RANDOM_OUTPUT
BOOTSTRAP_ADMIN_EMAIL=qa@example.org
BOOTSTRAP_ADMIN_PASSWORD=REPLACE_WITH_UNIQUE_PASSWORD
```

1. Run `node db/migrate.js`. This writes tables, roles, reserved documents, a home draft and the first administrator. The password must have 12-256 characters. An existing protected administrator prevents a new bootstrap account. Changing the environment later will not reset its password.
2. After success, remove both BOOTSTRAP lines from .env. Keep the credentials in a password manager. Start Express with `node --env-file=.env index.js`.
3. From another terminal, run `curl -i http://localhost:4000/api/v1/public/pages/home`. A fresh, unpublished home returns **404 NOT_FOUND**. This is expected. A published home returns 200. For a database-independent check, open GET /api/v1/health.
4. The examples use port 4000 from .env.example. Without PORT the backend defaults to 3000. Use the actual printed address. SITE_ORIGIN is the frontend origin, with no path or trailing slash in the request header.

## 2. First Postman run

Import the collection JSON. Set these **collection variables** locally. Avoid duplicate variable names in an active Postman environment. Keep credentials, saved drafts and tokens out of shared exports.

| Variable | Value or source |
|---|---|
| baseUrl | `http://localhost:4000/api/v1` without a final slash |
| origin | `http://localhost:3000`, matching SITE_ORIGIN |
| email, password | Bootstrap administrator credentials |
| allowWrites | String `false` initially. Set to `true` only on your test database for content changes and manual account tests |
| heroTitle | Temporary test text such as `QA hero 01`. Leave empty to preserve the existing title |
| publishReason | Empty for normal approval. A nonempty reason explicitly requests an authorized override on **Publish** |
| scratchSlug | Unique test slug such as `qa-landing-01` |
| sessionId, accountToken, newPassword | Set manually for optional account tests only |

The collection stores accessToken, pageId, slug, scratchId and per-document variables after successful requests. The prefixes are page, navigation and settings. For example, pageDraft is serialized JSON, pageETag includes quotes, pageRevision is numeric, pageCurrent is the JSON value of the live UUID or null, and pageVersionId selects a version. Login and Refresh token save accessToken, estimated accessExpiresAt and refreshExpiresAt. Postman manages the refresh cookie. Send Refresh token manually to renew access. A 401 on login or refresh clears the token variables, as does a successful Logout. Login, refresh and logout work with allowWrites disabled. Log out before switching accounts.

### First successful home edit

| Step | Request in the collection | What to confirm |
|---|---|---|
| 1 | 01 -> Login | 200, accessToken saved, sparelab_refresh cookie present |
| 2 | 01 -> My permissions | Correct email, content.read, content.edit and relevant publishing permissions |
| 3 | 02 -> Select home | Records the home UUID and slug |
| 4 | 03 -> Metadata | Records published_version_id. A fresh page has null |
| 5 | 03 -> Load draft | Records the full document and ETag. Note the current hero title and revision |
| 6 | 06 -> Public pages/{{slug}} | Record the current public title or a first-publish 404 |
| 7 | Set allowWrites to true and heroTitle to QA hero 01. Send 03 -> Save full draft | 200. Revision increments. Clear heroTitle afterwards |
| 8 | 03 -> Preview, then 06 -> Public pages/{{slug}} | Preview contains QA hero 01. Public still has the earlier value or 404 |
| 9 | Choose one publication path below | 200 with publishedVersionId and version |
| 10 | 06 -> Public pages/{{slug}} | Verify data.landing.hero.title is QA hero 01. Check the ETag |
| 11 | 03 -> Versions, then Version detail | Verify the published snapshot and version number |

**Normal review.** Save, Submit, then log in as a different reviewer, confirm permissions and Approve the same revision. Log in as the publisher, reload Metadata and Load draft, verify the approved revision and publish with publishReason empty. A reviewer cannot approve their own saved revision. There is no user-creation or role-assignment API. This path needs pre-provisioned users.

**Single bootstrap administrator on an isolated test database.** If My permissions includes content.override, set publishReason to `Local QA publication of test copy`, send Publish, and clear the reason immediately. The collection adds override and reason only to Publish. This tests an audited override, not independent review.

**Restore the test copy.** Change heroTitle back to the recorded title, reload the draft, save and publish through the appropriate workflow. If the test home began unpublished, use Unpublish to return the public URL to 404. Unpublish retains drafts and version history. Finish with Logout, clear saved secrets and set allowWrites back to false.

### Test without editing home

Send Create and select test page with a fresh scratchSlug. It populates scratchId, pageId and slug. Run Metadata and Load draft. Edit the pageDraft collection variable as JSON using the generic page example below. Save, preview and publish. Use Rename test page only for the scratch record. Unpublish before Archive unpublished test page. Archiving is a soft delete and still reserves the slug. Select home again and reload Metadata and Load draft before testing home.

### How to use the generated bodies

The collection builds loginJson, draftJson, publicationJson and accountJson in pre-request scripts. To change a field other than heroTitle, edit the saved pageDraft, settingsDraft or navigationDraft variable **after** Load draft. Another Load draft replaces local edits. For manual negative cases, duplicate a request, remove its pre-request script and replace the raw variable with the literal example body. Do not send collection placeholders in a plain HTTP client.

## 3. Finding pages and fields

| Goal | Query or response location |
|---|---|
| Find home UUID | GET /content/home -> data.id |
| Find any non-archived page | GET /content/pages?limit=25 -> inspect each id, slug and title |
| Find by slug when public | GET /public/pages/home or substitute the exact lowercase slug |
| Find current live UUID | GET /content/pages/{id} -> data.published_version_id |
| Find review status | GET /content/pages/{id}/draft -> data.review.status. review can be null |
| Find draft revision | data.revision and the ETag response header |
| Find previous versions | GET /content/pages/{id}/versions -> data[].id and version_number |
| Find a session UUID | GET /auth/sessions -> data[].id, created_at and expiry fields |

There is **no server-side keyword search, product search or title filter**. Use Find in the response body or filter locally. For sessions, pages and versions pass `?limit=25` and then `?limit=25&cursor=UUID` using meta.nextCursor. Stop when it is null. Limit is 1-100, default 25. Omit cursor on the first page. The cursor is a UUID, not an offset. Versions are newest first.

For example, with jq installed and a published home, search product names and inspect the hero.

```bash
BASE=http://localhost:4000/api/v1
curl -fsS "$BASE/public/pages/home" | jq '.data.landing.hero'
curl -fsS "$BASE/public/pages/home" | jq '.data.landing.products.products[] | select(.partName | test("brake"; "i")) | {partName,price,image}'
```

### Landing-page field map

Start with `data.content.landing` for draft and preview, or `data.landing` for the public page. The template returns `data.landing`. Search for these keys in the JSON viewer.

| Area | Example relative field |
|---|---|
| Branding and metadata | site.metadata.title, site.telemetryHeading.title |
| Header | navigation.links[0].label, navigation.links[0].href |
| Hero | hero.title, hero.highlight, hero.description, hero.benefits[0].detail |
| Vehicle selector | ["vehicle-categories"].categories[0].primaryHref |
| Stats and brands | network.stats[0].value, network.brands[0].name |
| Trust | trust.trustCards[0].text |
| Search UI copy | search.searchTabs[0].placeholder, search.quickFilters[0] |
| Products | products.products[0].partName, price, image, webpImage |
| OE promise | ["oe-promise"].points[0] |
| Workflow and reviews | workflow.workflow[0].title, workflow.testimonials[0].quote |
| Telemetry | telemetry.requestedParts[0].quantity |
| Categories | categories.categories[0].title |
| Footer | footer.email, footer.emailHref, footer.columns[0].links[0].href |

The search section configures the UI text. The API does not perform the vehicle or parts search. The home snapshot's navigation and site fields are independent of the separate navigation and settings documents.

## 4. Authentication

All paths below follow `/api/v1`. JSON bodies require `Content-Type: application/json`. Use `Authorization: Bearer ACCESS_TOKEN` on every /content request and the protected account requests. Successful JSON is wrapped in data. A 204 response has no body.

| Method and path | Headers or body | Expected result |
|---|---|---|
| POST /auth/login | Origin and {"email":"qa@example.org","password":"YOUR_PASSWORD"} | 200, data.accessToken, expiresIn 600 seconds and refresh cookie |
| POST /auth/refresh | Origin and current refresh cookie, empty body | 200, new token and rotated cookie |
| POST /auth/logout | Origin and current cookie, empty body | 204, clears cookie and revokes matching session |
| GET /auth/me | Bearer | 200, id, email, permissions |
| GET /auth/sessions | Bearer, optional limit and cursor | 200, active sessions for this user |
| DELETE /auth/sessions/{sessionId} | Bearer, own session UUID | 204, revokes it. Another user's session yields 404 |
| POST /auth/forgot-password | {"email":"qa@example.org"} | Default server 503 because mail is absent. With mail service 204 |
| POST /auth/reset-password | {"token":"RESET_TOKEN","password":"NEW_PASSWORD"} | 204 for valid unexpired token |
| POST /auth/accept-invite | {"token":"INVITE_TOKEN","password":"NEW_PASSWORD"} | 204 for a valid invite and invited user |

Use an exact Origin header for login, refresh and logout, including in Postman. Keep cookies enabled and consistently use localhost or the same configured hostname. The HttpOnly cookie is sparelab_refresh, scoped to /api/v1/auth. An already-used refresh token can revoke the session. Keep only the newest cookie. Logout may return 204 with a missing cookie, so verify revocation with the former bearer token. Login and forgot-password share limits of 10 per account and 60 per IP per 15 minutes. Reset and invite consumption use the IP limit.

Account tokens contain 43 URL-safe characters and are different from JWTs. The new password must have 12-256 characters. Invalid format yields 422. Expired, consumed or unknown well-formed tokens yield 400. Success invalidates account tokens and sessions. No invitation creation endpoint is registered. The default startup supplies neither mail nor an invite issuer, so valid-token tests need prepared fixtures or those services.

### Example using curl

Use a local test account. The following commands require jq and run in the same Bash terminal. The password is read without echoing it. This example uses the access token only.

```bash
BASE=http://localhost:4000/api/v1
ORIGIN=http://localhost:3000
read -rp 'QA email: ' EMAIL
read -rsp 'QA password: ' PASSWORD; echo
TOKEN=$(printf '%s' "$PASSWORD" | jq -Rs --arg email "$EMAIL" '{email:$email,password:.}' |
  curl -fsS "$BASE/auth/login" -H "Origin: $ORIGIN" -H 'Content-Type: application/json' --data-binary @- |
  jq -er '.data.accessToken')
unset PASSWORD
curl -fsS "$BASE/auth/me" -H "Authorization: Bearer $TOKEN" | jq .data
PAGE=$(curl -fsS "$BASE/content/home" -H "Authorization: Bearer $TOKEN" | jq -er '.data.id')
curl -fsS "$BASE/content/pages/$PAGE/draft" -H "Authorization: Bearer $TOKEN" |
  jq '.data | {revision,review,title:.content.landing.hero.title}'
unset TOKEN
```

## 5. Pages

| Method and path | Permission | Test input and result |
|---|---|---|
| GET /content/home | content.read | 200, home id |
| GET /content/home/template | content.read | 200, original starter content from db/landing.json |
| GET /content/pages | content.read | 200, non-archived pages with pagination |
| POST /content/pages | content.create | {"slug":"qa-landing-01","title":"QA landing"} -> 201 with id and initial draft |
| PATCH /content/pages/{id} | content.edit | {"title":"Updated title"} -> 200. Can also send slug when unpublished |
| DELETE /content/pages/{id} | content.archive | 204 for unpublished page. A published page returns 409 |

Slugs allow lowercase letters, digits and single separating hyphens, up to 100 characters. Titles are trimmed to 1-200 characters. A duplicate slug returns 409. Changing the page title updates metadata independently of the draft's SEO title and hero. Keep the home slug stable.

## 6. Document operations

Each row in the following table exists at **all three** base paths, for 36 operations. Append the suffix to the chosen base. Use the UUID from Select home for a home-page edit.

| Document | Base path | Required read permission | Save permission |
|---|---|---|---|
| Page | /content/pages/{id} | content.read | content.edit |
| Navigation | /content/navigation | content.read | content.edit |
| Settings | /content/settings | settings.read | settings.edit |

| Method and suffix | Additional permission | Expected 200 response |
|---|---|---|
| GET base directly | - | Metadata including draft_revision and published_version_id |
| GET /draft | - | data.content, revision, savedAt, review and quoted ETag |
| GET /preview | - | Saved draft with any supported media references resolved |
| PUT /draft | Save permission above | Updated draft, incremented revision and new ETag |
| GET /versions | - | Paginated published snapshots, optionally limit and cursor |
| GET /versions/{versionId} | - | One historical snapshot including content |
| POST /submit | content.submit | status in_review |
| POST /approve | content.review | status approved for a different reviewer's decision |
| POST /reject | content.review | status rejected with comment |
| POST /publish | content.publish | id, publishedVersionId and version |
| POST /unpublish | content.unpublish | publishedVersionId and version become null |
| POST /rollback | content.rollback | New published version from the selected historical snapshot |

**Role checks.** Viewer can read drafts, previews and history. Editor also creates, edits and submits content. Reviewer can approve or reject. Content manager adds archive, publication, rollback and settings edits to editor permissions. Super-admin has all registered permissions. Check /auth/me for the actual account. Normal self-approval is blocked even for super-admin.

### PUT /draft

Always use the complete `data.content` from the last GET /draft. Do not send the enclosing data, review, revision or timestamps. Use the exact ETag, for example `If-Match: "draft-1"`. The quotes are part of the value. After saving, use the new ETag. A draft is limited to 512 KiB. The JSON parser accepts at most 1 MiB.

**Home.** Preserve schemaVersion, seo, sections and all 13 landing groups. If an older draft lacks landing, copy the landing property from GET /content/home/template into the draft. Keep unrelated edits intact. Use plain text. Arrays in landing require 1-100 entries. Keep existing icon and identifier choices. Links accept local paths, anchors, HTTPS, mailto or tel. Product images accept a local path or HTTPS URL. The template shows the exact shape.

**Generic scratch page example**

```json
{
  "schemaVersion": 1,
  "seo": {"title":"QA page","description":"Preview test"},
  "sections": [
    {"id":"qa-hero","type":"hero","visible":true,
     "content":{"heading":"QA heading","description":"Draft only"}}
  ]
}
```

Generic sections support hero, features, services, testimonials, contact and footer. IDs must be unique. Use at most 100 sections. Do not use the scratch payload for home.

**Navigation example**

```json
{"schemaVersion":1,"items":[{"label":"Home","url":"/"},{"label":"Products","url":"/products"}]}
```

**Settings example**

```json
{"schemaVersion":1,"siteName":"SpareLab QA","seo":{"title":"SpareLab","description":"Local QA"}}
```

### Review and publication bodies

Replace 2 with the saved revision. Replace placeholder UUID strings with actual values. Use JSON null without quotes for a page that has no published version.

| Action | Example request body |
|---|---|
| Submit | `{"expectedRevision":2,"comment":"Ready to review"}` |
| Approve | `{"expectedRevision":2}` |
| Reject | `{"expectedRevision":2,"comment":"Check the price"}` |
| Publish first version | `{"expectedRevision":2,"expectedVersionId":null}` |
| Publish next version | `{"expectedRevision":3,"expectedVersionId":"CURRENT_UUID"}` |
| Authorized test override | `{"expectedRevision":2,"expectedVersionId":null,"override":true,"reason":"Local QA publication"}` |
| Unpublish | `{"expectedVersionId":"CURRENT_UUID"}` |
| Rollback | `{"expectedVersionId":"CURRENT_UUID","versionId":"OLDER_UUID","reason":"Restore verified copy"}` |

- Submit after saving. Only an in-review revision can be approved or rejected. Rejection requires a nonempty comment. Comments and reasons allow 1-2,000 characters. A new save creates a new revision needing review.
- For publish, unpublish and rollback include `Idempotency-Key: qa-run-001` or a fresh UUID. Use 1-128 printable non-space ASCII characters. The collection creates a fresh value per send. For a retry test, pin the same key and **identical body** before both sends. The collection updates its current version automatically, so freeze the body for this test. An exact replay returns the same response. Changed input with the same key returns 409 during the one-day retention window.
- expectedRevision guards against another edit. expectedVersionId is the **current** live UUID, required on unpublish and rollback and optional on publish. The collection supplies both guards after Metadata and Load draft. Reload both after a conflict.
- For normal rollback, get the older Version detail, save its data.content as the current draft, submit and obtain independent approval. Set pageVersionId, navigationVersionId or settingsVersionId to the **older** UUID, keep the current live UUID in the Current variable and send Rollback. The server creates a new version. Unpublish removes public access and preserves history.

## 7. Public API

| Method and path | Published result |
|---|---|
| GET /public/pages/{slug} | Use /public/pages/home for data.landing. Generic pages have data.seo and data.sections |
| GET /public/navigation | data.items |
| GET /public/settings | data.siteName and optional SEO |

No bearer token required. Check data.version, meta.publishedAt and the published ETag. Unpublished, unknown and archived resources return 404. Use the previous published ETag in If-None-Match for a conditional GET. An unchanged response may return 304 without a body. Disable request cache-bypass headers when testing 304. Public responses request revalidation. Draft and preview responses use private, no-store.

The current static Next.js project still reads bundled content. To verify this backend, inspect the API response. Seeing a changed title in the public API alone does not update the deployed site. The frontend must fetch and render these values.

## 8. Test matrix

Run negative tests on a scratch page. Record expected and actual status, requestId, role and revision. Redact tokens, cookies, passwords and personal data in bug reports.

| Test | Expected |
|---|---|
| GET /content/home with no bearer token | 401 INVALID_AUTHENTICATION |
| Login with missing or wrong Origin | 403 INVALID_ORIGIN |
| Correct Origin and wrong password | 401 |
| GET /content/pages?limit=101 or invalid UUID | 422 VALIDATION_ERROR |
| Create the same slug twice | 409 CONFLICT |
| Save without If-Match or without its quotes | 400 INVALID_IF_MATCH |
| Save once and repeat with the old ETag | 412 REVISION_CONFLICT |
| Save home with no landing object | 422 MISSING_LANDING |
| Invalid URL scheme, missing hero or unknown field | 422 VALIDATION_ERROR |
| Request preview after a save | New text appears. Public retains its last version |
| Approve without submission | 409 INVALID_STATE with review permission |
| Submit and approve your own saved revision with review permission | 403 SELF_APPROVAL |
| Reject with no comment | 422 |
| Publish with no Idempotency-Key | 400 INVALID_IDEMPOTENCY_KEY |
| Publish a fresh unapproved draft without override | 409 INVALID_STATE |
| Override without permission or without a reason | 403 or 422 respectively |
| Publish, change the draft, fetch public again | Same live version until next publication |
| Unpublish, fetch public, then list versions | 404 public, 200 history |
| Logout and reuse token for the revoked session | 401 |

## 9. Troubleshooting

Errors normally have this shape. Validation responses can also include error.details with paths and messages.

```json
{"error":{"code":"REVISION_CONFLICT","message":"The draft or published version has changed"},"requestId":"REQUEST_UUID"}
```

| Symptom | Check |
|---|---|
| Connection refused | Start the server, verify PORT and check startup errors. The website and API must use different ports |
| Startup validation fails | Check DATABASE_URL, JWT_SECRET length, SITE_ORIGIN and .env loading |
| Login fails after migration | Confirm both bootstrap values were set on first setup and that the API points at the same database |
| Postman skipped a write | Check allowWrites is the string true. Select the intended page and load its draft again |
| Empty variable or JSON.parse error | Run Login, Select home, Metadata and Load draft in order. Do not define duplicate environment variables |
| 401 after ten minutes | Refresh with the latest cookie and Origin or log in again |
| 403 | Check Origin, account permissions, and whether the reviewer saved this revision |
| 404 | Verify /api/v1 prefix, slug vs UUID, publication state and archive state |
| 409 or 412 | Reload metadata, draft and review. Reconcile edits. Use a new key for a new operation |
| 413 or 415 | Check document size, JSON headers, encoding and charset |
| 422 | Inspect error.details for the exact field. Keep the template structure |
| 429 | Wait for the rate-limit window before retrying |
| 500 or 503 | Capture requestId, check backend logs, database readiness, migrations and service configuration |

No upload, image management, email delivery, invitation creation, user administration, role management, audit-query or full-text search service is provided by these routes. The default startup has no storage adapter. Avoid UUID media references in basic tests. Existing product paths and HTTPS URLs are plain data. No production database or deployed site is needed for the automated tests.

## 10. QA execution plan

Use this plan with the Postman collection. Record results in QA-CHECKLIST.html. Every row begins as Not run. A documented expectation is not evidence that a test passed.

### How to run the suite

1. **Prepare** a disposable database and local accounts. Record the date, application revision, Node version and database name. Use the base URL from section 1 for all relative paths. Replace {id} with the selected page UUID. Use separate login sessions when checking different roles.
2. **First pass** - ENV-01 through ENV-04, AUTH-01 through AUTH-04, PAGE-01 through PAGE-04. Select home again after creating a scratch page. Run HOME-01 through HOME-05, then publish using HOME-10 and verify HOME-11. Check the next draft remains private with HOME-12. Leave logout and cleanup until the end.
3. **Full run** - repeat the document lifecycle for home, navigation and settings. First save the original content and live status. Use each document's own Metadata, Load draft, Save and Publish requests. Run FIELD cases with the home draft selected. Each case is independent unless it explicitly refers to an earlier state. Reload the right fixture before each negative test.
4. **Single administrator** - mark independent review and role comparisons Blocked until users exist. Use the explicit publish override from section 2 only in local testing. For rollback without a reviewer, duplicate the rollback request and use a literal body including override true and a nonempty reason if authorized. Record the override and keep normal review coverage separate.
5. **Record** actual HTTP status, error code, redacted request ID, revision or version and evidence for each test. Use Pass only when every assertion matches. For a negative test a correct rejection is a pass. For a failed write also check that the previous draft and public version remain intact. A missing prerequisite is Blocked. Use N/A only for explicitly excluded scope.
6. **Finish** by restoring test data and checking logout. Export results. Report passed, failed, blocked, not run and excluded separately. Do not mark full coverage complete with missing roles or untested publication paths.

### Priorities and release decision

- **P0** - core startup, data integrity, access controls, publishing and cleanup. Investigate failures before release. A private draft becoming public or an unauthorized write is a release blocker.
- **P1** - validation, concurrency, recovery, history and boundary checks. Record each failure and retest after a fix.
- **P2** - additional integration checks requiring external services or future frontend work. Track these separately from API-only readiness.
- For a complete API sign-off, run all in-scope tests, resolve failures and explicitly list any remaining blocks. Record the test account role, never its credentials.

### Read-only PostgreSQL checks

Use DBeaver or psql against the isolated test database. Compare timestamps and identifiers for the specific run. New drafts do not create published versions. A rollback creates a new version, while unpublish clears the live pointer.

```sql
SELECT p.id, p.slug, p.kind, p.draft_revision, p.published_version_id,
       d.content #>> '{landing,hero,title}' AS draft_title,
       v.content #>> '{landing,hero,title}' AS live_title
FROM pages p JOIN page_drafts d ON d.page_id=p.id
LEFT JOIN page_versions v ON v.page_id=p.id AND v.id=p.published_version_id
WHERE p.archived_at IS NULL ORDER BY p.slug;

SELECT p.slug, r.draft_revision, r.status, r.reviewer_id
FROM reviews r JOIN pages p ON p.id=r.page_id ORDER BY r.updated_at DESC LIMIT 20;

SELECT p.slug, v.id, v.version_number, v.source_version_id, v.created_at
FROM page_versions v JOIN pages p ON p.id=v.page_id ORDER BY v.created_at DESC LIMIT 20;

SELECT action, resource_id, request_id, created_at
FROM audit_events ORDER BY created_at DESC LIMIT 20;

SELECT event_type, processed_at, attempts FROM outbox
WHERE event_type='publication.changed' ORDER BY next_attempt_at DESC LIMIT 20;
```

An outbox record confirms that the event was queued. It does not confirm delivery to the Next.js site.

### Example defect report

```text
Test ID and environment    RULE-02 / local QA / build identifier
Role and prerequisite      Editor, two clients opened revision 5
Action                     Client A saves, then B saves with the old tag
Expected                   B receives 412 and A's change remains
Actual                     Record HTTP status, error code and saved revision
Evidence                   Redacted requestId and screenshot or log reference
Impact and retest          State affected, issue ID, fixed build and retest result
```

### Endpoint coverage index

Collection folder numbers match the Postman collection. The route labels below use collection variable names. For example, scratchId and pageId fill the same page UUID slot.

| Method and route | Folder | Request | Test IDs |
|---|---|---|---|
| POST /auth/login | 01 | Login | AUTH-01, AUTH-14, AUTH-15 |
| GET /auth/me | 01 | My permissions | AUTH-02, AUTH-17 |
| GET /auth/sessions | 01 | My sessions | AUTH-03 |
| POST /auth/refresh | 01 | Refresh token | AUTH-04, AUTH-16 |
| GET /content/home | 02 | Select home | AUTH-18, PAGE-01 |
| GET /content/home/template | 02 | Home template | PAGE-02 |
| GET /content/pages | 02 | List pages | PAGE-03, PAGE-10 |
| POST /content/pages | 02 | Create and select test page | PAGE-04, PAGE-05, PAGE-06, RULE-13 |
| PATCH /content/pages/{scratchId} | 02 | Rename test page | PAGE-07, PAGE-08 |
| GET /content/pages/{pageId} | 03 | Metadata | PAGE-11, HOME-01 |
| GET /content/pages/{pageId}/draft | 03 | Load draft | HOME-02 |
| PUT /content/pages/{pageId}/draft | 03 | Save full draft | HOME-03, HOME-12, FIELD-01, FIELD-02, FIELD-03, FIELD-04, FIELD-05, FIELD-06, FIELD-07, FIELD-08, FIELD-09, FIELD-10, FIELD-11, FIELD-12, FIELD-13, FIELD-14, RULE-01, RULE-02, RULE-03, RULE-04, RULE-05, RULE-06, RULE-07, RULE-08, RULE-09, RULE-12, ROLE-02 |
| GET /content/pages/{pageId}/preview | 03 | Preview | HOME-04, ROLE-01 |
| POST /content/pages/{pageId}/submit | 03 | Submit | HOME-06, HOME-08, ROLE-08, ROLE-09 |
| POST /content/pages/{pageId}/approve | 03 | Approve | HOME-09, ROLE-05, ROLE-07 |
| POST /content/pages/{pageId}/reject | 03 | Reject | HOME-07, ROLE-06 |
| GET /content/pages/{pageId}/versions | 03 | Versions | HOME-14 |
| GET /content/pages/{pageId}/versions/{pageVersionId} | 03 | Version detail | HOME-15, PUB-08 |
| POST /content/pages/{pageId}/publish | 03 | Publish | HOME-10, HOME-13, ROLE-04, ROLE-10, PUB-01, PUB-02, PUB-03, PUB-04, PUB-05 |
| POST /content/pages/{pageId}/unpublish | 03 | Unpublish | HOME-17, PUB-06 |
| POST /content/pages/{pageId}/rollback | 03 | Rollback | HOME-16, PUB-07 |
| GET /content/navigation | 04 | Metadata | NAV-01 |
| GET /content/navigation/draft | 04 | Load draft | NAV-02 |
| PUT /content/navigation/draft | 04 | Save full draft | NAV-03, NAV-12, RULE-10 |
| GET /content/navigation/preview | 04 | Preview | NAV-04 |
| POST /content/navigation/submit | 04 | Submit | NAV-06, NAV-08 |
| POST /content/navigation/approve | 04 | Approve | NAV-09 |
| POST /content/navigation/reject | 04 | Reject | NAV-07 |
| GET /content/navigation/versions | 04 | Versions | NAV-14 |
| GET /content/navigation/versions/{navigationVersionId} | 04 | Version detail | NAV-15 |
| POST /content/navigation/publish | 04 | Publish | NAV-10, NAV-13 |
| POST /content/navigation/unpublish | 04 | Unpublish | NAV-17 |
| POST /content/navigation/rollback | 04 | Rollback | NAV-16 |
| GET /content/settings | 05 | Metadata | SITE-01 |
| GET /content/settings/draft | 05 | Load draft | SITE-02 |
| PUT /content/settings/draft | 05 | Save full draft | SITE-03, SITE-12, RULE-11, ROLE-03 |
| GET /content/settings/preview | 05 | Preview | SITE-04 |
| POST /content/settings/submit | 05 | Submit | SITE-06, SITE-08 |
| POST /content/settings/approve | 05 | Approve | SITE-09 |
| POST /content/settings/reject | 05 | Reject | SITE-07 |
| GET /content/settings/versions | 05 | Versions | SITE-14 |
| GET /content/settings/versions/{settingsVersionId} | 05 | Version detail | SITE-15 |
| POST /content/settings/publish | 05 | Publish | SITE-10, SITE-13 |
| POST /content/settings/unpublish | 05 | Unpublish | SITE-17 |
| POST /content/settings/rollback | 05 | Rollback | SITE-16 |
| GET /public/pages/{slug} | 06 | Public pages/{{slug}} | PUB-09 |
| GET /public/navigation | 06 | Public navigation | NAV-05, NAV-11, NAV-18 |
| GET /public/settings | 06 | Public settings | SITE-05, SITE-11, SITE-18, PUB-10 |
| POST /auth/forgot-password | 07 | Request reset (default server has no mail) | AUTH-08, AUTH-09 |
| POST /auth/reset-password | 07 | reset-password | AUTH-10, AUTH-12 |
| POST /auth/accept-invite | 07 | accept-invite | AUTH-11, AUTH-13 |
| DELETE /content/pages/{scratchId} | 07 | Archive unpublished test page | PAGE-09, PAGE-12 |
| DELETE /auth/sessions/{sessionId} | 07 | Revoke selected session | AUTH-05, ROLE-11 |
| POST /auth/logout | 07 | Logout | AUTH-06, AUTH-07 |
| GET /health | 08 | Greet visitor and check CPU | See Quick health check |

## 11. Detailed test cases

145 cases. Use the inputs and headers from sections 4 to 7.

### Environment and migration

| ID | Priority | Request | Prerequisite | Steps | Expected |
|---|---|---|---|---|---|
| ENV-01 | P0 | npm test | Backend directory, Node 24.24 or pinned Node | Run npm ci then npm test. | Exit 0. Type-check and both isolated tests pass. |
| ENV-02 | P0 | node db/migrate.js | Disposable empty PostgreSQL database, both bootstrap values set | Run migration. Verify home, settings and navigation using the SQL below. | Three active records, each with a revision-1 draft. No live version yet. |
| ENV-03 | P1 | node db/migrate.js | Same QA database after first migration | Remove bootstrap keys. Repeat migration and compare IDs and draft data. | No duplicate roles, documents or changed drafts. |
| ENV-04 | P0 | GET /public/pages/home | Start Express using the QA .env | Send without a token before publishing. | 404 NOT_FOUND with requestId. Connection refused is a setup failure. |
| ENV-05 | P1 | OPTIONS /content/pages/{id}/draft | Browser configured with the expected origin | Send Origin, Access-Control-Request-Method PUT and Access-Control-Request-Headers authorization,content-type,if-match. | 204. Allow-Origin matches the configured origin, credentials allowed, requested headers allowed. |
| ENV-06 | P1 | GET /public/pages/home | Browser cross-origin check | Use Origin https://example.org when it is outside the configured list. | No matching Access-Control-Allow-Origin. Postman may still receive a response. |

### Authentication and accounts

| ID | Priority | Request | Prerequisite | Steps | Expected |
|---|---|---|---|---|---|
| AUTH-01 | P0 | POST /auth/login | Active QA account, exact Origin | Send correct email and password. | 200. Nonempty accessToken, expiresIn 600, HttpOnly sparelab_refresh cookie scoped to /api/v1/auth. No password hash. |
| AUTH-02 | P0 | GET /auth/me | Logged in | Send the latest bearer token. | 200. ID, email and permissions belong to the selected account. |
| AUTH-03 | P0 | GET /auth/sessions | Two separate logins for the same user | Send limit=1. Use returned meta.nextCursor for the next page. | 200. Distinct session IDs, expiry fields and no raw tokens. |
| AUTH-04 | P0 | POST /auth/refresh | Valid refresh cookie and Origin | Send empty body. Call /auth/me with the new token. | 200 on both. Refresh cookie rotates and a new access token is issued. |
| AUTH-05 | P0 | DELETE /auth/sessions/{sessionId} | Two sessions for one account, save their tokens separately | Revoke the second session from the first. Call /auth/me with each. | 204. Second session returns 401. First still returns 200. |
| AUTH-06 | P0 | POST /auth/logout | Active session with current cookie and Origin | Send logout then GET /auth/me using the former token. | 204, cookie cleared and token rejected with 401. |
| AUTH-07 | P1 | POST /auth/logout | Exact Origin, no cookie | Send empty body. | 204, no JSON body. This alone does not prove revocation. |
| AUTH-08 | P1 | POST /auth/forgot-password | Default server without mail adapter | Send the QA email. | 503 DEPENDENCY_UNAVAILABLE. Record actual email delivery separately. |
| AUTH-09 | P2 | POST /auth/forgot-password | Requires working test mailbox and mail adapter | Request a reset for an active QA account and then an unknown address. | Both return 204. Only the active account receives mail. Reset token expires after 30 minutes. |
| AUTH-10 | P2 | POST /auth/reset-password | Requires valid reset token for disposable account | Use accountToken and a new 12-256 character password. Check previous sessions and sign in again. | 204. Existing sessions invalid, new password works, same account token cannot be reused. |
| AUTH-11 | P2 | POST /auth/accept-invite | Requires pre-issued invite and invited user | Send invite token and a new password. Log in as that user. | 204. Account becomes active and login succeeds. |
| AUTH-12 | P1 | POST /auth/reset-password | No fixture needed | Use a short token and valid length password. | 422. Error details identify token. |
| AUTH-13 | P1 | POST /auth/accept-invite | No fixture needed | Use a short token and valid length password. | 422. Account state unchanged. |
| AUTH-14 | P1 | POST /auth/login | Exact Origin, disposable account | Use one incorrect password. | 401 INVALID_AUTHENTICATION. No accessToken. |
| AUTH-15 | P1 | POST /auth/login | Valid QA login body | Omit Origin. | 403 INVALID_ORIGIN. |
| AUTH-16 | P1 | POST /auth/refresh | Exact Origin, clear test cookie jar first | Send empty body. | 401. No replacement access token. |
| AUTH-17 | P1 | GET /auth/me | A QA session kept idle for more than 600 seconds | Call with the expired access token, then refresh using a valid cookie. | 401, then 200 on refresh. |
| AUTH-18 | P1 | GET /content/home | Clear the bearer header | Request the home ID. | 401 INVALID_AUTHENTICATION. |

### Page management

| ID | Priority | Request | Prerequisite | Steps | Expected |
|---|---|---|---|---|---|
| PAGE-01 | P0 | GET /content/home | Logged in with content.read | Select home. | 200. Capture data.id as pageId. |
| PAGE-02 | P0 | GET /content/home/template | Home selected | Compare data.landing against db/landing.json. | 200. All 13 groups match the original snapshot. |
| PAGE-03 | P0 | GET /content/pages | Home exists | List pages. Find the home slug. | 200. Correct home ID, no navigation/settings rows. |
| PAGE-04 | P0 | POST /content/pages | Editor or admin, unique scratchSlug | Create QA landing using collection request. | 201. Capture scratchId. GET draft starts with sections [] and revision 1. |
| PAGE-05 | P1 | POST /content/pages | Existing scratch page | Repeat creation with identical slug. | 409 CONFLICT. No duplicate row. |
| PAGE-06 | P1 | POST /content/pages | Editor | Try slug Bad Slug then title containing only spaces with a valid slug. | 422 for each. Check path for slug or title. |
| PAGE-07 | P1 | PATCH /content/pages/{id} | Scratch page only | Rename to QA revised. GET metadata, then GET draft. | 200. Metadata title changes. Existing SEO title is unchanged. |
| PAGE-08 | P1 | PATCH /content/pages/{id} | Published scratch page | Try changing slug to qa-new. | 409 INVALID_STATE. Original public URL still works. |
| PAGE-09 | P1 | DELETE /content/pages/{id} | Published scratch page | Try archiving before unpublish. | 409. Public page remains readable. |
| PAGE-10 | P1 | GET /content/pages | At least two pages | Use limit=1 until nextCursor is null. Repeat once with limit=101. | No duplicates across pages. 422 for invalid limit. |
| PAGE-11 | P1 | GET /content/pages/{id} | Reader | Use invalid UUID then an unused valid UUID. | 422 then 404. |
| PAGE-12 | P1 | DELETE /content/pages/{id} | Unpublished scratch page after all other tests | Archive it. Check list, metadata and public route. | 204. Absent from list. Metadata and public return 404. Reusing the slug still conflicts. |

### Landing page lifecycle

| ID | Priority | Request | Prerequisite | Steps | Expected |
|---|---|---|---|---|---|
| HOME-01 | P0 | GET /content/pages/{id} | Select HOME with read access | Read Metadata. Record document ID and published_version_id. | 200. Record current version UUID or JSON null for the publication guard. |
| HOME-02 | P0 | GET /content/pages/{id}/draft | Metadata loaded | Save a private copy of data.content, revision and the quoted ETag. | 200. ETag matches draft revision. Cache-Control private, no-store. |
| HOME-03 | P0 | PUT /content/pages/{id}/draft | Editor for page/navigation, manager for settings. Local test DB. | Set landing.hero.title to QA HOME A. For empty navigation use items=[{"label":"QA NAV A","url":"/"}]. Save full content with current If-Match. | 200. Revision increases by one, ETag changes, saved value is present. |
| HOME-04 | P0 | GET /content/pages/{id}/preview | Saved draft A | Inspect data.content.landing.hero.title. | 200. Value is QA HOME A. Private, no-store. Preview does not create a version. |
| HOME-05 | P0 | GET /public/pages/home | Draft A only | Read as anonymous visitor. | Previous public value remains or 404 if never published. Draft marker is absent. |
| HOME-06 | P0 | POST /content/pages/{id}/submit | Draft A, submit permission | Submit current revision. | 200. status in_review. GET draft shows the review. |
| HOME-07 | P1 | POST /content/pages/{id}/reject | Reviewer, submitted A | Reject with comment "Please revise the wording". | 200. status rejected. Comment persists. |
| HOME-08 | P1 | POST /content/pages/{id}/submit | Rejected A, submit permission | Resubmit same revision after rejection. | 200. status in_review. |
| HOME-09 | P0 | POST /content/pages/{id}/approve | Different reviewer than last draft author | Approve submitted revision A. | 200. status approved and reviewer_id belongs to reviewer. |
| HOME-10 | P0 | POST /content/pages/{id}/publish | Publisher, approved A or explicit local admin override | Use current version guard and fresh key. Record publishedVersionId as A. | 200. Version number issued. The returned UUID equals the metadata live version. |
| HOME-11 | P0 | GET /public/pages/home | Published A, no bearer header | Inspect data.landing.hero.title, version, meta.publishedAt, ETag and cache policy. | 200. Marker QA HOME A is live. Cache-Control public, no-cache. No draft review or editing data. |
| HOME-12 | P0 | PUT /content/pages/{id}/draft | A live. Reload Metadata and Load draft. | Change marker A to B using current ETag. Preview and read /public/pages/home. | 200. Preview shows B while public still shows A. |
| HOME-13 | P0 | POST /content/pages/{id}/publish | Submit and obtain independent approval for B or use local authorized override | Publish B with a fresh key and live UUID A. Read public again. | 200. New UUID B and higher version number. Public now shows B. |
| HOME-14 | P0 | GET /content/pages/{id}/versions | Two publications | Read limit=1 and use nextCursor. | 200. B precedes A. Version IDs differ. No duplicate entries. |
| HOME-15 | P0 | GET /content/pages/{id}/versions/{versionId} | Select A by UUID from history | Read data.content.landing.hero.title. | 200. Historical value remains A after publishing B. |
| HOME-16 | P1 | POST /content/pages/{id}/rollback | Save historical A content to current draft, obtain independent approval. Metadata still points to B. | Select older UUID A, expectedVersionId B, current revision and a reason. Use a fresh key. | 200. New version C contains A. GET public shows A. B remains in history. |
| HOME-17 | P0 | POST /content/pages/{id}/unpublish | Local test only. Live version C or B if rollback blocked. | Reload metadata and draft. Send Unpublish with exact live UUID and fresh key. | 200. publishedVersionId and version are null. History and draft remain readable. |
| HOME-18 | P0 | GET /public/pages/home | After unpublishing | Recheck anonymously. | 404 NOT_FOUND. The public API exposes no private copy. |

### Navigation lifecycle

| ID | Priority | Request | Prerequisite | Steps | Expected |
|---|---|---|---|---|---|
| NAV-01 | P0 | GET /content/navigation | Select NAV with read access | Read Metadata. Record document ID and published_version_id. | 200. Record current version UUID or JSON null for the publication guard. |
| NAV-02 | P0 | GET /content/navigation/draft | Metadata loaded | Save a private copy of data.content, revision and the quoted ETag. | 200. ETag matches draft revision. Cache-Control private, no-store. |
| NAV-03 | P0 | PUT /content/navigation/draft | Editor for page/navigation, manager for settings. Local test DB. | Set items[0].label to QA NAV A. For empty navigation use items=[{"label":"QA NAV A","url":"/"}]. Save full content with current If-Match. | 200. Revision increases by one, ETag changes, saved value is present. |
| NAV-04 | P0 | GET /content/navigation/preview | Saved draft A | Inspect data.content.items[0].label. | 200. Value is QA NAV A. Private, no-store. Preview does not create a version. |
| NAV-05 | P0 | GET /public/navigation | Draft A only | Read as anonymous visitor. | Previous public value remains or 404 if never published. Draft marker is absent. |
| NAV-06 | P0 | POST /content/navigation/submit | Draft A, submit permission | Submit current revision. | 200. status in_review. GET draft shows the review. |
| NAV-07 | P1 | POST /content/navigation/reject | Reviewer, submitted A | Reject with comment "Please revise the wording". | 200. status rejected. Comment persists. |
| NAV-08 | P1 | POST /content/navigation/submit | Rejected A, submit permission | Resubmit same revision after rejection. | 200. status in_review. |
| NAV-09 | P0 | POST /content/navigation/approve | Different reviewer than last draft author | Approve submitted revision A. | 200. status approved and reviewer_id belongs to reviewer. |
| NAV-10 | P0 | POST /content/navigation/publish | Publisher, approved A or explicit local admin override | Use current version guard and fresh key. Record publishedVersionId as A. | 200. Version number issued. The returned UUID equals the metadata live version. |
| NAV-11 | P0 | GET /public/navigation | Published A, no bearer header | Inspect data.items[0].label, version, meta.publishedAt, ETag and cache policy. | 200. Marker QA NAV A is live. Cache-Control public, no-cache. No draft review or editing data. |
| NAV-12 | P0 | PUT /content/navigation/draft | A live. Reload Metadata and Load draft. | Change marker A to B using current ETag. Preview and read /public/navigation. | 200. Preview shows B while public still shows A. |
| NAV-13 | P0 | POST /content/navigation/publish | Submit and obtain independent approval for B or use local authorized override | Publish B with a fresh key and live UUID A. Read public again. | 200. New UUID B and higher version number. Public now shows B. |
| NAV-14 | P0 | GET /content/navigation/versions | Two publications | Read limit=1 and use nextCursor. | 200. B precedes A. Version IDs differ. No duplicate entries. |
| NAV-15 | P0 | GET /content/navigation/versions/{versionId} | Select A by UUID from history | Read data.content.items[0].label. | 200. Historical value remains A after publishing B. |
| NAV-16 | P1 | POST /content/navigation/rollback | Save historical A content to current draft, obtain independent approval. Metadata still points to B. | Select older UUID A, expectedVersionId B, current revision and a reason. Use a fresh key. | 200. New version C contains A. GET public shows A. B remains in history. |
| NAV-17 | P0 | POST /content/navigation/unpublish | Local test only. Live version C or B if rollback blocked. | Reload metadata and draft. Send Unpublish with exact live UUID and fresh key. | 200. publishedVersionId and version are null. History and draft remain readable. |
| NAV-18 | P0 | GET /public/navigation | After unpublishing | Recheck anonymously. | 404 NOT_FOUND. The public API exposes no private copy. |

### Settings lifecycle

| ID | Priority | Request | Prerequisite | Steps | Expected |
|---|---|---|---|---|---|
| SITE-01 | P0 | GET /content/settings | Select SITE with read access | Read Metadata. Record document ID and published_version_id. | 200. Record current version UUID or JSON null for the publication guard. |
| SITE-02 | P0 | GET /content/settings/draft | Metadata loaded | Save a private copy of data.content, revision and the quoted ETag. | 200. ETag matches draft revision. Cache-Control private, no-store. |
| SITE-03 | P0 | PUT /content/settings/draft | Editor for page/navigation, manager for settings. Local test DB. | Set siteName to QA SITE A. For empty navigation use items=[{"label":"QA NAV A","url":"/"}]. Save full content with current If-Match. | 200. Revision increases by one, ETag changes, saved value is present. |
| SITE-04 | P0 | GET /content/settings/preview | Saved draft A | Inspect data.content.siteName. | 200. Value is QA SITE A. Private, no-store. Preview does not create a version. |
| SITE-05 | P0 | GET /public/settings | Draft A only | Read as anonymous visitor. | Previous public value remains or 404 if never published. Draft marker is absent. |
| SITE-06 | P0 | POST /content/settings/submit | Draft A, submit permission | Submit current revision. | 200. status in_review. GET draft shows the review. |
| SITE-07 | P1 | POST /content/settings/reject | Reviewer, submitted A | Reject with comment "Please revise the wording". | 200. status rejected. Comment persists. |
| SITE-08 | P1 | POST /content/settings/submit | Rejected A, submit permission | Resubmit same revision after rejection. | 200. status in_review. |
| SITE-09 | P0 | POST /content/settings/approve | Different reviewer than last draft author | Approve submitted revision A. | 200. status approved and reviewer_id belongs to reviewer. |
| SITE-10 | P0 | POST /content/settings/publish | Publisher, approved A or explicit local admin override | Use current version guard and fresh key. Record publishedVersionId as A. | 200. Version number issued. The returned UUID equals the metadata live version. |
| SITE-11 | P0 | GET /public/settings | Published A, no bearer header | Inspect data.siteName, version, meta.publishedAt, ETag and cache policy. | 200. Marker QA SITE A is live. Cache-Control public, no-cache. No draft review or editing data. |
| SITE-12 | P0 | PUT /content/settings/draft | A live. Reload Metadata and Load draft. | Change marker A to B using current ETag. Preview and read /public/settings. | 200. Preview shows B while public still shows A. |
| SITE-13 | P0 | POST /content/settings/publish | Submit and obtain independent approval for B or use local authorized override | Publish B with a fresh key and live UUID A. Read public again. | 200. New UUID B and higher version number. Public now shows B. |
| SITE-14 | P0 | GET /content/settings/versions | Two publications | Read limit=1 and use nextCursor. | 200. B precedes A. Version IDs differ. No duplicate entries. |
| SITE-15 | P0 | GET /content/settings/versions/{versionId} | Select A by UUID from history | Read data.content.siteName. | 200. Historical value remains A after publishing B. |
| SITE-16 | P1 | POST /content/settings/rollback | Save historical A content to current draft, obtain independent approval. Metadata still points to B. | Select older UUID A, expectedVersionId B, current revision and a reason. Use a fresh key. | 200. New version C contains A. GET public shows A. B remains in history. |
| SITE-17 | P0 | POST /content/settings/unpublish | Local test only. Live version C or B if rollback blocked. | Reload metadata and draft. Send Unpublish with exact live UUID and fresh key. | 200. publishedVersionId and version are null. History and draft remain readable. |
| SITE-18 | P0 | GET /public/settings | After unpublishing | Recheck anonymously. | 404 NOT_FOUND. The public API exposes no private copy. |

### Landing field checks

| ID | Priority | Request | Prerequisite | Steps | Expected |
|---|---|---|---|---|---|
| FIELD-01 | P1 | PUT /content/pages/{id}/draft | Home selected. Load draft. Clear heroTitle. | Under landing change only site.metadata.title to QA metadata. If already equal use another valid value. Save, preview, then reload. | 200. Same value and type in all three responses. Unrelated fields unchanged. Public keeps previous value until publish. |
| FIELD-02 | P1 | PUT /content/pages/{id}/draft | Home selected. Load draft. Clear heroTitle. | Under landing change only navigation.links[0].label to QA navigation. If already equal use another valid value. Save, preview, then reload. | 200. Same value and type in all three responses. Unrelated fields unchanged. Public keeps previous value until publish. |
| FIELD-03 | P1 | PUT /content/pages/{id}/draft | Home selected. Load draft. Clear heroTitle. | Under landing change only hero.title to QA heading. If already equal use another valid value. Save, preview, then reload. | 200. Same value and type in all three responses. Unrelated fields unchanged. Public keeps previous value until publish. |
| FIELD-04 | P1 | PUT /content/pages/{id}/draft | Home selected. Load draft. Clear heroTitle. | Under landing change only vehicle-categories.categories[0].primaryHref to /qa-vehicles. If already equal use another valid value. Save, preview, then reload. | 200. Same value and type in all three responses. Unrelated fields unchanged. Public keeps previous value until publish. |
| FIELD-05 | P1 | PUT /content/pages/{id}/draft | Home selected. Load draft. Clear heroTitle. | Under landing change only network.stats[0].value to 42 (number). If already equal use another valid value. Save, preview, then reload. | 200. Same value and type in all three responses. Unrelated fields unchanged. Public keeps previous value until publish. |
| FIELD-06 | P1 | PUT /content/pages/{id}/draft | Home selected. Load draft. Clear heroTitle. | Under landing change only trust.trustCards[0].text to QA trust. If already equal use another valid value. Save, preview, then reload. | 200. Same value and type in all three responses. Unrelated fields unchanged. Public keeps previous value until publish. |
| FIELD-07 | P1 | PUT /content/pages/{id}/draft | Home selected. Load draft. Clear heroTitle. | Under landing change only search.searchTabs[0].placeholder to QA search. If already equal use another valid value. Save, preview, then reload. | 200. Same value and type in all three responses. Unrelated fields unchanged. Public keeps previous value until publish. |
| FIELD-08 | P1 | PUT /content/pages/{id}/draft | Home selected. Load draft. Clear heroTitle. | Under landing change only products.products[0].price to QA price. If already equal use another valid value. Save, preview, then reload. | 200. Same value and type in all three responses. Unrelated fields unchanged. Public keeps previous value until publish. |
| FIELD-09 | P1 | PUT /content/pages/{id}/draft | Home selected. Load draft. Clear heroTitle. | Under landing change only products.products[0].image to /products/brake-disc.png. If already equal use another valid value. Save, preview, then reload. | 200. Same value and type in all three responses. Unrelated fields unchanged. Public keeps previous value until publish. |
| FIELD-10 | P1 | PUT /content/pages/{id}/draft | Home selected. Load draft. Clear heroTitle. | Under landing change only oe-promise.points[0] to QA promise. If already equal use another valid value. Save, preview, then reload. | 200. Same value and type in all three responses. Unrelated fields unchanged. Public keeps previous value until publish. |
| FIELD-11 | P1 | PUT /content/pages/{id}/draft | Home selected. Load draft. Clear heroTitle. | Under landing change only workflow.testimonials[0].quote to QA testimonial. If already equal use another valid value. Save, preview, then reload. | 200. Same value and type in all three responses. Unrelated fields unchanged. Public keeps previous value until publish. |
| FIELD-12 | P1 | PUT /content/pages/{id}/draft | Home selected. Load draft. Clear heroTitle. | Under landing change only telemetry.requestedParts[0].quantity to 3 (number). If already equal use another valid value. Save, preview, then reload. | 200. Same value and type in all three responses. Unrelated fields unchanged. Public keeps previous value until publish. |
| FIELD-13 | P1 | PUT /content/pages/{id}/draft | Home selected. Load draft. Clear heroTitle. | Under landing change only categories.categories[0].title to QA category. If already equal use another valid value. Save, preview, then reload. | 200. Same value and type in all three responses. Unrelated fields unchanged. Public keeps previous value until publish. |
| FIELD-14 | P1 | PUT /content/pages/{id}/draft | Home selected. Load draft. Clear heroTitle. | Under landing change only footer.email to qa@example.org. If already equal use another valid value. Save, preview, then reload. | 200. Same value and type in all three responses. Unrelated fields unchanged. Public keeps previous value until publish. |

### Validation and concurrency

| ID | Priority | Request | Prerequisite | Steps | Expected |
|---|---|---|---|---|---|
| RULE-01 | P0 | PUT /content/pages/{id}/draft | Valid draft body | Omit If-Match. | 400 INVALID_IF_MATCH. Revision unchanged. |
| RULE-02 | P0 | PUT /content/pages/{id}/draft | Two clients loaded the same ETag | Save A, then save B using the old ETag. | First 200. Second 412 REVISION_CONFLICT. A is retained. |
| RULE-03 | P0 | PUT /content/pages/{id}/draft | Home, current ETag | Remove landing entirely while preserving seo, sections and schemaVersion. | 422 MISSING_LANDING. Home remains unchanged. |
| RULE-04 | P1 | PUT /content/pages/{id}/draft | Home, current ETag | Remove landing.hero or add an unknown hero property. | 422 VALIDATION_ERROR. Check error.details. |
| RULE-05 | P1 | PUT /content/pages/{id}/draft | Home, fresh draft per test | Use ftp://example.org/photo.jpg for product image, then an invalid email in footer.email. | 422 each. Existing values preserved. |
| RULE-06 | P1 | PUT /content/pages/{id}/draft | Home | Set network.stats[0].value to a string, then telemetry.requestedParts[0].quantity to 0. | 422 each. Numeric types and minimum quantity enforced. |
| RULE-07 | P1 | PUT /content/pages/{id}/draft | Home | Set hero.benefits to an empty array. Separately choose an unsupported icon. | 422 for each. |
| RULE-08 | P1 | PUT /content/pages/{id}/draft | Scratch page | Duplicate a section ID, then separately set schemaVersion to 2. | 422 for both. |
| RULE-09 | P1 | PUT /content/pages/{id}/draft | Scratch page with generic hero | Use heading with 200 characters then 201, updating ETag after successful save. | 200 then 422. |
| RULE-10 | P1 | PUT /content/navigation/draft | Navigation editor | Save one valid link. Replace items with 101 entries. | 200 then 422. |
| RULE-11 | P1 | PUT /content/settings/draft | Manager | Set siteName to empty string. | 422 with siteName path. |
| RULE-12 | P1 | PUT /content/pages/{id}/draft | Local QA only | Send a single valid JSON object containing about 600 KiB of ASCII text, below the 1 MiB parser limit. | 413 PAYLOAD_TOO_LARGE from document size check. No saved change. |
| RULE-13 | P1 | POST /content/pages | Authenticated editor | Send an incomplete JSON object with application/json header. | 400 INVALID_REQUEST. No stack trace. |
| RULE-14 | P1 | GET /public/pages/home | Home published | Copy public ETag into If-None-Match without Cache-Control no-cache on request. | 304 and empty body. Repeat after publishing a new version with old ETag for 200. |
| RULE-15 | P1 | GET /public/pages/home | Home published | Compare a request with no keyword to one with ?q=brake. | Same document. No keyword search exists. Filter locally. |

### Permissions and review

| ID | Priority | Request | Prerequisite | Steps | Expected |
|---|---|---|---|---|---|
| ROLE-01 | P0 | GET /content/pages/{id}/preview | Viewer | Read private preview with own bearer token. | 200. Viewer has read access. |
| ROLE-02 | P0 | PUT /content/pages/{id}/draft | Viewer | Send a valid full draft with current ETag. | 403 FORBIDDEN. No revision change. |
| ROLE-03 | P0 | PUT /content/settings/draft | Editor | Attempt a settings save. | 403. Editor lacks settings.edit. |
| ROLE-04 | P0 | POST /content/pages/{id}/publish | Editor with approved draft | Publish with fresh key. | 403. Editor lacks publish permission. |
| ROLE-05 | P0 | POST /content/pages/{id}/approve | Super-admin saved and submitted this revision | Try approving as the same user. | 403 SELF_APPROVAL. Status remains in_review. |
| ROLE-06 | P1 | POST /content/pages/{id}/reject | Reviewer with in-review revision | Omit comment or provide whitespace. | 422. Review remains pending. |
| ROLE-07 | P1 | POST /content/pages/{id}/approve | Reviewer, draft never submitted | Use current revision. | 409 INVALID_STATE. |
| ROLE-08 | P1 | POST /content/pages/{id}/submit | Submitter, already in review | Submit same revision again. | 409 INVALID_STATE. |
| ROLE-09 | P1 | POST /content/pages/{id}/submit | Submitter, saved newer draft | Send previous revision. | 412 REVISION_CONFLICT. |
| ROLE-10 | P0 | POST /content/pages/{id}/publish | Manager with publish permission, no override permission | Request override with reason and fresh key. | 403 FORBIDDEN. No version created. |
| ROLE-11 | P0 | DELETE /auth/sessions/{sessionId} | Two independent QA accounts | Use the second test user's known session UUID from the first account. | 404. Second user's own session still works. |

### Publication integrity

| ID | Priority | Request | Prerequisite | Steps | Expected |
|---|---|---|---|---|---|
| PUB-01 | P0 | POST /content/pages/{id}/publish | Publisher, fresh unapproved revision | Publish normally with current revision and fresh key. | 409 INVALID_STATE. Public unchanged. |
| PUB-02 | P1 | POST /content/pages/{id}/publish | Super-admin | Send override true without reason. | 422 REASON_REQUIRED. |
| PUB-03 | P1 | POST /content/pages/{id}/publish | Valid approved revision | Omit Idempotency-Key. | 400 INVALID_IDEMPOTENCY_KEY. |
| PUB-04 | P0 | POST /content/pages/{id}/publish | Approved revision, frozen JSON and fixed test key | Send identical publication twice without changing body or key. | Two 200 responses with same UUID. Only one new history record and publication event. |
| PUB-05 | P1 | POST /content/pages/{id}/publish | After identical replay | Reuse same key with changed expectedRevision. | 409 IDEMPOTENCY_CONFLICT. No new version. |
| PUB-06 | P0 | POST /content/pages/{id}/unpublish | Published page | Send expectedVersionId null instead of current UUID, with fresh key. | 412. Public stays live. |
| PUB-07 | P1 | POST /content/pages/{id}/rollback | Publisher, older version A differs from approved draft B | Request rollback to A without restoring A to draft, no override. | 409 INVALID_STATE. Current live version unchanged. |
| PUB-08 | P1 | GET /content/pages/{id}/versions/{versionId} | Two pages with versions | Use another QA page's version UUID. | 404. No unrelated version returned. |
| PUB-09 | P1 | GET /public/pages/{slug} | Anonymous | Request unused slug qa-never-created and malformed slug Bad_Slug. | 404 then 422. |
| PUB-10 | P1 | GET /public/settings | Published settings | Restart local server and fetch again. | Same published version and data remain in PostgreSQL. |

### Integration and cleanup

| ID | Priority | Request | Prerequisite | Steps | Expected |
|---|---|---|---|---|---|
| END-01 | P1 | Read-only SQL | After saving, reviewing and publishing | Compare the SQL checks below with API responses. | Matching document, revision, published UUID and history. Successful actions recorded in audit. Publication event queued. |
| END-02 | P2 | Next.js editor | Requires future frontend integration | Load a draft in the same components at desktop and mobile widths. Edit hero and product text. | Layout preserved. Draft visible only to authorized editor. Mark Blocked until editor exists. |
| END-03 | P2 | Next.js public page | Requires future public data binding | Publish a marker, reload public site, verify correct section, then unpublish and check fallback. | Public site reflects published values after refetch and never shows private drafts. Blocked until integrated. |
| END-04 | P2 | Media upload | Requires future upload endpoint and storage adapter | Confirm upload, preview and public rendering when available. | Blocked in the default backend. Editing existing image URLs does not test upload. |
| END-05 | P0 | Cleanup | End of QA run | Restore original documents and publication state or retire disposable DB. Archive scratch page. Logout. Disable allowWrites and clear secrets. | No test changes left on a shared site. No unredacted credentials in evidence. |
