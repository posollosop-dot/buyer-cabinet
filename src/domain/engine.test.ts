import { describe, expect, it } from 'vitest';
import source from '../data/order.json';
import { advance, CommandError, execute, stateAtStage, toState, toView } from './engine';
import { summarize, type Order } from './order';
import { STAGES } from './stage';

const order = source as Order;
const HOUR = 3_600_000;
const start = (now = 0) => execute(order, stateAtStage(order), { type: 'start' }, now);

describe('движение заявки', () => {
  it('по умолчанию показывает учебные данные и стоит на месте', () => {
    const state = stateAtStage(order);
    expect(toView(order, state, 0)).toMatchObject({
      stage: 'matching',
      processedCount: 9,
      totalKopecks: 13_178_600,
      paymentStatus: 'unpaid',
      nextStepInMs: null,
    });
    expect(advance(order, state, HOUR)).toBe(state);
  });

  it('подбирает по одной позиции, итог растёт вместе с таблицей', () => {
    let state = start();
    const totals: number[] = [];
    while (state.nextStepAt !== null) {
      state = advance(order, state, state.nextStepAt);
      const view = toView(order, state, 0);
      expect(view.totalKopecks).toBe(summarize(view.items).pricedTotalKopecks);
      totals.push(view.processedCount);
    }
    expect(totals).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 9]);
    expect(state.stage).toBe('approval');
  });

  it('сама не принимает решение за покупателя и не считает заказ оплаченным', () => {
    const waiting = advance(order, start(), HOUR);
    expect(waiting.stage).toBe('approval');

    const confirm = { type: 'confirm', version: waiting.version } as const;
    const confirmed = execute(order, waiting, confirm, HOUR);
    const later = advance(order, confirmed, 2 * HOUR);
    expect(later).toMatchObject({ stage: 'confirmed', paymentStatus: 'unpaid' });
  });

  it('после оплаты отгружает партиями по срокам', () => {
    const paid = execute(order, stateAtStage(order, 'confirmed'), { type: 'pay' }, 0);
    const first = advance(order, paid, paid.nextStepAt!);
    expect(first).toMatchObject({ stage: 'shipping', shippedIds: [1, 2, 3, 4, 5, 6, 7] });

    const second = advance(order, first, first.nextStepAt!);
    expect(second).toMatchObject({ stage: 'shipped', nextStepAt: null });
    expect(second.shippedIds).toHaveLength(9);
  });

  it('если покупатель ждёт, подбор продолжается и снова приходит к вопросу', () => {
    const asked = stateAtStage(order, 'approval');
    const command = { type: 'keep_waiting', version: asked.version } as const;
    const waiting = execute(order, asked, command, 0);
    expect(waiting).toMatchObject({ stage: 'matching', keepWaiting: true });
    expect(advance(order, waiting, HOUR)).toMatchObject({ stage: 'approval', keepWaiting: false });
  });

  it('на паузе ничего не меняется', () => {
    const paused = execute(order, start(), { type: 'pause' }, 0);
    expect(advance(order, paused, HOUR)).toBe(paused);
    expect(execute(order, paused, { type: 'resume' }, HOUR).nextStepAt).toBeGreaterThan(HOUR);
  });
});

describe('запреты', () => {
  it('нельзя подтвердить устаревший состав', () => {
    const state = stateAtStage(order, 'approval', 7);
    expect(() => execute(order, state, { type: 'confirm', version: 6 }, 0)).toThrow(
      expect.objectContaining({ code: 'conflict' }),
    );
  });

  it('нельзя оплатить неоформленный или уже оплаченный заказ', () => {
    for (const stage of STAGES.filter((item) => item !== 'confirmed')) {
      expect(() => execute(order, stateAtStage(order, stage), { type: 'pay' }, 0)).toThrow(
        CommandError,
      );
    }
  });
});

describe('что видит покупатель', () => {
  it('счёт доступен, только когда его сумма совпадает с суммой на экране', () => {
    let state = start();
    while (state.nextStepAt !== null) {
      const view = toView(order, state, 0);
      if (view.invoice) expect(view.totalKopecks).toBe(13_178_600);
      else expect(view.totalKopecks).toBeLessThan(13_178_600);
      state = advance(order, state, state.nextStepAt);
    }
    for (const stage of STAGES.filter((item) => item !== 'received')) {
      const view = toView(order, stateAtStage(order, stage), 0);
      expect(view.invoice).not.toBeNull();
      expect(view.totalKopecks).toBe(13_178_600);
    }
  });

  it('неподобранная позиция не попадает в оформленный заказ', () => {
    const view = toView(order, stateAtStage(order, 'confirmed'), 0);
    const summary = summarize(view.items);
    expect(summary.pending).toHaveLength(0);
    expect(summary.excluded.map((item) => item.id)).toEqual([10]);
  });

  it('браузер продолжает ровно с того места, где пропал сервер', () => {
    const state = advance(order, start(1000), 6000);
    expect(toState(toView(order, state, 6000), 6000)).toEqual(state);
  });
});
