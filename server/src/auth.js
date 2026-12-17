import { Router } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { db } from './db.js';

const secret = process.env.JWT_SECRET;
if (!secret) throw new Error('Set JWT_SECRET in .env');

export const auth = Router();
const cookie = { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production' };

function credentials(body) {
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  return { email, password };
}

auth.post('/register', async (req, res) => {
  const { email, password } = credentials(req.body);
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (!name || name.length > 100)
    return res.status(400).json({ error: 'Enter a name of up to 100 characters.' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255)
    return res.status(400).json({ error: 'Enter a valid email address.' });
  if (password.length < 8 || Buffer.byteLength(password) > 72)
    return res.status(400).json({ error: 'Use at least 8 characters and at most 72 bytes for your password.' });

  const hash = await bcrypt.hash(password, 12);
  const { rows } = await db.query(
    'INSERT INTO users(name,email,password_hash) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id,name,email',
    [name, email, hash]
  );
  if (!rows.length) return res.status(409).json({ error: 'Email already registered.' });
  res.status(201).json(rows[0]);
});

auth.post('/login', async (req, res) => {
  const { email, password } = credentials(req.body);
  const { rows: [user] } = await db.query('SELECT * FROM users WHERE email=$1', [email]);
  if (!user || Buffer.byteLength(password) > 72 || !(await bcrypt.compare(password, user.password_hash)))
    return res.status(401).json({ error: 'Incorrect email or password.' });

  const token = jwt.sign({ id: user.id }, secret, { expiresIn: '1d' });
  res.cookie('session', token, cookie).json({ id: user.id, name: user.name, email });
});

auth.post('/logout', (req, res) => res.clearCookie('session', cookie).sendStatus(204));

export async function requireUser(req, res, next) {
  let id;
  try {
    id = jwt.verify(req.cookies.session, secret).id;
  } catch {
    return res.status(401).json({ error: 'Please log in.' });
  }
  const { rows } = await db.query('SELECT id,name,email FROM users WHERE id=$1', [id]);
  if (!rows.length) return res.status(401).json({ error: 'Please log in.' });
  req.user = rows[0];
  next();
}

auth.get('/me', requireUser, (req, res) => res.json(req.user));
