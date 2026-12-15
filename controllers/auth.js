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
  async function login(req, res) {
    const { email, password } = credentials.parse(req.body);
    const admin = await one(pool, `SELECT u.id,u.email,u.password_hash FROM cms_admin a
      JOIN users u ON u.id=a.user_id WHERE u.status='active'`);
    if (!admin || !admin.password_hash) unauthorized();
    const valid = await argon2.verify(admin.password_hash, password);
    if (!valid || email !== admin.email) unauthorized();

    const session = await transaction(async db => {
      const row = await one(db, `INSERT INTO sessions(user_id, expires_at)
        VALUES ($1, now()+interval '1 hour') RETURNING id`, [admin.id]);
      req.user = admin;
      await audit(db, req, 'auth.login', 'session', row.id);
      return row;
    });
    const { SignJWT } = await import('jose');
    const accessToken = await new SignJWT({ sid: session.id })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(admin.id).setIssuer(config.issuer).setAudience('sparelab-admin')
      .setIssuedAt().setExpirationTime('1h').sign(config.keys.get(config.keyId));
    send(res, { accessToken, tokenType: 'Bearer', expiresIn: 3600 });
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
      AND s.expires_at>now()`, [claims.sub, claims.sid]);
    if (!req.user) unauthorized();
    next();
  }

  async function logout(req, res) {
    await pool.query('UPDATE sessions SET revoked_at=now() WHERE id=$1', [req.user.session_id]);
    res.sendStatus(204);
  }
  return { login, authenticate, logout };
}
module.exports = { authController };
