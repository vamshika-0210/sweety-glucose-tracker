import { report } from './reports.js';
import { readings } from './readings.js';
import express from 'express';
import cookieParser from 'cookie-parser';
import { auth, requireUser } from './auth.js';

export const app = express();
app.use(express.json());
app.use(cookieParser());
app.use('/api/auth', auth);
app.use('/api', requireUser);
app.get('/api/reports', report);
app.use('/api/readings', readings);

app.use((err, req, res, next) => {
  if (err.status === 400) return res.status(400).json({ error: 'Invalid request body.' });
  console.error(err.message);
  res.status(500).json({ error: 'Unable to process your request.' });
});
