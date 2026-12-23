/**
 * Движок заявки: какие события возможны и что после них меняется.
 *
 * Чистые функции без таймеров, сети и базы: на вход состояние и время, на выходе
 * новое состояние. Поэтому один и тот же код работает на сервере и в браузере,
 * если сервер недоступен.
 */
import { countPositions } from './format';
import {
  isPriced,
  summarize,
  type Order,
  type OrderItem,
  type PaymentStatus,
  type PricedItem,
} from './order';
import { canMove, DEFAULT_STAGE, type Stage } from './stage';

export interface HistoryEntry {
  at: number;
  text: string;
}

/** Всё, что меняется со временем. Товары, цены и реквизиты лежат в самой заявке. */
export interface OrderState {
  /** Растёт при каждом изменении: защищает от решения по устаревшему составу. */
  version: number;
  stage: Stage;
  offeredCount: number;
  shippedIds: number[];
  paymentStatus: PaymentStatus;
  /** Покупатель попросил продолжить подбор. */
  keepWaiting: boolean;
  /** Идёт ли имитация работы сотрудников. */
  running: boolean;
  nextStepAt: number | null;
  history: HistoryEntry[];
}

export type Decision = 'confirm' | 'keep_waiting';

export type DemoCommand =
  | { type: 'start' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'pay' }
  | { type: 'show'; stage: Stage };

export type Command = DemoCommand | { type: Decision; version: number };

/** Действие запрещено правилами: conflict — данные устарели, rule — не тот этап. */
export class CommandError extends Error {
  constructor(
    readonly code: 'conflict' | 'rule',
    message: string,
  ) {
    super(message);
  }
}

/** Ускоренное время: в жизни эти шаги занимают часы и дни. */
export const DELAY_MS = {
  startMatching: 2500,
  nextOffer: 1400,
  askBuyer: 2000,
  searchLonger: 6000,
  nextShipment: 3500,
} as const;

function pricedItems(order: Order): PricedItem[] {
  return order.items.filter(isPriced);
}

/** Состояние «как в учебных данных» или любой другой этап для показа. */
export function stateAtStage(order: Order, stage: Stage = DEFAULT_STAGE, version = 1): OrderState {
  const offers = pricedItems(order);
  return {
    version,
    stage,
    offeredCount: stage === 'received' ? 0 : offers.length,
    shippedIds: stage === 'shipped' ? offers.map((item) => item.id) : [],
    paymentStatus: stage === 'shipping' || stage === 'shipped' ? 'paid' : 'unpaid',
    keepWaiting: false,
    running: false,
    nextStepAt: null,
    history: [],
  };
}

function delayBeforeStep(order: Order, state: OrderState): number | null {
  switch (state.stage) {
    case 'received':
      return DELAY_MS.startMatching;
    case 'matching':
      if (state.offeredCount < pricedItems(order).length) return DELAY_MS.nextOffer;
      return state.keepWaiting ? DELAY_MS.searchLonger : DELAY_MS.askBuyer;
    case 'shipping':
      return DELAY_MS.nextShipment;
    // Дальше заявку двигает покупатель или оплата, а не время.
    case 'approval':
    case 'confirmed':
    case 'shipped':
      return null;
  }
}

function change(
  order: Order,
  state: OrderState,
  patch: Partial<OrderState>,
  now: number,
  text?: string,
): OrderState {
  const next: OrderState = {
    ...state,
    ...patch,
    version: state.version + 1,
    history: text ? [...state.history, { at: now, text }] : (patch.history ?? state.history),
  };
  const delay = next.running ? delayBeforeStep(order, next) : null;
  return { ...next, nextStepAt: delay === null ? null : now + delay };
}

function moveTo(
  order: Order,
  state: OrderState,
  stage: Stage,
  patch: Partial<OrderState>,
  now: number,
  text: string,
): OrderState {
  if (!canMove(state.stage, stage)) {
    throw new CommandError('rule', 'На этом этапе заявки такое действие недоступно.');
  }
  return change(order, state, { ...patch, stage }, now, text);
}

/** Один шаг, который в жизни сделали бы сотрудники компании. */
function step(order: Order, state: OrderState, now: number): OrderState {
  const offers = pricedItems(order);

  switch (state.stage) {
    case 'received':
      return moveTo(order, state, 'matching', {}, now, 'Начали подбирать товары');

    case 'matching': {
      const offer = offers[state.offeredCount];
      if (offer) {
        const offeredCount = state.offeredCount + 1;
        return change(order, state, { offeredCount }, now, `Подобрали: ${offer.clientName}`);
      }
      return moveTo(
        order,
        state,
        'approval',
        { keepWaiting: false },
        now,
        offers.length < order.items.length
          ? 'Нашли не всё, ждём вашего решения'
          : 'Подобрали всё, ждём вашего подтверждения',
      );
    }

    case 'shipping': {
      const batch = nextShipment(offers, state.shippedIds);
      const shippedIds = [...state.shippedIds, ...batch.map((item) => item.id)];
      const text = `Отгружено: ${countPositions(batch.length)}`;
      return shippedIds.length === offers.length
        ? moveTo(order, state, 'shipped', { shippedIds }, now, text)
        : change(order, state, { shippedIds }, now, text);
    }

    default:
      return { ...state, nextStepAt: null };
  }
}

