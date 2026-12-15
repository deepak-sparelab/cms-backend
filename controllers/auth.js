const { randomBytes, randomUUID } = require('node:crypto');
const argon2 = require('argon2');
const { z } = require('zod');
const { one, audit } = require('../db');
const { digest, fail, required, send, list, uuid, pagination } = require('../routes/http');

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const password = z.string().min(12).max(256);
const opaque = () => randomBytes(32).toString('base64url');
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const cookie = 'sparelab_refresh';

function authController({ pool, transaction, config, mail }) {
  const dummyHash = argon2.hash(opaque(), { type: argon2.argon2id });
  const cookieOptions = { httpOnly: true, secure: config.production, sameSite: 'lax', path: '/api/v1/auth' };
  const unauthorized = () => fail(401, 'INVALID_AUTHENTICATION', 'Invalid credentials or session');

  async function issue(db, user, session) {
    const raw = opaque();
    const refresh = await one(db, 'INSERT INTO refresh_tokens(token_hash,session_id,expires_at) VALUES ($1,$2,least($3,now()+interval \'7 days\')) RETURNING expires_at',
      [digest(raw), session.id, session.expires_at]);
    const { SignJWT } = await import('jose');
    const accessToken = await new SignJWT({ sid: session.id, authz_version: user.authz_version })
      .setProtectedHeader({ alg: 'HS256', kid: config.keyId, typ: 'JWT' }).setSubject(user.id)
      .setJti(randomUUID()).setIssuer(config.issuer).setAudience(config.audience)
      .setIssuedAt().setExpirationTime('10m').sign(config.keys.get(config.keyId));
    return { raw, accessToken, refreshExpiresAt: refresh.expires_at };
  }

  function finish(res, { raw, accessToken, refreshExpiresAt }) {
    res.set('Cache-Control', 'no-store');
    res.cookie(cookie, raw, { ...cookieOptions, expires: refreshExpiresAt });
    send(res, { accessToken, tokenType: 'Bearer', expiresIn: 600, refreshExpiresAt });
  }

  return {
    origin(req, res, next) {
      if (!config.origins.includes(req.get('Origin'))) fail(403, 'INVALID_ORIGIN', 'Origin is not allowed');
      next();
    },
    async authenticate(req, res, next) {
      const authorization = /^Bearer (\S+)$/i.exec(req.get('Authorization') ?? '');
      if (!authorization) unauthorized();
      const { jwtVerify } = await import('jose');
      let claims;
      try {
        ({ payload: claims } = await jwtVerify(authorization[1], ({ kid }) => {
          const key = config.keys.get(kid);
          if (!key) unauthorized();
          return key;
        }, { algorithms: ['HS256'], issuer: config.issuer, audience: config.audience,
          typ: 'JWT', requiredClaims: ['exp','iat','sub','jti','sid','authz_version'] }));
      } catch {
        unauthorized();
      }
      if (!uuid.safeParse(claims.sub).success || !uuid.safeParse(claims.sid).success ||
          !Number.isSafeInteger(claims.authz_version)) unauthorized();
      const user = await one(pool, `SELECT u.id,u.email,u.authz_version,s.id AS session_id,s.created_at AS authenticated_at,
        ARRAY(SELECT DISTINCT rp.permission FROM user_roles ur JOIN role_permissions rp ON rp.role_id=ur.role_id
          WHERE ur.user_id=u.id ORDER BY rp.permission) AS permissions
        FROM users u JOIN sessions s ON s.user_id=u.id WHERE u.id=$1 AND s.id=$2 AND u.authz_version=$3
        AND u.status='active' AND s.revoked_at IS NULL AND s.expires_at>now() AND s.idle_expires_at>now()`,
      [claims.sub, claims.sid, claims.authz_version]);
      if (!user) unauthorized();
      req.user = user;
      next();
    },
    async login(req, res) {
      const data = z.strictObject({ email, password: z.string().min(1).max(256) }).parse(req.body);
      const user = await one(pool, 'SELECT * FROM users WHERE email=$1', [data.email]);
      const valid = await argon2.verify(user?.password_hash ?? await dummyHash, data.password);
      if (!valid || user?.status !== 'active') {
        await audit(pool, req, 'auth.login_failed', 'session');
        unauthorized();
      }
      const result = await transaction(async db => {
        const current = await one(db, "SELECT * FROM users WHERE id=$1 AND status='active' FOR UPDATE", [user.id]);
        if (!current || current.password_hash !== user.password_hash) unauthorized();
        const session = await one(db, 'INSERT INTO sessions(user_id) VALUES ($1) RETURNING *', [user.id]);
        req.user = current;
        await audit(db, req, 'auth.login', 'session', session.id);
        return issue(db, current, session);
      });
      finish(res, result);
    },
    async refresh(req, res) {
      const raw = token.safeParse(req.cookies[cookie]);
      if (!raw.success) unauthorized();
      const hash = digest(raw.data);
      const result = await transaction(async db => {
        const row = await one(db, 'SELECT t.session_id,s.user_id FROM refresh_tokens t JOIN sessions s ON s.id=t.session_id WHERE t.token_hash=$1', [hash]);
        if (!row) return null;
        const user = await one(db, "SELECT * FROM users WHERE id=$1 AND status='active' FOR UPDATE", [row.user_id]);
        if (!user) return null;
        const session = await one(db, 'SELECT * FROM sessions WHERE id=$1 FOR UPDATE', [row.session_id]);
        const old = await one(db, 'SELECT * FROM refresh_tokens WHERE token_hash=$1', [hash]);
        if (!session || !old || session.revoked_at || session.expires_at <= new Date()) return null;
        req.user = user;
        if (old.used_at) {
          await db.query('UPDATE sessions SET revoked_at=now() WHERE id=$1', [session.id]);
          await audit(db, req, 'auth.refresh_reuse', 'session', session.id);
          return null;
        }
        if (old.expires_at <= new Date() || session.idle_expires_at <= new Date()) return null;
        const next = await issue(db, user, session);
        await db.query('UPDATE refresh_tokens SET used_at=now(),replaced_by=$2 WHERE token_hash=$1', [hash, digest(next.raw)]);
        await db.query("UPDATE sessions SET idle_expires_at=least(expires_at,now()+interval '7 days') WHERE id=$1", [session.id]);
        await audit(db, req, 'auth.refresh', 'session', session.id);
        return next;
      });
      if (!result) {
        res.clearCookie(cookie, cookieOptions);
        unauthorized();
      }
      finish(res, result);
    },
    async logout(req, res) {
      const raw = token.safeParse(req.cookies[cookie]);
      if (raw.success) await transaction(async db => {
        const session = await one(db, `UPDATE sessions SET revoked_at=now() WHERE revoked_at IS NULL
          AND id=(SELECT session_id FROM refresh_tokens WHERE token_hash=$1 AND used_at IS NULL) RETURNING id,user_id`,
        [digest(raw.data)]);
        if (session) {
          req.user = { id: session.user_id };
          await audit(db, req, 'auth.logout', 'session', session.id);
        }
      });
      res.clearCookie(cookie, cookieOptions).sendStatus(204);
    },
    me(req, res) {
      send(res, { id: req.user.id, email: req.user.email, permissions: req.user.permissions });
    },
    async sessions(req, res) {
      const { cursor, limit } = z.object(pagination).parse(req.query);
      const { rows } = await pool.query(`SELECT id,created_at,expires_at,idle_expires_at FROM sessions
        WHERE user_id=$1 AND revoked_at IS NULL AND expires_at>now() AND idle_expires_at>now()
        AND ($2::uuid IS NULL OR id>$2) ORDER BY id LIMIT $3`, [req.user.id, cursor, limit + 1]);
      list(res, rows, limit);
    },
    async revoke(req, res) {
      await transaction(async db => {
        const session = required(await one(db, 'UPDATE sessions SET revoked_at=coalesce(revoked_at,now()) WHERE id=$1 AND user_id=$2 RETURNING id',
          [uuid.parse(req.params.id), req.user.id]));
        await audit(db, req, 'auth.revoke_session', 'session', session.id);
      });
      res.sendStatus(204);
    },
    async forgot(req, res) {
      if (!mail) fail(503, 'DEPENDENCY_UNAVAILABLE', 'Email delivery is unavailable');
      const data = z.strictObject({ email }).parse(req.body);
      const user = await one(pool, "SELECT id FROM users WHERE email=$1 AND status='active'", [data.email]);
      if (user) {
        const raw = opaque();
        await transaction(async db => {
          await db.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [user.id]);
          await db.query("INSERT INTO account_tokens VALUES ($1,$2,'reset',now()+interval '30 minutes',null)", [digest(raw), user.id]);
          await audit(db, req, 'auth.request_reset', 'user', user.id);
        });
        // The response is independent of mail delivery and account existence.
        mail.send(data.email, 'reset', raw).catch(() => req.log.error('Password reset delivery failed'));
      }
      res.sendStatus(204);
    },
    consume(kind) {
      return async (req, res) => {
        const data = z.strictObject({ token, password }).parse(req.body);
        const hash = digest(data.token);
        const initial = await one(pool, 'SELECT user_id FROM account_tokens WHERE token_hash=$1 AND kind=$2 AND consumed_at IS NULL AND expires_at>now()', [hash, kind]);
        const invalid = () => fail(400, 'INVALID_TOKEN', 'Token is invalid or expired');
        if (!initial) invalid();
        const passwordHash = await argon2.hash(data.password, { type: argon2.argon2id });
        await transaction(async db => {
          const user = await one(db, 'SELECT * FROM users WHERE id=$1 FOR UPDATE', [initial.user_id]);
          if (user.status !== (kind === 'invite' ? 'invited' : 'active')) invalid();
          const entry = await one(db, 'SELECT 1 FROM account_tokens WHERE token_hash=$1 AND consumed_at IS NULL AND expires_at>now()', [hash]);
          if (!entry) invalid();
          await db.query("UPDATE users SET password_hash=$2,status='active',authz_version=authz_version+1 WHERE id=$1", [user.id, passwordHash]);
          await db.query('UPDATE account_tokens SET consumed_at=now() WHERE user_id=$1 AND consumed_at IS NULL', [user.id]);
          await db.query('UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL', [user.id]);
          req.user = user;
          await audit(db, req, 'auth.' + kind, 'user', user.id);
        });
        res.sendStatus(204);
      };
    }
  };
}
module.exports = { authController, email, opaque, cookie };
