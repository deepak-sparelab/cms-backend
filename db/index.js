const { Pool } = require('pg');

function database(connectionString, log) {
  const pool = new Pool({ connectionString, connectionTimeoutMillis: 3000, statement_timeout: 20000 });
  pool.on('error', (error) => log.error({ code: error.code }, 'Database connection lost'));

  async function transaction(run) {
    const client = await pool.connect();
    let discard = false;
    try {
      await client.query('BEGIN');
      const result = await run(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        discard = true;
      }
      throw error;
    } finally {
      client.release(discard);
    }
  }
  return { pool, transaction };
}

async function one(db, sql, args) {
  return (await db.query(sql, args)).rows[0];
}

async function audit(db, req, action, type, id = null, metadata = {}) {
  await db.query('INSERT INTO audit_events(actor_id,action,resource_type,resource_id,request_id,metadata) VALUES ($1,$2,$3,$4,$5,$6)',
    [req.user?.id ?? null, action, type, id, req.id, metadata]);
}

async function enqueue(db, type, payload) {
  await db.query('INSERT INTO outbox(event_type,payload) VALUES ($1,$2)', [type, payload]);
}
module.exports = { database, one, audit, enqueue };
