import { describe, expect, it } from 'vitest';
import source from '../data/order.json';
import { countPositions, formatEta, formatMoney, formatProductName } from './format';
import { isPriced, summarize, type Order } from './order';
import { canMove, orderAtStage, STAGES, stepState, STEPS } from './stage';

const order = source as Order;

describe('учебная заявка', () => {
  it('сумма каждой строки равна цене, умноженной на количество', () => {
    for (const item of order.items.filter(isPriced)) {
      expect(item.lineTotalKopecks).toBe(item.unitPriceKopecks * item.quantity);
    }
  });

  it('итог по 9 позициям равен 131 786 ₽ и совпадает с order.json', () => {
    const summary = summarize(order.items);
    expect(summary.pricedCount).toBe(order.processedCount);
    expect(summary.pricedTotalKopecks).toBe(order.totalKopecks);
    expect(formatMoney(summary.pricedTotalKopecks)).toBe('131\u00a0786\u00a0₽');
  });

  it('позиция без предложения не получает цену 0', () => {
    const { pending } = summarize(order.items);
    expect(pending.map((item) => item.id)).toEqual([10]);
    expect(pending[0].unitPriceKopecks).toBeNull();
  });
});

describe('этапы', () => {
  it.each(STAGES.filter((stage) => stage !== 'received'))(
    'на этапе %s сумма совпадает с суммой PDF-счёта',
    (stage) => {
      const view = orderAtStage(order, stage);
      expect(view.invoice).not.toBeNull();
      expect(summarize(view.items).pricedTotalKopecks).toBe(13_178_600);
    },
  );

  it('у принятой заявки нет ни цен, ни счёта', () => {
    const view = orderAtStage(order, 'received');
    expect(view.invoice).toBeNull();
    expect(summarize(view.items).pricedCount).toBe(0);
  });

  it('неподобранная позиция не попадает в оформленный заказ', () => {
    const summary = summarize(orderAtStage(order, 'confirmed').items);
    expect(summary.pending).toHaveLength(0);
    expect(summary.excluded.map((item) => item.id)).toEqual([10]);
  });

  it('оплата нужна до отгрузки', () => {
    expect(orderAtStage(order, 'confirmed').paymentStatus).toBe('unpaid');
    expect(orderAtStage(order, 'shipping').paymentStatus).toBe('paid');
  });

  it('оформить заказ можно только из согласования', () => {
    expect(STAGES.filter((stage) => canMove(stage, 'confirmed'))).toEqual(['approval']);
  });

  it('после отгрузки пройдены все шаги', () => {
    expect(STEPS.every((_, index) => stepState('shipped', index) === 'done')).toBe(true);
  });
});

describe('форматирование', () => {
  it('склоняет позиции', () => {
    expect([1, 2, 5, 11, 21].map(countPositions)).toEqual([
      '1\u00a0позиция', '2\u00a0позиции', '5\u00a0позиций', '11\u00a0позиций', '21\u00a0позиция',
    ]);
  });

  it('показывает копейки, только когда они есть', () => {
    expect(formatMoney(90_550)).toBe('905,50\u00a0₽');
    expect(formatMoney(90_500)).toBe('905\u00a0₽');
  });

  it('ставит тире в диапазоне дней и не разрывает срок', () => {
    expect(formatEta('2-3 рабочих дня после оплаты')).toBe(
      '2–3\u00a0рабочих\u00a0дня после оплаты',
    );
  });

  it('не разрывает размер в названии товара', () => {
    expect(formatProductName('Труба DN110, 3000 мм')).toBe('Труба DN110, 3000\u00a0мм');
    expect(formatProductName('Труба SN4 Ду110, 3 м')).toBe('Труба SN4 Ду110, 3\u00a0м');
  });
});
