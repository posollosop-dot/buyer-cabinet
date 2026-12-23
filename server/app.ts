import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import source from '../src/data/order.json';
import {
  advance,
  CommandError,
  execute,
  stateAtStage,
  toView,
  type Command,
  type DemoCommand,
  type OrderState,
} from '../src/domain/engine';
import type { Order } from '../src/domain/order';
import { isStage } from '../src/domain/stage';
import type { OrderStore } from './store';

const order = source as Order;

interface Options {
  allowedOrigins?: string[];
  now?: () => number;
}

export function createApp(store: OrderStore, { allowedOrigins = [], now = Date.now }: Options = {}) {
  const app = new Hono();

  app.use('/api/*', cors({ origin: allowedOrigins, allowHeaders: ['Authorization', 'Content-Type'] }));
  app.use('/api/*', bodyLimit({ maxSize: 4 * 1024 }));
  app.use('/api/*', async (c, next) => {
    await next();
    c.header('Cache-Control', 'no-store');
  });

  app.get('/api/health', (c) => c.json({ ok: true }));

  /** Замена входа в аккаунт: выдаёт ключ к личной копии учебной заявки. */
  app.post('/api/sessions', (c) => {
    const time = now();
    const state = stateAtStage(order);
    const token = store.create(order.number, state, time);
    return c.json({ token, order: toView(order, state, time) }, 201);
  });

  app.get('/api/orders/:number', (c) => withOrder(c, (state) => state));

  /** Решение покупателя. version защищает от подтверждения устаревшего состава. */
  app.post('/api/orders/:number/decision', async (c) => {
    const body = await readJson(c);
    const { decision, version } = body;
    if ((decision !== 'confirm' && decision !== 'keep_waiting') || typeof version !== 'number') {
      return fail(c, 400, 'bad_request', 'Нужны поля decision и version.');
    }
    return withOrder(c, run({ type: decision, version }));
  });

  /** Имитация учётной системы и банка. В рабочей версии этого адреса нет. */
  app.post('/api/demo/orders/:number/commands', async (c) => {
    const command = parseDemoCommand(await readJson(c));
    if (!command) return fail(c, 400, 'bad_request', 'Неизвестная команда.');
    return withOrder(c, run(command));
  });

  app.all('/api/*', (c) => fail(c, 404, 'not_found', 'Такого адреса нет.'));

  app.onError((error, c) => {
    console.error(error);
    return fail(c, 500, 'internal', 'Ошибка на сервере.');
  });

  function run(command: Command) {
    return (state: OrderState, time: number) => execute(order, state, command, time);
  }

  /**
   * Проверяет доступ, догоняет заявку до текущего времени, применяет изменение
   * и сохраняет. Внутри нет await, поэтому запросы не перемешиваются.
   */
  function withOrder(c: Context, update: (state: OrderState, time: number) => OrderState) {
    const token = c.req.header('Authorization')?.match(/^Bearer (\S+)$/)?.[1];
    const record = token ? store.find(token) : null;
    if (!token || !record) return fail(c, 401, 'unauthorized', 'Нет доступа к заявке.');
    // Чужой и несуществующий номер неотличимы.
    if (record.number !== c.req.param('number')) {
      return fail(c, 404, 'not_found', 'Заявка не найдена.');
    }

    const time = now();
    const current = advance(order, record.state, time);
    let next = current;
    let error: CommandError | null = null;
    try {
      next = update(current, time);
    } catch (caught) {
      if (!(caught instanceof CommandError)) throw caught;
      error = caught;
    }
    if (next.version !== record.state.version) store.save(token, next, time);

    const view = toView(order, next, time);
    if (error) {
      return c.json(
        { error: { code: error.code, message: error.message }, order: view },
        error.code === 'conflict' ? 409 : 422,
      );
    }
    return c.json({ order: view });
  }

  return app;
}

function fail(c: Context, status: 400 | 401 | 404 | 500, code: string, message: string) {
  return c.json({ error: { code, message } }, status);
}

async function readJson(c: Context): Promise<Record<string, unknown>> {
  const body: unknown = await c.req.json().catch(() => null);
  return typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
}

function parseDemoCommand({ type, stage }: Record<string, unknown>): DemoCommand | null {
  if (type === 'start' || type === 'pause' || type === 'resume' || type === 'pay') return { type };
  if (type === 'show' && typeof stage === 'string' && isStage(stage)) return { type, stage };
  return null;
}
