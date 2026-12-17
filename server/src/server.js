import { app } from './app.js';
import { db } from './db.js';

await db.query('SELECT 1');
const port = process.env.PORT || 3000;
app.listen(port, () => console.log('Sweety API listening on port ' + port));
