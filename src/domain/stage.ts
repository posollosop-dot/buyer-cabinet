import type { Order, OrderItem, PaymentStatus } from './order';

/**
 * Этап обработки. Оплата сюда не входит: это отдельное поле paymentStatus.
 * Две оси связаны в одном месте: отгрузка начинается только после оплаты.
 */
export const STAGES = [
  'received',
  'matching',
  'approval',
  'confirmed',
  'shipping',
  'shipped',
] as const;

export type Stage = (typeof STAGES)[number];

/** Состояние из учебных данных: 9 из 10 подобраны, счёт не оплачен. */
export const DEFAULT_STAGE: Stage = 'matching';

export const TRANSITIONS: Record<Stage, readonly Stage[]> = {
  received: ['matching'],
  // Всё нашлось или часть найти не удалось: в обоих случаях состав подтверждает покупатель.
  matching: ['approval'],
  // Покупатель оформляет заказ или просит продолжить подбор.
  approval: ['confirmed', 'matching'],
  // Переход происходит, когда поступила оплата.
  confirmed: ['shipping'],
  shipping: ['shipped'],
  shipped: [],
};

export function canMove(from: Stage, to: Stage): boolean {
  return TRANSITIONS[from].includes(to);
}

export function isStage(value: string | null): value is Stage {
  return STAGES.some((stage) => stage === value);
}

/** Шаги, которые видит покупатель. */
export const STEPS = [
  { title: 'Заявка принята', hint: 'Список товаров у нас' },
  { title: 'Подбор товаров', hint: 'Ищем каждую позицию у поставщиков' },
  { title: 'Ваше решение', hint: 'Вы подтверждаете состав и сумму' },
  { title: 'Заказ оформлен', hint: 'Состав и сумма больше не меняются' },
  { title: 'Отгрузка', hint: 'Начинается после оплаты счёта' },
] as const;

export type StepState = 'done' | 'current' | 'upcoming';

const CURRENT_STEP: Record<Stage, number> = {
  received: 0,
  matching: 1,
  approval: 2,
  confirmed: 3,
  shipping: 4,
  shipped: STEPS.length, // все шаги пройдены
};

export function stepState(stage: Stage, stepIndex: number): StepState {
  const current = CURRENT_STEP[stage];
  if (stepIndex < current) return 'done';
  return stepIndex === current ? 'current' : 'upcoming';
}

export interface OrderView extends Order {
  stage: Stage;
}

/**
 * Показывает исходную заявку на выбранном этапе.
 * Меняются только статусы: цены, количества и сумма всегда из order.json,
 * поэтому итог на экране совпадает с приложенным PDF-счётом.
 */
export function orderAtStage(order: Order, stage: Stage): OrderView {
  if (stage === 'received') {
    return {
      ...order,
      stage,
      processedCount: 0,
      totalKopecks: 0,
      invoice: null,
      items: order.items.map(withoutOffer),
    };
  }
  if (stage === 'matching' || stage === 'approval') return { ...order, stage };

  const paymentStatus: PaymentStatus = stage === 'confirmed' ? 'unpaid' : 'paid';
  return {
    ...order,
    stage,
    paymentStatus,
    items: order.items.map((item) =>
      item.status === 'pending' ? { ...item, status: 'excluded' } : item,
    ),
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
    status: 'pending',
  };
}
