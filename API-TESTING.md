# SpareLab CMS API

Run `npm test` with Node 24. Tests create disposable databases and do not use your .env file.

For manual checks, use the endpoints below or import SpareLab.postman_collection.json if you have a local copy.
Use a local or staging database. Set baseUrl to the backend origin including /api/v1.
Supply email and password as private Postman environment values. Never export a populated environment.
The login and draft requests store temporary values in the active environment.

| Method | Path | Expected result |
| --- | --- | --- |
| GET | /health | 200, status ok |
| POST | /auth/login | 200, 15-minute Bearer accessToken and HttpOnly cookie |
| POST | /auth/refresh | 200, send the current cookie and replace both tokens |
| GET | /content/home | 200, home id |
| GET | /content/pages/:id/draft | 200, content, revision and ETag |
| PUT | /content/pages/:id/draft | 200, new revision and ETag |
| POST | /content/pages/:id/publish | 200, publishedVersionId and version |
| GET | /public/pages/home | 200, published landing and SEO, or 404 before first publication |
| POST | /auth/logout | 204, token revoked |

Use the Bearer token for content requests and logout. To edit a draft, change the heroTitle
environment value after loading the draft. Save sends the entire content object with If-Match
set to the quoted draft ETag. Verify the public page still shows the previous publication.
Publish sends the saved expectedRevision and makes that revision public immediately.
Repeated publication of unchanged content reuses the current version.

Check that an incorrect login and an expired or revoked token return 401. Stale saves and
publication attempts return 412. Malformed landing fields return 422. Only the designated
admin can access the draft. There are no review, invitation, or password recovery steps.
