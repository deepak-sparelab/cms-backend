# SpareLab CMS backend | Product requirements document

**Product version** 1.0.0 | **API** `/api/v1` | **Status** Implemented backend behavior

The SpareLab administrator needs to update the homepage without deploying the frontend for each content change. The backend keeps work in progress private, prevents one browser tab from silently overwriting another, and gives the public site a consistent snapshot after publication.

[Requirements](#product-requirements) | [Tech stack](#technology-stack) | [Routes](#request-flow-and-route-index) | [Authentication](#health-and-authentication) | [Publishing](#draft-and-publication-api) | [Acceptance criteria](#acceptance-criteria)

[Content schema](#content-contract) | [Database](#database-and-migrations) | [Errors](#error-handling) | [Setup](#local-installation) | [Testing](#deployment-and-testing) | [Client example](#staging-client) | [Field reference](#landing-field-reference)

## Product requirements

| ID | User need | Required backend behavior |
|---|---|---|
| FR-01 | The administrator needs exclusive editing access. | Authenticate the designated active account, create a one-hour session and allow immediate revocation on logout. |
| FR-02 | The administrator needs to resume a saved edit. | Resolve the homepage ID and return the complete private draft, timestamp, revision and ETag. |
| FR-03 | The administrator needs to save safely across tabs. | Validate the full document, reject stale writes and keep the current publication visible. |
| FR-04 | The administrator needs control over when changes go live. | Publish only the requested current revision. Reuse the live version when its content is identical. |
| FR-05 | Visitors need a stable homepage. | Serve published landing content and SEO anonymously. Return 404 before first publication so the frontend can display bundled content. |
| FR-06 | Operators need to check the running process. | Expose CPU and uptime independently of login and database connectivity. |

### Scope and ownership

- **Backend** owns authentication, authorization, validation, revision checks, persistence, audit events and the public snapshot. The only editable resource exposed by this API is the homepage.
- **Next.js frontend** owns the login page, dashboard and editing workflow. See the [frontend PRD](../FRONTEND-PRD.md) for the UI requirements.
- **Public frontend** renders the snapshot and handles the initial fallback. Navigation, products and categories are nested fields in one document. There are no separate catalogue endpoints.
- **Outside scope** are registration, password recovery, invitations, approval queues, uploads, public draft previews, version browsing, rollback and unpublishing.

### Example release

| Administrator action | Draft revision | Public version | Visitor sees |
|---|---|---|---|
| Initialize a new installation | 1 | None | Bundled homepage |
| Publish revision 1 | 1 | 1 | Initial CMS homepage |
| Save a new hero title | 2 | 1 | Original title |
| Another tab tries to publish revision 1 | 2 | 1 | Original title. The editor receives 412. |
| Publish revision 2 | 2 | 2 | New title on the next fetch |
| Save identical content and publish again | 3 | 2 | Same title and publication timestamp |

## Technology stack

Versions come from [package.json](../package.json). The runtime entry point is [index.js](../index.js).

| Layer | Technology | Role in the current implementation |
|---|---|---|
| Runtime | Node.js 24, npm, CommonJS | Runs JavaScript and loads the TypeScript source files directly. |
| HTTP | Express 5.3.0 | Mounts three API routers and the health handler. |
| Storage | PostgreSQL, pg 8.23.1 | Parameterized SQL, pooled connections, JSONB documents, transactions and row locks. |
| Validation | Zod 4.6.7 | Checks startup settings, credentials, UUIDs, publishing requests and nested content. |
| Identity | argon2 0.45.3, jose 6.3.1 | Verifies passwords and signs and verifies HS256 access tokens backed by database sessions. |
| HTTP controls | cors 2.8.6, express-rate-limit 8.7.6 | Configures the frontend origin and throttles failed logins. |
| Logging | Pino 10.4.0, pino-http 11.0.0 | Attaches request IDs and records server failures. Business audit events persist in PostgreSQL. |
| Verification | TypeScript ^5.9.3, node:test, PGlite ^0.6.3 | Strict checks start from the landing model and health handler. Tests use disposable databases. |

**Infrastructure boundary.** The mounted workflow requires PostgreSQL. Redis, S3, Sharp and Nodemailer packages are present in the manifest, but the active routes do not use those services. Multer appears in error handling. No upload route is mounted. Authentication uses Bearer tokens through jose.

## Request flow and route index

Use /api/v1 as the base path for every row below. Send JSON bodies with Content-Type: application/json. Protected requests require Authorization: Bearer `<accessToken>`.

### Route ownership and effects

Express exposes eight API operations. The login page and dashboard belong to the separate Next.js application.

| Requirement | Method and full path | Handler | Success and storage effect | Key failure cases |
|---|---|---|---|---|
| FR-06 | `GET /api/v1/health` | [health](../controllers/health.ts) | 200 CPU and uptime, no database query | CPU sampling failure returns 200 with unavailable status |
| FR-01 | `POST /api/v1/auth/login` | [auth.login](../controllers/auth.js) | 200 token, inserts session and audit event | 401 credentials, 422 input, 429 throttled |
| FR-01 | `POST /api/v1/auth/logout` | auth.logout | 204 revokes current session | 401 invalid session |
| FR-02 | `GET /api/v1/content/home` | [content.home](../controllers/content.js) | 200 reads active homepage UUID | 404 missing homepage |
| FR-02 | `GET /api/v1/content/pages/:id/draft` | content.draft | 200 reads pages and page_drafts | 422 invalid UUID, 404 missing draft |
| FR-03 | `PUT /api/v1/content/pages/:id/draft` | content.save | 200 replaces draft, advances revision and records audit event | 400 invalid tag, 412 stale tag, 413 size, 422 schema |
| FR-04 | `POST /api/v1/content/pages/:id/publish` | content.publish | 200 reuses snapshot or creates version, updates pointer and audits | 412 stale revision, 422 invalid body |
| FR-05 | `GET /api/v1/public/pages/home` | content.public | 200 reads published version, 304 on matching cache validator | 404 no publication |

**Access rules.** Health, login and the public homepage accept anonymous requests. Logout and all four content operations require a valid administrator session. Authentication runs before the content handler, so a missing or invalid token returns 401 before any page lookup. See [shared errors](#error-handling) for parser and dependency failures.

**Router definitions** are in [AuthRoutes](../routes/AuthRoutes.js), [ContentRoutes](../routes/ContentRoutes.js) and [PublicRoutes](../routes/PublicRoutes.js). Health is registered directly in the entry point.

### Application entry point

index.js exports createApp(services) for injected services and start(services) for the listener. The executable path builds the PostgreSQL pool, transaction helper and signing configuration. Run the source entry point with Node 24.

Pino assigns a UUID to each request. Automatic request logging is disabled. CORS permits credentials for the configured origin and exposes ETag. Express parses JSON up to 1 MiB. Auth and content responses use Cache-Control: no-store.

### Where to change behavior

routes/AuthRoutes.js applies login throttling. ContentRoutes.js attaches authentication to each private operation. PublicRoutes.js exposes the published homepage. routes/http.js defines common response and error handling.
controllers/auth.js and content.js coordinate queries through db/index.js. models/content.js validates the page envelope. models/landing.ts derives the landing contract from db/landing.json.

## Health and authentication

### GET   /health?name=Editor

The optional name must be a single string of at most 80 characters. The handler trims it and uses Guest for empty or invalid input. This uncached response has no data wrapper.
```
{"message":"Hello, Editor!","status":"ok",
 "cpu":{"usagePercent":17.2,"status":"normal"},
 "uptimeSeconds":{"process":42,"system":8720}}
```

Concurrent calls share a roughly 250 ms system CPU sample. At 90% or above the CPU status is high. An invalid sample gives null and unavailable. The route does not query PostgreSQL. Test login and draft retrieval separately for database readiness.

### POST   /auth/login

```
{"email":"editor@example.com","password":"<private password>"}
```

Only these two fields are accepted. Email is trimmed, lowercased and validated up to 254 characters. Login accepts 1-256 password characters. Bootstrap requires at least 12. The controller verifies the designated active user's Argon2 hash.
```
{"data":{"accessToken":"<JWT>","tokenType":"Bearer","expiresIn":3600}}
```

The limiter counts up to 15 failed attempts per client IP in 15 minutes. Successful requests are skipped. The mounted limiter uses process-local state.

### Session checks

Login inserts a one-hour session and an auth.login audit event in one transaction. The HS256 JWT uses issuer sparelab-cms and audience sparelab-admin. It carries iat, exp, sub (user UUID) and sid (session UUID).

Each protected call verifies the token and checks the designated active user, session ownership, expiration and revocation in PostgreSQL. A valid signature alone cannot authorize the request.

### POST   /auth/logout

Send the Bearer header with no body. The server sets revoked_at for this session and returns 204. Clear the local token. Reusing it returns 401. Sign in again after expiry. There is no refresh endpoint.

## Draft and publication API

### 1   Resolve the homepage and fetch its draft

```
GET /content/home                    -> {"data":{"id":"<page UUID>"}}
GET /content/pages/:id/draft         -> ETag: "draft-7"
{"data":{"id":"<page UUID>","revision":7,"content":{...},
         "savedAt":"2026-12-15T08:00:00.000Z"}}
```

Replace :id with the returned UUID. Only an unarchived page of kind page and slug home qualifies. Keep the quoted ETag alongside data.content. Ellipses indicate omitted fields.

### 2   PUT   /content/pages/:id/draft

```
If-Match: "draft-7"
Content-Type: application/json
```

Send the full edited data.content directly as the body. Exclude the data wrapper, revision, id and savedAt. The response uses the same shape as the draft read with revision 8, a new savedAt and ETag "draft-8". Even an identical save increments revision.

If-Match requires one quoted draft tag with a positive integer and no leading zeros. Missing or malformed tags produce 400. An outdated revision produces 412. The live site remains unchanged after a save.

### 3   POST   /content/pages/:id/publish

```
{"expectedRevision":8}
{"data":{"id":"<page UUID>","publishedVersionId":"<version UUID>",
         "version":3}}
```

Send only the saved positive integer revision. A stale revision gives 412. Publishing compares the validated document to the current live JSONB snapshot. Identical content returns the existing version. A change creates the next version without advancing draft revision.

### 4   GET   /public/pages/home

```
{"data":{"slug":"home","version":3,"landing":{...},"seo":{...}},
 "meta":{"publishedAt":"2026-12-15T08:05:00.000Z"}}
```

The public ETag is "published-`<version UUID>`". Cache-Control: public, no-cache permits storage with revalidation. A matching If-None-Match can yield 304. Draft metadata and generic sections are excluded.

## Acceptance criteria

Use the following scenarios for release verification. These checks describe expected outcomes. The automated suites cover a subset of the scenarios.

| ID | Scenario | Pass condition |
|---|---|---|
| FR-01 | Sign in, read the draft, sign out and retry the same token. | The first read succeeds, logout returns 204 and the next read returns 401. |
| FR-02 | Save, close the editor, sign in again and reopen the homepage. | The saved content, revision and corresponding ETag are returned. |
| FR-03 | Two tabs read the same ETag. Tab A saves first. Tab B saves with its original tag. | Tab B receives 412. A fresh read shows tab A's content. The public version is unchanged. |
| FR-03 | Submit a duplicate layout section or an unsafe image link with a current ETag. | The server returns 422 with a field path. The draft revision stays fixed. |
| FR-04 | Attempt to publish an old revision, then the current revision twice. | The old request returns 412. The two valid calls return the same publishedVersionId and version. |
| FR-05 | Fetch anonymously before first publication, after publication and after a private edit. | The first call returns 404. Later calls return only the published landing and SEO with version metadata. The private edit remains invisible. |
| FR-06 | Call health without credentials and compare it with an authenticated draft read. | Health exposes process and system uptime. Only the draft read verifies the database-backed editor workflow. |

See [endpoint tests](../endpoints.test.cjs) for authorization, publishing and migration behavior and [landing tests](../landing.test.cjs) for schema, compatibility and health checks.

## Content contract

The serialized page must fit within 512 KiB. Objects reject unknown keys. For a complete starter document, run this from the project root with Node 24.

```sh
node -e "console.log(JSON.stringify(require('./models/landing.ts').initialHome(), null, 2))"
```

| Root key | Required value |
|---|---|
| `schemaVersion` | Integer literal 1 |
| `seo` | Plain strings `title` (200 characters maximum) and `description` (500 maximum) |
| `landing` | Full landing object for saves. Older drafts missing it receive defaults on read. |
| `sections` | Zero to 100 generic sections. Keep this array even when empty. |

### Generic sections

Each entry has a unique `id` of 1-80 ASCII letters, digits, underscores or hyphens, a boolean `visible`, a `type` and a `content` object. Optional `style` accepts alignment (left, center, right) and theme (light, dark, brand). Optional `animation` requires boolean `enabled` and type none, fade-in or slide-up.

| Type | Content fields |
|---|---|
| hero | Nonempty heading, optional description, imageId and button |
| features, services | Heading and up to 50 items with title, description and optional imageId and link |
| testimonials | Heading and up to 50 items with name, quote and optional imageId |
| contact | Heading, optional description and up to 30 links |
| footer | Up to 50 links and optional heading, description and imageId |

Headings, names and titles allow 200 characters. Quotes and descriptions allow 4,000. Image IDs are UUIDs. Buttons and links use a label of 1-100 characters and a URL up to 2,048 characters. Generic URLs allow single-slash local paths, HTTP, HTTPS, mailto and tel. Preserve these fields when editing an existing draft.

### Landing page rules

- Change `landing.layout.sections` to reorder visible components. Use at least one unique entry, with no repeats. Omitting a name hides its component while retaining the underlying data. The field reference below lists the accepted names.
- A missing layout or layout link receives its default. Category item href defaults to `#featured`. Review links to hidden components. Product cards should update both `image` and `webpImage`. Vehicle models and animations belong to the frontend.
- Other arrays contain 1-100 items. Their first default item defines the shape. Values for `id` and `icon` must come from the corresponding default array. `fitmentDetails` is optional.
- Plain text excludes angle brackets and NUL. Landing text allows 4,000 characters. Email fields use email validation. Numbers are integers up to 1,000,000,000 with minimum 0, or 1 for quantity.
- Landing href fields allow anchors, single-slash local paths, HTTPS, mailto and tel. Images accept local paths or HTTPS. Avoid whitespace, backslashes, embedded credentials and protocol-relative URLs.
- Edit top-level `seo` for public metadata. Initial values come from `landing.site.metadata`. The server does not synchronize later edits between the two objects.

## Database and migrations

| Relation | Responsibility |
|---|---|
| cms_migrations | Records completed schema migrations. Version 2 selects a single owner. |
| users, cms_admin | Stores user identity and password hash. A singleton row selects the authorized user. |
| sessions | Binds a session to its user. Login explicitly sets one hour. Authentication checks expiry and revocation. |
| pages | Holds slug, kind, archive time, draft revision and published version pointer. A composite foreign key keeps the version on the same page. |
| page_drafts | One mutable JSONB document per page with schema version, editor and timestamp. |
| page_versions | Snapshots with creator, timestamp and a unique per-page version number. |
| audit_events | Captures actor, request UUID, resource, action, metadata and creation time. |

The schema also defines media tables, outbox and idempotency storage. No mounted route provides media management or generic idempotency keys.

**Concurrent writes.** Save and publish lock the page row with `FOR UPDATE` before comparing the supplied revision. Save updates the draft, increments the revision and records `content.save`. A changed publication inserts the next snapshot, moves the pointer and records `content.publish`. An unchanged publication skips these writes. Transactions roll back on failure. The pool discards a client if rollback fails.

**Upgrade procedure.** Back up the database and verify restoration in staging. Run `node db/migrate.js` with the target database configured. A transaction-scoped advisory lock serializes migrations. Version 2 already recorded means no further changes. Fresh databases load [schema.sql](../db/schema.sql) and seed an unpublished home draft.

For version 1, a sole eligible active protected super-admin with a password hash is selected automatically when no email is supplied. With several candidates, set `BOOTSTRAP_ADMIN_EMAIL` to the intended eligible account. If none qualify, supply a new email and bootstrap password. Existing credentials are preserved. Legacy sessions are revoked. Historical roles and reviews remain outside runtime authorization. Verify both the existing draft and public version after migration. Re-running version 2 cannot reset a password.

## Error handling

The shared error handler returns a request identifier. Validation details are optional. A typical response looks like this.

```json
{"error":{"code":"VALIDATION_ERROR","message":"Invalid request","details":[{"path":"seo.title","message":"Invalid input"}]},"requestId":"<UUID>"}
```

| HTTP | Code or condition | Client action |
|---|---|---|
| 400 | INVALID_REQUEST, INVALID_IF_MATCH | Check JSON and preserve the exact quoted ETag. |
| 401 | INVALID_AUTHENTICATION | Check credentials or sign in again. |
| 404 | NOT_FOUND | Verify route and home UUID. Before first publication use bundled content. |
| 409 | CONFLICT | Inspect the duplicate database resource. |
| 412 | REVISION_CONFLICT | Keep a local copy, fetch the latest draft, merge edits, save with its ETag and publish only the new revision. |
| 413 | PAYLOAD_TOO_LARGE | Check both parser and content limits. |
| 415 | UNSUPPORTED_MEDIA | Check the request format and encoding. |
| 422 | VALIDATION_ERROR, MISSING_LANDING | Inspect field paths, UUID syntax, text encoding and required keys. |
| 429 | Login limit | Wait for the window to reset. The limiter may return plain text. |
| 500 | INTERNAL_ERROR | Use the request ID and server logs to investigate. |
| 503 | DEPENDENCY_UNAVAILABLE | Check PostgreSQL connectivity, locks and capacity. Re-read state before retrying a write. |

## Local installation

Use Node.js 24, npm and a reachable PostgreSQL database. Choose an empty development database and a role that can create the schema. Run commands from the repository root.

### 1   Install locked dependencies

```
node --version
npm ci
# Only when .env does not already exist
cp .env.example .env
```

### 2   Configure the local environment

Use these variable names in .env. Replace placeholders privately. Keep credentials out of source control, shared collections and screenshots.
```
DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/sparelab
SITE_ORIGIN=http://localhost:3000
PORT=4000
JWT_SECRET=<random secret of at least 32 characters>
BOOTSTRAP_ADMIN_EMAIL=editor@example.com
BOOTSTRAP_ADMIN_PASSWORD=<private password of 12 to 256 characters>
```

The server validates both URLs and the signing secret on startup. SITE_ORIGIN supplies the permitted browser origin. PORT defaults to 3000. Using 4000 leaves 3000 available for Next.js.

### 3   Initialize the homepage

```
node db/migrate.js
```

The migration loads .env when present. After success, remove both bootstrap variables. The existing administrator remains in PostgreSQL. See [Database and migrations](#database-and-migrations) before upgrading an older database.

### 4   Start and verify

```
node --env-file=.env index.js
curl -i http://localhost:4000/api/v1/health
```

Use the [Postman collection](../SpareLab.postman_collection.json) to sign in and fetch the draft. A fresh database has a private draft at revision 1. The public URL returns 404 until the first publication.

## Deployment and testing

1. Provision PostgreSQL and set the server variables from local installation in the deployment environment. Use a stable private signing secret across instances. A change invalidates existing tokens. Set `SITE_ORIGIN` to the deployed frontend origin.
2. Install with `npm ci`. On Render use `node db/migrate.js && node index.js` with environment variables injected. `RENDER=true` enables trust for one proxy hop. `NODE_ENV=production` sets the production configuration flag. Remove bootstrap credentials after initialization.
3. Serve the Next.js dashboard and the API over HTTPS. For local integration run `npm run dev` in the separate sparelab-landing-page project. Set `NEXT_PUBLIC_CMS_URL` to the HTTPS backend origin before building Next.js for production. Without that build-time value the production frontend uses bundled content.
4. Verify health, login and draft retrieval. In staging, save a distinctive title and confirm the public response stays unchanged. Publish, refresh the site and compare the version and title. Republish unchanged content and check that the version stays fixed. Log out and verify that the old token returns 401.
5. To restore earlier content, use a trusted copy of the full earlier document, review it against the latest draft, save with the current ETag and publish. The public response omits fields required for a full save.

The PostgreSQL pool uses a 3-second connection timeout and a 20-second statement timeout. For persistent 503 responses inspect database availability and query duration. If browser requests fail but direct HTTP works, check the frontend build URL, origin and exposed ETag.

| Command | Coverage |
|---|---|
| `npm run typecheck` | TypeScript checks without emitting files |
| `npm run test:api` | Endpoint and migration tests with the spec reporter |
| `npm test` | Type checking followed by landing and endpoint tests using disposable databases |

For manual verification see [API testing](../API-TESTING.md) and the [Postman collection](../SpareLab.postman_collection.json). Set `baseUrl` including `/api/v1`. Store credentials in private environment values. The collection writes temporary tokens and draft values into the active environment. Do not export populated environments.

## Staging client

Save this example as `edit.mjs` outside the repository and run it with Node 24. Supply `CMS_EMAIL` and `CMS_PASSWORD` privately in the process environment. Set `CMS_URL` to the backend origin if needed. This **changes the private draft**. Set `PUBLISH=yes` only when you intend to publish the entire saved document. On a conflict, inspect the latest draft before reapplying your change.

```js
const base = (process.env.CMS_URL || 'http://localhost:4000') + '/api/v1';
let token;
async function call(path, method = 'GET', body, headers = {}) {
  const r = await fetch(base + path, {
    method,
    headers: {
      ...(token && { Authorization: 'Bearer ' + token }),
      ...(body && { 'Content-Type': 'application/json' }),
      ...headers
    },
    body: JSON.stringify(body)
  });
  if (r.status === 204) return;
  if (!r.ok) throw new Error(r.status + ' ' + await r.text());
  return { data: (await r.json()).data, tag: r.headers.get('etag') };
}
token = (await call('/auth/login', 'POST', {
  email: process.env.CMS_EMAIL, password: process.env.CMS_PASSWORD
})).data.accessToken;
try {
  const { data: { id } } = await call('/content/home');
  const path = '/content/pages/' + id;
  const { data, tag } = await call(path + '/draft');
  data.content.landing.hero.title = 'Find the right part';
  const saved = await call(path + '/draft', 'PUT', data.content, { 'If-Match': tag });
  console.log('Saved revision', saved.data.revision);
  if (process.env.PUBLISH === 'yes') {
    const live = await call(path + '/publish', 'POST', {
      expectedRevision: saved.data.revision
    });
    console.log('Published version', live.data.version);
  }
} finally {
  await call('/auth/logout', 'POST');
}
```

## Landing field reference

Paths are relative to `landing`. Brackets mark an array item. The [default document](../db/landing.json) supplies examples and [landing validator](../models/landing.ts) defines constraints.


### categories

| Field | Type or allowed values |
|---|---|
| `categories.categories[].title` | text |
| `categories.categories[].count` | text |
| `categories.categories[].icon` | Cog, Disc3, SlidersHorizontal, CircleDot, Droplets, BatteryCharging, Funnel, Lightbulb, Car, Armchair |
| `categories.categories[].href` | link |
| `categories.eyebrow` | text |
| `categories.title` | text |
| `categories.description` | text |

### footer

| Field | Type or allowed values |
|---|---|
| `footer.vendorLabel` | text |
| `footer.vendorTitle` | text |
| `footer.vendorHighlight` | text |
| `footer.contactPrompt` | text |
| `footer.brandBadge` | text |
| `footer.signoff` | text |
| `footer.emailHref` | link |
| `footer.email` | email |
| `footer.registrationHref` | link |
| `footer.onboardingTitle` | text |
| `footer.vendorIntro` | text |
| `footer.brandDescription` | text |
| `footer.copyright` | text |
| `footer.benefits[]` | text |
| `footer.onboarding[].title` | text |
| `footer.onboarding[].description` | text |
| `footer.columns[].title` | text |
| `footer.columns[].links[].href` | link |
| `footer.columns[].links[].label` | text |
| `footer.legalLinks[].href` | link |
| `footer.legalLinks[].label` | text |
| `footer.verified` | text |
| `footer.secure` | text |
| `footer.quality` | text |

### hero

| Field | Type or allowed values |
|---|---|
| `hero.eyebrow` | text |
| `hero.certification` | text |
| `hero.title` | text |
| `hero.highlight` | text |
| `hero.description` | text |
| `hero.servicesLabel` | text |
| `hero.garageLabel` | text |
| `hero.benefits[].icon` | ShieldCheck, Zap, CheckCircle2 |
| `hero.benefits[].title` | text |
| `hero.benefits[].detail` | text |

### navigation

| Field | Type or allowed values |
|---|---|
| `navigation.links[].href` | link |
| `navigation.links[].label` | text |
| `navigation.label` | text |
| `navigation.closeMenu` | text |
| `navigation.openMenu` | text |
| `navigation.signIn` | text |
| `navigation.getStarted` | text |

### network

| Field | Type or allowed values |
|---|---|
| `network.stats[].value` | integer |
| `network.stats[].suffix` | text |
| `network.stats[].title` | text |
| `network.stats[].description` | text |
| `network.brands[].name` | text |
| `network.brands[].icon` | siSuzuki, siTata, siMahindra, siToyota, siHyundai, siVolkswagen, siHonda, siKia, siSkoda, siRenault, siMg, siBmw |
| `network.statsLabel` | text |
| `network.brandsLabel` | text |
| `network.brandListLabel` | text |
| `network.brandHeadline` | text |
| `network.fitment` | text |

### oe-promise

| Field | Type or allowed values |
|---|---|
| `oe-promise.eyebrow` | text |
| `oe-promise.title` | text |
| `oe-promise.titleSuffix` | text |
| `oe-promise.subtitle` | text |
| `oe-promise.description` | text |
| `oe-promise.emphasis` | text |
| `oe-promise.descriptionSuffix` | text |
| `oe-promise.points[]` | text |

### products

| Field | Type or allowed values |
|---|---|
| `products.products[].title` | text |
| `products.products[].partName` | text |
| `products.products[].price` | text |
| `products.products[].part` | text |
| `products.products[].type` | text |
| `products.products[].brand` | text |
| `products.products[].warranty` | text |
| `products.products[].cheaperName` | text |
| `products.products[].cheaperPrice` | text |
| `products.products[].savings` | text |
| `products.products[].image` | image URL |
| `products.products[].webpImage` | image URL |
| `products.products[].compatibleVehicles` | text |
| `products.products[].fitmentDetails` | text |
| `products.eyebrow` | text |
| `products.title` | text |
| `products.highlight` | text |
| `products.description` | text |
| `products.catalogLabel` | text |
| `products.stockLabel` | text |
| `products.partNumberLabel` | text |
| `products.fitLabel` | text |
| `products.leadTimeLabel` | text |
| `products.leadTime` | text |
| `products.quantityLabel` | text |
| `products.addedLabel` | text |
| `products.removeLabel` | text |
| `products.addLabel` | text |
| `products.previousLabel` | text |
| `products.nextLabel` | text |
| `products.slidesLabel` | text |
| `products.eachLabel` | text |
| `products.savingsLabel` | text |
| `products.decreaseQuantity` | text |
| `products.increaseQuantity` | text |
| `products.quantityOutput` | text |
| `products.slideLabel` | text |

### search

| Field | Type or allowed values |
|---|---|
| `search.searchTabs[].id` | part, vin, vehicle |
| `search.searchTabs[].label` | text |
| `search.searchTabs[].placeholder` | text |
| `search.quickFilters[]` | text |
| `search.emptyMessage` | text |
| `search.submitLabel` | text |
| `search.filtersLabel` | text |
| `search.requestLabel` | text |
| `search.tabListLabel` | text |
| `search.inputLabel` | text |
| `search.clearLabel` | text |
| `search.resultsMessage` | text |

### site

| Field | Type or allowed values |
|---|---|
| `site.metadata.title` | text |
| `site.metadata.description` | text |
| `site.telemetryHeading.eyebrow` | text |
| `site.telemetryHeading.title` | text |
| `site.telemetryHeading.description` | text |
| `site.pageLoading` | text |
| `site.vehicleLoading` | text |
| `site.telemetryLoading` | text |
| `site.homeLabel` | text |
| `site.brandName` | text |
| `site.brandSuffix` | text |
| `site.tagline` | text |
| `site.vehicleUnavailable` | text |
| `site.backToTop` | text |
| `site.scrollProgress` | text |
| `site.themeLabels.light` | text |
| `site.themeLabels.dark` | text |
| `site.themeDrive.light.title` | text |
| `site.themeDrive.light.subtitle` | text |
| `site.themeDrive.dark.title` | text |
| `site.themeDrive.dark.subtitle` | text |
| `site.themeDrive.brand` | text |

### telemetry

| Field | Type or allowed values |
|---|---|
| `telemetry.requestedParts[].partName` | text |
| `telemetry.requestedParts[].quantity` | integer |
| `telemetry.requestedParts[].unit` | text |
| `telemetry.enquiryStages.enquiry.title` | text |
| `telemetry.enquiryStages.enquiry.description` | text |
| `telemetry.enquiryStages.quotation.title` | text |
| `telemetry.enquiryStages.quotation.description` | text |
| `telemetry.enquiryStages.purchase.title` | text |
| `telemetry.enquiryStages.purchase.description` | text |
| `telemetry.enquiryStages.delivered.title` | text |
| `telemetry.enquiryStages.delivered.description` | text |
| `telemetry.enquiryNumber` | text |
| `telemetry.vendorDescription` | text |
| `telemetry.encryptionLabel` | text |
| `telemetry.unitLabel` | text |
| `telemetry.createdTitle` | text |
| `telemetry.quoteSummary` | text |
| `telemetry.taxLabel` | text |
| `telemetry.acceptedLabel` | text |
| `telemetry.trackingTitle` | text |
| `telemetry.certificateDescription` | text |
| `telemetry.certificateLink` | text |
| `telemetry.assuranceLabel` | text |
| `telemetry.vendorInitials` | text |
| `telemetry.vendorName` | text |
| `telemetry.cartTitle` | text |
| `telemetry.partLabel` | text |
| `telemetry.quantityLabel` | text |
| `telemetry.price` | text |
| `telemetry.certificateTitle` | text |
| `telemetry.doneLabel` | text |
| `telemetry.createdMessage` | text |
| `telemetry.quotedParts` | text |
| `telemetry.quoteLabel` | text |
| `telemetry.totalLabel` | text |
| `telemetry.acceptLabel` | text |
| `telemetry.readyLabel` | text |
| `telemetry.receivedLabel` | text |
| `telemetry.awaitingLabel` | text |
| `telemetry.completeLabel` | text |
| `telemetry.progressLabel` | text |
| `telemetry.upcomingLabel` | text |
| `telemetry.itemsLabel` | text |
| `telemetry.typingLabel` | text |
| `telemetry.sendLabel` | text |
| `telemetry.stepsLabel` | text |
| `telemetry.closeLabel` | text |
| `telemetry.typingPlaceholder` | text |
| `telemetry.enquiryLabel` | text |
| `telemetry.certificateBanner` | text |
| `telemetry.certificateReference` | text |
| `telemetry.certificateChecks[]` | text |

### trust

| Field | Type or allowed values |
|---|---|
| `trust.trustCards[].icon` | ShieldCheck, BriefcaseBusiness, CloudCheck |
| `trust.trustCards[].tag` | text |
| `trust.trustCards[].title` | text |
| `trust.trustCards[].text` | text |
| `trust.trustCards[].assurance` | text |
| `trust.eyebrow` | text |
| `trust.description` | text |
| `trust.title` | text |
| `trust.highlight` | text |
| `trust.bannerTitle` | text |
| `trust.bannerDescription` | text |
| `trust.linkLabel` | text |

### vehicle-categories

| Field | Type or allowed values |
|---|---|
| `vehicle-categories.categories[].id` | parts, garages, tyres, accessories, wash, insurance, towing |
| `vehicle-categories.categories[].label` | text |
| `vehicle-categories.categories[].icon` | Wrench, Warehouse, CircleDot, CarFront, Bubbles, ShieldCheck, Truck |
| `vehicle-categories.categories[].title` | text |
| `vehicle-categories.categories[].highlight` | text |
| `vehicle-categories.categories[].description` | text |
| `vehicle-categories.categories[].searchPlaceholder` | text |
| `vehicle-categories.categories[].primaryLabel` | text |
| `vehicle-categories.categories[].primaryHref` | link |

### workflow

| Field | Type or allowed values |
|---|---|
| `workflow.workflow[].number` | text |
| `workflow.workflow[].title` | text |
| `workflow.workflow[].description` | text |
| `workflow.workflow[].note` | text |
| `workflow.workflow[].icon` | Search, Zap, ClipboardCheck, LockKeyhole, Activity, Truck |
| `workflow.testimonials[].quote` | text |
| `workflow.testimonials[].name` | text |
| `workflow.testimonials[].role` | text |
| `workflow.testimonials[].initials` | text |
| `workflow.eyebrow` | text |
| `workflow.title` | text |
| `workflow.highlight` | text |
| `workflow.description` | text |
| `workflow.reviewsEyebrow` | text |
| `workflow.reviewsTitle` | text |
| `workflow.ratingLabel` | text |

### layout

| Field | Type or allowed values |
|---|---|
| `layout.sections[]` | navigation, hero, network, trust, search, products, oe-promise, workflow, telemetry, categories, footer, backToTop |
| `layout.signInHref` | link |
| `layout.getStartedHref` | link |
| `layout.servicesHref` | link |
| `layout.garageHref` | link |
| `layout.catalogHref` | link |
| `layout.searchHref` | link |
| `layout.trustHref` | link |
| `layout.homeHref` | link |
