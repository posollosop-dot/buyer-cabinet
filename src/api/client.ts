import {
  advance,
  CommandError,
  execute,
  stateAtStage,
  toState,
  toView,
  type Command,
  type OrderView,
} from '../domain/engine';
import type { Order } from '../domain/order';
import type { Stage } from '../domain/stage';

export interface OrderClient {
  kind: 'server' | 'browser';
  load(): Promise<OrderView>;
  send(command: Command): Promise<OrderView>;
}

/** Сервер отклонил действие, но прислал актуальную заявку. */
export class RejectedError extends Error {
  constructor(
    message: string,
    readonly order: OrderView,
  ) {
    super(message);
  }
}

/** Работа без сервера: тот же движок, состояние в памяти вкладки. */
export function createBrowserClient(order: Order, from?: OrderView | Stage): OrderClient {
  let state = typeof from === 'object' ? toState(from, Date.now()) : stateAtStage(order, from);

  return {
    kind: 'browser',
    async load() {
      state = advance(order, state, Date.now());
      return toView(order, state, Date.now());
    },
    async send(command) {
      const now = Date.now();
      state = advance(order, state, now);
      try {
        state = execute(order, state, command, now);
      } catch (error) {
        if (!(error instanceof CommandError)) throw error;
        throw new RejectedError(error.message, toView(order, state, now));
      }
      return toView(order, state, now);
    },
  };
}

const TOKEN_KEY = 'buyer-cabinet-token';

/** null — адрес сервера не задан, сайт работает без него. */
export const API_URL: string | null = (() => {
  if (import.meta.env.DEV) return '';
  const url: string | undefined = import.meta.env.VITE_API_URL;
  return url ? url.replace(/\/+$/, '') : null;
})();

export async function connectToServer(apiUrl: string, orderNumber: string) {
  const request = async (path: string, token: string | null, body?: unknown, timeoutMs = 4000) => {
    const response = await fetch(`${apiUrl}/api${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = await response.json();
    if (response.ok) return data;
    if (data.order) throw new RejectedError(data.error.message, data.order);
    throw new Error(`API ${response.status}: ${data.error?.message ?? ''}`);
  };

  // Бесплатный сервер просыпается около минуты, поэтому первый запрос ждём дольше.
  await request('/health', null, undefined, 90_000);

  const path = `/orders/${orderNumber}`;
  let token = sessionStorage.getItem(TOKEN_KEY);
  let order: OrderView | null = null;
  if (token) {
    // Ключ мог устареть: на бесплатном тарифе база очищается при перезапуске.
    order = await request(path, token).then((data) => data.order, () => null);
  }
  if (!order) {
    const session = await request('/sessions', null, {}, 10_000);
    token = session.token as string;
    order = session.order as OrderView;
    sessionStorage.setItem(TOKEN_KEY, token);
  }

  const client: OrderClient = {
    kind: 'server',
    load: async () => (await request(path, token)).order,
    send: async (command) => {
      const isDecision = command.type === 'confirm' || command.type === 'keep_waiting';
      const data = isDecision
        ? await request(`${path}/decision`, token, {
            decision: command.type,
            version: command.version,
          })
        : await request(`/demo${path}/commands`, token, command);
      return data.order;
    },
  };
  return { client, order };
}
