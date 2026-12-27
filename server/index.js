import { createApp } from './app.js';
import { openDatabase } from './db.js';

const port = Number(process.env.PORT) || 3000;
createApp(openDatabase()).listen(port, () => console.log(`Lofi Study Room berjalan di http://localhost:${port}`));
