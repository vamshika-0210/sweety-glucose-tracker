import { report } from './reports.js';
import { readings } from './readings.js';
import express from 'express';
import cookieParser from 'cookie-parser';
import { auth, requireUser } from './auth.js';

export const app = express();
app.disable('x-powered-by');
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (req.get('Sec-Fetch-Site') === 'cross-site')
    return res.status(403).json({ error: 'Open Sweety directly to continue.' });
  if (['POST', 'PUT'].includes(req.method) && req.is('application/json') === false)
    return res.status(415).json({ error: 'Send the request as JSON.' });
  next();
});
app.use(express.json({ limit: '16kb' }));
app.use(cookieParser());
app.use('/api/auth', auth);
app.use('/api', requireUser);
app.get('/api/reports', report);
app.use('/api/readings', readings);

app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found.' }));

app.use((err, req, res, next) => {
  if (err.status === 400) return res.status(400).json({ error: 'Invalid request body.' });
  if (err.status === 413) return res.status(413).json({ error: 'Request body is too large.' });
  if (err.status === 415) return res.status(415).json({ error: 'Unsupported request encoding.' });
  console.error('API request failed', err.code || err.name);
  if (['ECONNREFUSED', 'ECONNRESET', '57P01', '57P03'].includes(err.code))
    return res.status(503).json({ error: 'Database unavailable. Please try again shortly.' });
  res.status(500).json({ error: 'Unable to process your request.' });
});
