import express from 'express';
import { fileURLToPath } from 'node:url';
import { app } from './app.js';
import { db } from './db.js';

await db.query('SELECT 1');
// The Docker image bundles the React build alongside the API.
app.use(express.static(fileURLToPath(new URL('../public/', import.meta.url))));
const port = process.env.PORT || 3000;
app.listen(port, () => console.log('Sweety API listening on port ' + port));
