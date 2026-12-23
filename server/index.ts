import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { createApp } from './app';
import { OrderStore } from './store';

const port = Number(process.env.PORT ?? 8787);
const databasePath = process.env.DATABASE_PATH ?? 'data/orders.db';
const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? '').split(',').filter(Boolean);

mkdirSync(dirname(databasePath), { recursive: true });
const app = createApp(new OrderStore(databasePath), { allowedOrigins });

// Тот же сервер может отдавать и сам сайт, если он собран.
app.use('*', serveStatic({ root: './dist' }));

serve({ fetch: app.fetch, port, hostname: '0.0.0.0' }, () => {
  console.log(`Сервер запущен: http://localhost:${port}`);
});
