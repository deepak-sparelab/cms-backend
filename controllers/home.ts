import type { RequestHandler } from 'express';
import type { Pool } from 'pg';
import type { Landing } from '../models/landing';

const { required, fail } = require('../routes/http');
const { initialHome }: { initialHome(): { landing: Landing } } = require('../models/landing.ts');

function homeController(pool: Pool) {
  const home: RequestHandler = async (_req, res) => {
    const result = await pool.query<{ id: string }>(
      "SELECT id FROM pages WHERE slug='home' AND kind='page' AND archived_at IS NULL"
    );
    res.json({ data: required(result.rows[0]) });
  };

  // Existing databases may already have an empty home draft. Never overwrite it on startup.
  const template: RequestHandler = (_req, res) => {
    res.json({ data: initialHome() });
  };
  return { home, template };
}

function checkHome(slug: string, content: { landing?: Landing }) {
  if (slug === 'home' && !content.landing) {
    fail(422, 'MISSING_LANDING', 'The home page requires all landing page sections');
  }
}

module.exports = { homeController, checkHome };