/** Товары с ближайшим сроком уезжают вместе: сначала «2-3 дня», потом «5-7 дней». */
function nextShipment(offers: PricedItem[], shippedIds: number[]): PricedItem[] {
  const left = offers.filter((item) => !shippedIds.includes(item.id));
  const days = (item: OrderItem) => parseInt(item.shippingEta ?? '', 10) || Infinity;
  const nearest = Math.min(...left.map(days));
  return left.filter((item) => days(item) === nearest);
}

/**
 * Догоняет состояние до текущего момента. Таймеров нет: сервер вызывает функцию
 * при обращении к заявке, поэтому перезапуск или сон процесса ничего не теряет.
 */
export function advance(order: Order, state: OrderState, now: number): OrderState {
  let current = state;
  while (current.nextStepAt !== null && current.nextStepAt <= now) {
    current = step(order, current, current.nextStepAt);
  }
  return current;
}

export function execute(order: Order, state: OrderState, command: Command, now: number): OrderState {
  switch (command.type) {
    case 'start': {
      const fresh = stateAtStage(order, 'received', state.version);
      return change(order, fresh, { running: true }, now, 'Получили вашу заявку');
    }
    case 'show':
      return stateAtStage(order, command.stage, state.version + 1);
    case 'pause':
      return change(order, state, { running: false }, now);
    case 'resume':
      return change(order, state, { running: true }, now);
    case 'pay':
      return moveTo(
        order,
        state,
        'shipping',
        { paymentStatus: 'paid', running: true },
        now,
        'Получили оплату',
      );
    case 'confirm':
    case 'keep_waiting': {
      if (command.version !== state.version) {
        throw new CommandError(
          'conflict',
          'Заявка изменилась, пока вы принимали решение. Проверьте её ещё раз.',
        );
      }
      return command.type === 'confirm'
        ? moveTo(order, state, 'confirmed', { running: true }, now, 'Вы подтвердили состав заказа')
        : moveTo(
            order,
            state,
            'matching',
            { keepWaiting: true, running: true },
            now,
            'Вы попросили продолжить подбор',
          );
    }
  }
}

/** Заявка в том виде, в котором её получает покупатель. */
export interface OrderView extends Order {
  version: number;
  stage: Stage;
  shippedIds: number[];
  keepWaiting: boolean;
  running: boolean;
  /** Через сколько миллисекунд ждать следующего изменения. Не зависит от часов клиента. */
  nextStepInMs: number | null;
  history: HistoryEntry[];
}

export function toView(order: Order, state: OrderState, now: number): OrderView {
  const offers = pricedItems(order);
  const visible = new Set(offers.slice(0, state.offeredCount).map((item) => item.id));
  const isOrdered = !['received', 'matching', 'approval'].includes(state.stage);

  const items = order.items.map((item): OrderItem => {
    if (visible.has(item.id)) return item;
    return { ...withoutOffer(item), status: isOrdered ? 'excluded' : 'pending' };
  });
  const { pricedCount, pricedTotalKopecks } = summarize(items);

  return {
    ...order,
    items,
    processedCount: pricedCount,
    totalKopecks: pricedTotalKopecks,
    paymentStatus: state.paymentStatus,
    // PDF составлен на все подобранные позиции: раньше его сумма не совпала бы с экраном.
    invoice: state.offeredCount === offers.length ? order.invoice : null,
    version: state.version,
    stage: state.stage,
    shippedIds: state.shippedIds,
    keepWaiting: state.keepWaiting,
    running: state.running,
    nextStepInMs: state.nextStepAt === null ? null : Math.max(0, state.nextStepAt - now),
    history: state.history,
  };
}

/** Обратное преобразование: браузер продолжает с того места, где пропал сервер. */
export function toState(view: OrderView, now: number): OrderState {
  return {
    version: view.version,
    stage: view.stage,
    offeredCount: view.processedCount,
    shippedIds: view.shippedIds,
    paymentStatus: view.paymentStatus,
    keepWaiting: view.keepWaiting,
    running: view.running,
    nextStepAt: view.nextStepInMs === null ? null : now + view.nextStepInMs,
    history: view.history,
  };
}

function withoutOffer(item: OrderItem): OrderItem {
  return {
    ...item,
    supplierName: null,
    supplierSku: null,
    unitPriceKopecks: null,
    lineTotalKopecks: null,
    shippingEta: null,
  };
}
