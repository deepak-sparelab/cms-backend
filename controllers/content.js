const { homeController, checkHome } = require('./home.ts');
const { z } = require('zod');
const { one, audit, enqueue } = require('../db');
const { parseContent, mediaIds, walk, lockMedia, references } = require('../models/content');
const { uuid, pagination, required, fail, digest, send, list } = require('../routes/http');

const slug = z.string().max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const pageFields = { slug, title: z.string().trim().min(1).max(200) };
const revision = z.number().int().positive().max(2147483647);
const comment = z.string().trim().min(1).max(2000);
const etag = (value) => '"draft-' + value + '"';
const stale = () => fail(412, 'REVISION_CONFLICT', 'The draft or published version has changed');
const unready = (message) => fail(409, 'INVALID_STATE', message);

function contentController({ pool, transaction, storage }) {
  async function page(db, req, lock = false) {
    const value = req.documentKind === 'page' ? uuid.parse(req.params.id) : req.documentKind;
    const predicate = req.documentKind === 'page' ? "id=$1 AND kind='page'" : 'kind=$1';
    return required(await one(db, 'SELECT * FROM pages WHERE archived_at IS NULL AND ' + predicate + (lock ? ' FOR UPDATE' : ''), [value]));
  }
  const draft = (db, id) => one(db, 'SELECT * FROM page_drafts WHERE page_id=$1', [id]);
  const review = (db, row) => one(db, 'SELECT * FROM reviews WHERE page_id=$1 AND draft_revision=$2', [row.id, row.draft_revision]);
  const draftResult = (row, entry, state) => ({
    id: row.id, revision: row.draft_revision, schemaVersion: entry.schema_version,
    content: entry.content, savedAt: entry.updated_at, review: state ?? null
  });
  const version = async (db, id, versionId) => required(await one(db,
    'SELECT * FROM page_versions WHERE page_id=$1 AND id=$2', [id, uuid.parse(versionId)]));

  return {
    ...homeController(pool),
    async list(req, res) {
      const { cursor, limit } = z.object(pagination).parse(req.query);
      const { rows } = await pool.query(
        "SELECT * FROM pages WHERE kind='page' AND archived_at IS NULL AND ($1::uuid IS NULL OR id>$1) ORDER BY id LIMIT $2",
        [cursor, limit + 1]);
      list(res, rows, limit);
    },
    async get(req, res) {
      send(res, await page(pool, req));
    },
    async create(req, res) {
      const data = z.strictObject(pageFields).parse(req.body);
      const row = await transaction(async db => {
        const created = await one(db, 'INSERT INTO pages(slug,title) VALUES ($1,$2) RETURNING *', [data.slug, data.title]);
        const content = parseContent('page', { schemaVersion: 1, seo: { title: data.title, description: '' }, sections: [] });
        await db.query('INSERT INTO page_drafts(page_id,content,schema_version,updated_by) VALUES ($1,$2,1,$3)', [created.id, content, req.user.id]);
        await audit(db, req, 'content.create', 'page', created.id);
        return created;
      });
      send(res, row, 201);
    },
    async edit(req, res) {
      const data = z.strictObject(pageFields).partial().parse(req.body);
      const row = await transaction(async db => {
        const current = await page(db, req, true);
        if (data.slug && data.slug !== current.slug && current.published_version_id) unready('Unpublish before changing the slug');
        const result = await one(db, 'UPDATE pages SET slug=coalesce($2,slug),title=coalesce($3,title),updated_at=now() WHERE id=$1 RETURNING *',
          [current.id, data.slug, data.title]);
        await audit(db, req, 'content.metadata', 'page', current.id);
        return result;
      });
      send(res, row);
    },
    async archive(req, res) {
      await transaction(async db => {
        const row = await page(db, req, true);
        if (row.published_version_id) unready('Unpublish before archiving');
        await db.query('UPDATE pages SET archived_at=now(),updated_at=now() WHERE id=$1', [row.id]);
        await audit(db, req, 'content.archive', 'page', row.id);
      });
      res.sendStatus(204);
    },
    async draft(req, res) {
      const result = await transaction(async db => {
        await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
        const row = await page(db, req);
        return draftResult(row, await draft(db, row.id), await review(db, row));
      });
      // Expose new landing defaults without changing stored drafts or revisions.
      if (result.content.landing) result.content = parseContent('page', result.content);
      if (req.path.endsWith('/preview')) {
        const previews = new Map(await Promise.all(mediaIds(result.content).map(async id => [id, await storage.preview(id + '/0.webp')])));
        result.content = walk(result.content, (key, id) => [key.replace(/Id$/, 'Url'), previews.get(id)]);
      }
      res.set({ ETag: etag(result.revision), 'Cache-Control': 'private, no-store' });
      send(res, result);
    },
    async save(req, res) {
      const match = /^"draft-([1-9]\d{0,9})"$/.exec(req.get('If-Match') ?? '');
      if (!match) fail(400, 'INVALID_IF_MATCH', 'Supply If-Match with the draft ETag');
      const content = parseContent(req.documentKind, req.body);
      const ids = mediaIds(content);
      const result = await transaction(async db => {
        const row = await page(db, req, true);
        if (row.draft_revision !== Number(match[1])) stale();
        checkHome(row.slug, content);
        await lockMedia(db, ids);
        const entry = await one(db, 'UPDATE page_drafts SET content=$2,schema_version=$3,updated_by=$4,updated_at=now() WHERE page_id=$1 RETURNING *',
          [row.id, content, content.schemaVersion, req.user.id]);
        const updated = await one(db, 'UPDATE pages SET draft_revision=draft_revision+1,updated_at=now() WHERE id=$1 RETURNING *', [row.id]);
        await references(db, ids, { draft: row.id });
        await audit(db, req, 'content.save', 'page', row.id, { revision: updated.draft_revision });
        return draftResult(updated, entry);
      });
      res.set({ ETag: etag(result.revision), 'Cache-Control': 'private, no-store' });
      send(res, result);
    },
    review(action) {
      return async (req, res) => {
        const body = z.strictObject({ expectedRevision: revision, comment: action === 'reject' ? comment : comment.optional() }).parse(req.body);
        const result = await transaction(async db => {
          const row = await page(db, req, true);
          if (row.draft_revision !== body.expectedRevision) stale();
          const current = await review(db, row);
          const entry = await draft(db, row.id);
          let status = 'in_review';
          if (action === 'submit') {
            if (current && current.status !== 'rejected') unready('This revision has already been submitted');
          } else {
            if (current?.status !== 'in_review') unready('This revision is not in review');
            if (action === 'approve' && entry.updated_by === req.user.id) {
              fail(403, 'SELF_APPROVAL', 'A different user must approve the revision');
            }
            status = action === 'approve' ? 'approved' : 'rejected';
          }
          const state = await one(db, `INSERT INTO reviews(page_id,draft_revision,status,reviewer_id,comment) VALUES ($1,$2,$3,$4,$5)
            ON CONFLICT(page_id,draft_revision) DO UPDATE SET status=excluded.status,reviewer_id=excluded.reviewer_id,
            comment=excluded.comment,updated_at=now() RETURNING *`,
          [row.id, row.draft_revision, status, action === 'submit' ? null : req.user.id, body.comment]);
          await audit(db, req, 'content.' + action, 'page', row.id, { revision: row.draft_revision });
          return state;
        });
        send(res, result);
      };
    },
    publication(action) {
      return async (req, res) => {
        const applying = action !== 'unpublish';
        const body = z.strictObject({
          expectedRevision: action === 'publish' ? revision : revision.optional(),
          expectedVersionId: action === 'publish' ? uuid.nullable().optional() : uuid.nullable(),
          versionId: action === 'rollback' ? uuid : z.never().optional(),
          reason: action === 'rollback' ? comment : comment.optional(),
          override: applying ? z.boolean().default(false) : z.never().optional()
        }).parse(req.body);
        const key = z.string().regex(/^[\x21-\x7e]{1,128}$/).safeParse(req.get('Idempotency-Key'));
        if (!key.success) fail(400, 'INVALID_IDEMPOTENCY_KEY', 'Supply a valid Idempotency-Key');
        if (body.override && !req.user.permissions.includes('content.override')) fail(403, 'FORBIDDEN', 'Override permission required');
        if (body.override && !body.reason) fail(422, 'REASON_REQUIRED', 'Override requires a reason');
        const result = await transaction(async db => {
          const row = await page(db, req, true);
          const operation = req.documentKind + ':' + action;
          const hash = digest(JSON.stringify([row.id, body]));
          await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [[req.user.id, operation, key.data].join(':')]);
          await db.query('DELETE FROM idempotency WHERE actor_id=$1 AND operation=$2 AND key=$3 AND expires_at<=now()', [req.user.id, operation, key.data]);
          const prior = await one(db, 'SELECT * FROM idempotency WHERE actor_id=$1 AND operation=$2 AND key=$3',
            [req.user.id, operation, key.data]);
          if (prior) {
            if (prior.request_hash !== hash) fail(409, 'IDEMPOTENCY_CONFLICT', 'Key was used for a different request');
            return prior.response;
          }
          if ((body.expectedRevision !== undefined && body.expectedRevision !== row.draft_revision) ||
              (body.expectedVersionId !== undefined && body.expectedVersionId !== row.published_version_id)) stale();
          let published = null;
          if (applying) {
            const entry = await draft(db, row.id);
            const source = action === 'rollback' ? await version(db, row.id, body.versionId) : null;
            const content = parseContent(row.kind, source?.content ?? entry.content);
            checkHome(row.slug, content);
            if (!body.override) {
              const approval = await review(db, row);
              if (approval?.status !== 'approved' || approval.reviewer_id === entry.updated_by) unready('Approval is required for the current revision');
              if (source && !(await one(db, 'SELECT $1::jsonb=$2::jsonb AS matches', [parseContent(row.kind, entry.content), content])).matches) {
                unready('Restore the historical JSON to the draft and obtain approval before rollback');
              }
            }
            const ids = mediaIds(content);
            await lockMedia(db, ids);
            if (ids.length) await storage.verify(ids);
            published = await one(db, `INSERT INTO page_versions(page_id,version_number,content,schema_version,created_by,source_version_id)
              SELECT $1,coalesce(max(version_number),0)+1,$2,$3,$4,$5 FROM page_versions WHERE page_id=$1 RETURNING *`,
            [row.id, content, content.schemaVersion, req.user.id, source?.id]);
            await references(db, ids, { version: published.id });
          }
          await db.query('UPDATE pages SET published_version_id=$2,updated_at=now() WHERE id=$1', [row.id, published?.id]);
          const response = { id: row.id, publishedVersionId: published?.id ?? null, version: published?.version_number ?? null };
          await audit(db, req, 'content.' + action, 'page', row.id, { ...response, override: body.override ?? false, reason: body.reason });
          await enqueue(db, 'publication.changed', { id: row.id, kind: row.kind, slug: row.slug, ...response });
          await db.query('INSERT INTO idempotency(actor_id,operation,key,request_hash,response) VALUES ($1,$2,$3,$4,$5)',
            [req.user.id, operation, key.data, hash, response]);
          return response;
        });
        send(res, result);
      };
    },
    async versions(req, res) {
      const row = await page(pool, req);
      const { cursor, limit } = z.object(pagination).parse(req.query);
      const boundary = cursor ? (await version(pool, row.id, cursor)).version_number : null;
      const { rows } = await pool.query(`SELECT id,version_number,schema_version,created_at,created_by,source_version_id
        FROM page_versions WHERE page_id=$1 AND ($2::int IS NULL OR version_number<$2) ORDER BY version_number DESC LIMIT $3`,
      [row.id, boundary, limit + 1]);
      list(res, rows, limit);
    },
    async version(req, res) {
      const row = await page(pool, req);
      send(res, await version(pool, row.id, req.params.versionId));
    },
    async public(req, res) {
      const kind = req.documentKind;
      const row = required(await one(pool, `SELECT p.slug,v.id,v.version_number,v.content,v.created_at FROM pages p JOIN page_versions v
        ON v.id=p.published_version_id WHERE p.archived_at IS NULL AND p.kind=$1 AND ($2::text IS NULL OR p.slug=$2)`,
      [kind, kind === 'page' ? slug.parse(req.params.slug) : null]));
      const content = walk(parseContent(kind, row.content), (key, id) => [key.replace(/Id$/, 'Url'), storage.publicUrl(id)]);
      res.set({ ETag: '"published-' + row.id + '"', 'Cache-Control': 'public, no-cache' });
      if (req.fresh) return res.sendStatus(304);
      res.json({ data: { slug: row.slug, version: row.version_number, ...content }, meta: { publishedAt: row.created_at } });
    }
  };
}
module.exports = { contentController };
