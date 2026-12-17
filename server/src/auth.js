import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import { maxPasswordBytes, minPasswordLength } from '../../shared/diary.mjs';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { db } from './db.js';

const secret = process.env.JWT_SECRET;
if (!secret || secret.trim().length < 32)
  throw new Error('Set JWT_SECRET to at least 32 random characters.');

// One API process for the local app. Restarting it expires all sessions.
const sessionSeconds = 24 * 60 * 60;
const activeSessions = new Set();
const authLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many failed attempts. Try again in 15 minutes.' }
});

function session(req) {
  try {
    const claims = jwt.verify(req.cookies.session, secret, { algorithms: ['HS256'] });
    return activeSessions.has(claims.jti) ? claims : null;
  } catch {
    return null;
  }
}

export const auth = Router();
const cookie = { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production' };

function credentials(body) {
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  return { email, password };
}

auth.post('/register', authLimit, async (req, res) => {
  const { email, password } = credentials(req.body);
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (!name || name.includes('\0') || name.length > 100)
    return res.status(400).json({ error: 'Enter a name of up to 100 characters.' });
  if (email.includes('\0') || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255)
    return res.status(400).json({ error: 'Enter a valid email address.' });
  if (password.length < minPasswordLength || Buffer.byteLength(password) > maxPasswordBytes)
    return res.status(400).json({ error: `Use at least ${minPasswordLength} characters and at most ${maxPasswordBytes} bytes for your password.` });

  const hash = await bcrypt.hash(password, 12);
  const { rows } = await db.query(
    'INSERT INTO users(name,email,password_hash) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id,name,email',
    [name, email, hash]
  );
  if (!rows.length) return res.status(409).json({ error: 'Email already registered.' });
  res.status(201).json(rows[0]);
});

auth.post('/login', authLimit, async (req, res) => {
  const { email, password } = credentials(req.body);
  if (!email || email.includes('\0') || email.length > 255 || !password)
    return res.status(400).json({ error: 'Enter your email and password.' });
  const { rows: [user] } = await db.query('SELECT id, name, password_hash FROM users WHERE email=$1', [email]);
  if (!user || Buffer.byteLength(password) > maxPasswordBytes || !(await bcrypt.compare(password, user.password_hash)))
    return res.status(401).json({ error: 'Incorrect email or password.' });

  const jti = randomUUID();
  const previous = session(req);
  if (previous) activeSessions.delete(previous.jti);
  const token = jwt.sign({ id: user.id, jti }, secret, { algorithm: 'HS256', expiresIn: sessionSeconds });
  activeSessions.add(jti);
  setTimeout(() => activeSessions.delete(jti), sessionSeconds * 1000).unref();
  res.cookie('session', token, cookie).json({ id: user.id, name: user.name, email });
});

auth.post('/logout', (req, res) => {
  const claims = session(req);
  if (claims) activeSessions.delete(claims.jti);
  res.clearCookie('session', cookie).sendStatus(204);
});

export async function requireUser(req, res, next) {
  const claims = session(req);
  if (!claims) return res.status(401).json({ error: 'Please log in.' });
  const { rows } = await db.query('SELECT id,name,email FROM users WHERE id=$1', [claims.id]);
  if (!rows.length) return res.status(401).json({ error: 'Please log in.' });
  req.user = rows[0];
  next();
}

auth.get('/me', requireUser, (req, res) => res.json(req.user));
