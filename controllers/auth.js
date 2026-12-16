const { randomBytes, createHash, randomUUID } = require('node:crypto');
const secret = () => randomBytes(32).toString('base64url');
const digest = token => createHash('sha256').update(token).digest('hex');
const cookieName = 'cms_refresh';
const argon2 = require('argon2');
const { z } = require('zod');
const { one, audit } = require('../db');
const { fail, send, uuid } = require('../routes/http');

const credentials = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password: z.string().min(1).max(256)
});
const unauthorized = () => fail(401, 'INVALID_AUTHENTICATION', 'Invalid credentials or expired session');

function authController({ pool, transaction, config }) {
  const cookie = {
    path: '/api/v1/auth', httpOnly: true, secure: !!config.production, sameSite: 'lax'
  };

  function checkOrigin(req, res, next) {
    const origin = req.get('Origin');
    if (origin && !config.origins?.includes(origin)) {
      fail(403, 'INVALID_ORIGIN', 'Untrusted request origin');
    }
    next();
  }

  async function login(req, res) {
    const { email, password } = credentials.parse(req.body);
    const admin = await one(pool, `SELECT u.id,u.email,u.password_hash FROM cms_admin a
      JOIN users u ON u.id=a.user_id WHERE u.status='active'`);
    if (!admin || !admin.password_hash) unauthorized();
    const valid = await argon2.verify(admin.password_hash, password);
    if (!valid || email !== admin.email) unauthorized();

    const refreshToken = secret();
    const session = await transaction(async db => {
      const row = await one(db, `INSERT INTO sessions(user_id, expires_at, idle_expires_at, refresh_hash)
        VALUES ($1, now()+interval '30 days', now()+interval '7 days', $2) RETURNING id, expires_at`, [admin.id, digest(refreshToken)]);
      req.user = admin;
      await audit(db, req, 'auth.login', 'session', row.id);
      return row;
    });
    await issue(res, session.id, admin.id, refreshToken, session.expires_at);
  }

  async function refresh(req, res) {
    const current = req.cookies[cookieName];
    if (!current) unauthorized();
    const replacement = secret();
    // Compare and replace in one statement so a token can only be used once.
    const row = await one(pool, `UPDATE sessions s
      SET refresh_hash=$2, idle_expires_at=LEAST(s.expires_at, now()+interval '7 days')
      FROM cms_admin a JOIN users u ON u.id=a.user_id
      WHERE s.user_id=u.id AND u.status='active' AND s.refresh_hash=$1
      AND s.revoked_at IS NULL AND s.expires_at>now() AND s.idle_expires_at>now()
      RETURNING s.id,s.user_id,s.expires_at`, [digest(current), digest(replacement)]);
    if (!row) unauthorized();
    await issue(res, row.id, row.user_id, replacement, row.expires_at);
  }

  async function issue(res, sid, userId, refreshToken, expiresAt) {
    const { SignJWT } = await import('jose');
    const accessToken = await new SignJWT({ sid })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setJti(randomUUID()).setSubject(userId).setIssuer(config.issuer).setAudience('sparelab-admin')
      .setIssuedAt().setExpirationTime('15m').sign(config.keys.get(config.keyId));
    res.cookie(cookieName, refreshToken, {
      ...cookie, maxAge: Math.min(7 * 86400000, new Date(expiresAt).getTime() - Date.now())
    });
    send(res, { accessToken, tokenType: 'Bearer', expiresIn: 900 });
  }

  async function authenticate(req, res, next) {
    const token = /^Bearer (\S+)$/i.exec(req.get('Authorization') ?? '')?.[1];
    if (!token) unauthorized();
    const { jwtVerify } = await import('jose');
    let claims;
    try {
      ({ payload: claims } = await jwtVerify(token, config.keys.get(config.keyId), {
        algorithms: ['HS256'], issuer: config.issuer, audience: 'sparelab-admin',
        requiredClaims: ['exp','iat','sub','sid']
      }));
    } catch {
      unauthorized();
    }
    if (!uuid.safeParse(claims.sub).success || !uuid.safeParse(claims.sid).success) unauthorized();
    req.user = await one(pool, `SELECT u.id,s.id AS session_id FROM cms_admin a
      JOIN users u ON u.id=a.user_id JOIN sessions s ON s.user_id=u.id
      WHERE u.id=$1 AND u.status='active' AND s.id=$2 AND s.revoked_at IS NULL
      AND s.expires_at>now() AND s.idle_expires_at>now()`, [claims.sub, claims.sid]);
    if (!req.user) unauthorized();
    next();
  }

  async function logout(req, res) {
    const current = req.cookies[cookieName];
    if (current) {
      await pool.query('UPDATE sessions SET revoked_at=now(), refresh_hash=NULL WHERE refresh_hash=$1', [digest(current)]);
    }
    if (req.user) {
      await pool.query('UPDATE sessions SET revoked_at=now(), refresh_hash=NULL WHERE id=$1', [req.user.session_id]);
    }
    res.clearCookie(cookieName, cookie);
    res.sendStatus(204);
  }
  return { checkOrigin, login, refresh, authenticate, logout };
}
module.exports = { authController };
