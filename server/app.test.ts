import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app';
import { OrderStore } from './store';

let store: OrderStore;
let app: ReturnType<typeof createApp>;
let time: number;

beforeEach(() => {
  time = 1_000_000;
  store = new OrderStore(':memory:');
  app = createApp(store, { allowedOrigins: ['https://site.example'], now: () => time });
});
afterEach(() => store.close());

async function call(path: string, token?: string, body?: unknown, target = app) {
  const response = await target.request(`/api${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() };
}

const newSession = async () => (await call('/sessions', undefined, {})).data.token as string;
const demo = (token: string, body: unknown) => call('/demo/orders/853933/commands', token, body);
const read = async (token: string) => (await call('/orders/853933', token)).data.order;

describe('доступ', () => {
  it('без ключа и с чужим ключом заявку не отдаёт', async () => {
    expect((await call('/orders/853933')).status).toBe(401);
    expect((await call('/orders/853933', 'wrong')).status).toBe(401);
  });

  it('на другой номер отвечает 404', async () => {
    expect((await call('/orders/1', await newSession())).status).toBe(404);
  });

  it('посетители не влияют друг на друга', async () => {
    const [first, second] = [await newSession(), await newSession()];
    await demo(first, { type: 'show', stage: 'shipped' });
    expect((await read(first)).stage).toBe('shipped');
    expect((await read(second)).stage).toBe('matching');
  });

  it('CORS открыт только для разрешённого сайта', async () => {
    const origin = async (value: string) =>
      (await app.request('/api/health', { headers: { Origin: value } })).headers.get(
        'Access-Control-Allow-Origin',
      );
    expect(await origin('https://site.example')).toBe('https://site.example');
    expect(await origin('https://evil.example')).toBeNull();
  });
});

describe('путь заявки через API', () => {
  it('от запуска до отгрузки', async () => {
    const token = await newSession();
    await demo(token, { type: 'start' });
    time += 60_000;
    const asked = await read(token);
    expect(asked.stage).toBe('approval');

    const decision = { decision: 'confirm', version: asked.version };
    const confirmed = await call('/orders/853933/decision', token, decision);
    expect(confirmed.data.order).toMatchObject({ stage: 'confirmed', totalKopecks: 13_178_600 });

    // Повторный клик со старой версией ничего не ломает.
    const repeated = await call('/orders/853933/decision', token, decision);
    expect(repeated.status).toBe(409);
    expect(repeated.data.order.stage).toBe('confirmed');

    expect((await demo(token, { type: 'pay' })).data.order.paymentStatus).toBe('paid');
    time += 60_000;
    expect((await read(token)).stage).toBe('shipped');
  });

  it('отклоняет оплату не на том этапе и неверные запросы', async () => {
    const token = await newSession();
    expect((await demo(token, { type: 'pay' })).status).toBe(422);
    expect((await demo(token, { type: 'drop' })).status).toBe(400);
    expect((await call('/orders/853933/decision', token, { decision: 'confirm' })).status).toBe(400);
  });
});

it('состояние переживает перезапуск сервера', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'orders-'));
  const path = join(folder, 'orders.db');
  const before = new OrderStore(path);
  const first = createApp(before, { now: () => time });
  const { token } = (await call('/sessions', undefined, {}, first)).data;
  await call('/demo/orders/853933/commands', token, { type: 'show', stage: 'confirmed' }, first);
  before.close();

  const after = new OrderStore(path);
  const second = createApp(after, { now: () => time });
  expect((await call('/orders/853933', token, undefined, second)).data.order.stage).toBe('confirmed');
  after.close();
  rmSync(folder, { recursive: true });
});
