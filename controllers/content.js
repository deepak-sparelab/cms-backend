const { z } = require('zod');
const { one, audit } = require('../db');
const { parseContent } = require('../models/content');
const { initialHome } = require('../models/landing.ts');
const { fail, required, send, uuid } = require('../routes/http');

const home = "p.slug='home' AND p.kind='page' AND p.archived_at IS NULL";
const stale = () => fail(412, 'REVISION_CONFLICT', 'This draft changed in another tab. Reload before continuing.');
const tag = revision => '"draft-' + revision + '"';

function draftContent(content) {
  // Older installations may have a home page without the landing fields.
  return parseContent('page', { ...content, landing: content.landing ?? initialHome().landing });
}

function contentController({ pool, transaction }) {
  async function lockDraft(db, id, revision) {
    const row = required(await one(db, `SELECT p.draft_revision, d.content
      FROM pages p JOIN page_drafts d ON d.page_id=p.id WHERE p.id=$1 AND ${home} FOR UPDATE OF p`, [id]));
    if (row.draft_revision !== revision) stale();
    return row;
  }

  return {
    async home(req, res) {
      send(res, required(await one(pool, `SELECT id FROM pages p WHERE ${home}`)));
    },
    async draft(req, res) {
      const id = uuid.parse(req.params.id);
      const row = required(await one(pool, `SELECT p.draft_revision, d.content, d.updated_at
        FROM pages p JOIN page_drafts d ON d.page_id=p.id WHERE p.id=$1 AND ${home}`, [id]));
      res.set('ETag', tag(row.draft_revision));
      send(res, { id, revision: row.draft_revision, content: draftContent(row.content), savedAt: row.updated_at });
    },
    async save(req, res) {
      const id = uuid.parse(req.params.id);
      const match = /^"draft-([1-9]\d*)"$/.exec(req.get('If-Match') ?? '');
      if (!match) fail(400, 'INVALID_IF_MATCH', 'Supply the draft ETag');
      const content = parseContent('page', req.body);
      if (!content.landing) fail(422, 'MISSING_LANDING', 'A landing page is required');
      const revision = Number(match[1]);
      const savedAt = await transaction(async db => {
        await lockDraft(db, id, revision);
        const draft = await one(db, `UPDATE page_drafts SET content=$2,updated_by=$3,updated_at=now()
          WHERE page_id=$1 RETURNING updated_at`, [id, content, req.user.id]);
        await db.query('UPDATE pages SET draft_revision=draft_revision+1,updated_at=now() WHERE id=$1', [id]);
        await audit(db, req, 'content.save', 'page', id, { revision: revision + 1 });
        return draft.updated_at;
      });
      res.set('ETag', tag(revision + 1));
      send(res, { id, revision: revision + 1, content, savedAt });
    },
    async publish(req, res) {
      const id = uuid.parse(req.params.id);
      const { expectedRevision } = z.strictObject({ expectedRevision: z.int().positive() }).parse(req.body);
      const result = await transaction(async db => {
        const draft = await lockDraft(db, id, expectedRevision);
        const content = draftContent(draft.content);
        const previous = await one(db, `SELECT v.id,v.version_number,v.content=$2::jsonb AS unchanged
          FROM pages p JOIN page_versions v ON p.published_version_id=v.id WHERE p.id=$1`, [id, content]);
        if (previous?.unchanged) return previous;
        const version = await one(db, `INSERT INTO page_versions(page_id,version_number,content,schema_version,created_by)
          SELECT $1,coalesce(max(version_number),0)+1,$2,1,$3 FROM page_versions WHERE page_id=$1
          RETURNING id,version_number`, [id, content, req.user.id]);
        await db.query('UPDATE pages SET published_version_id=$2,updated_at=now() WHERE id=$1', [id,version.id]);
        await audit(db, req, 'content.publish', 'page', id, { revision: expectedRevision, version: version.version_number });
        return version;
      });
      send(res, { id, publishedVersionId: result.id, version: result.version_number });
    },
    async design(req, res) {
      const row = required(await one(pool, `SELECT d.design, v.content->'landing'->'palette' AS palette
        FROM cms_landing_design d
        LEFT JOIN pages p ON p.slug=d.slug AND p.kind='page' AND p.archived_at IS NULL
        LEFT JOIN page_versions v ON v.id=p.published_version_id
        WHERE d.slug='home'`));
      res.set('Cache-Control', 'no-cache');
      if (!row.palette || req.query.base === '1') return send(res, row.design);
      const { brand, darkBrand, sectionBackground } = row.palette;
      const accents = color => ({
        '--green': color, '--green-dark': color, '--heading-accent': color,
        '--accent-strong': color, '--color-brand-500': color, '--color-brand-600': color
      });
      send(res, {
        light: { ...row.design.light, ...accents(brand), '--mint-bg': sectionBackground },
        dark: { ...row.design.dark, ...accents(darkBrand) }
      });
    },
    async public(req, res) {
      const row = required(await one(pool, `SELECT v.id,v.version_number,v.content,v.created_at
        FROM pages p JOIN page_versions v ON v.id=p.published_version_id WHERE ${home}`));
      res.set({ ETag: '"published-' + row.id + '"', 'Cache-Control': 'public, no-cache' });
      const { landing, seo } = parseContent('page', row.content);
      res.json({ data: { slug: 'home', version: row.version_number, landing, seo }, meta: { publishedAt: row.created_at } });
    }
  };
}
module.exports = { contentController };
