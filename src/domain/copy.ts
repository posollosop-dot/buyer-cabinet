import type { OrderItem, OrderSummary } from './order';
import type { Stage } from './stage';
import { countPositions, formatMoney } from './format';

/** Короткие названия статусов: в шапке, во вкладке браузера и в демо-переключателе. */
export const STAGE_TITLE: Record<Stage, string> = {
  received: 'Заявка принята',
  matching: 'Подбираем товары',
  approval: 'Нужно ваше решение',
  confirmed: 'Заказ оформлен',
  shipping: 'Готовим к отгрузке',
  shipped: 'Заказ отгружен',
};

export interface StageCopy {
  /** Что происходит сейчас. */
  now: string;
  /** Что требуется от покупателя. */
  action: string;
  actionText: string;
  /** Что будет дальше. */
  next: string;
  payment: string;
  paymentText: string;
}

/** Одну позицию называем по имени, несколько — числом. */
export function nameItems(items: OrderItem[]): string {
  return items.length === 1 ? `«${items[0].clientName}»` : countPositions(items.length);
}

interface CopyContext {
  stage: Stage;
  summary: OrderSummary;
  keepWaiting: boolean;
  hasInvoice: boolean;
}

export function stageCopy({ stage, summary, keepWaiting, hasInvoice }: CopyContext): StageCopy {
  const { totalCount, pricedCount, pricedTotalKopecks, pending, shippedCount } = summary;
  const total = formatMoney(pricedTotalKopecks);
  const missing = nameItems(pending);

  switch (stage) {
    case 'received':
      return {
        now: `Мы получили ваш список: ${countPositions(totalCount)}. Подбор ещё не начался.`,
        action: 'Ничего не требуется',
        actionText: 'Проверьте список ниже: по нему мы будем искать товары.',
        next: 'Найдём товары у поставщиков и покажем цены и сроки.',
        payment: 'Счёта пока нет',
        paymentText: 'Он появится, когда мы подберём товары.',
      };
    case 'matching':
      return {
        now: keepWaiting
          ? `Продолжаем искать ${missing}, как вы попросили. Остальные ${countPositions(pricedCount)} уже подобраны.`
          : pricedCount === 0
            ? `Начали искать товары у поставщиков. В заявке ${countPositions(totalCount)}.`
            : `Подобрали ${pricedCount} из ${countPositions(totalCount)}. Ещё ищем ${missing}.`,
        action: 'Ничего не требуется',
        actionText:
          pricedCount === 0
            ? 'Подобранные товары будут появляться в таблице ниже.'
            : 'Можно посмотреть, что мы уже подобрали.',
        next: 'Попросим вас подтвердить состав заказа и сумму.',
        payment: hasInvoice ? 'Не оплачен' : 'Счёта пока нет',
        paymentText: hasInvoice
          ? 'Оплачивать пока рано: состав заказа ещё может измениться.'
          : 'Он появится, когда мы проверим весь список.',
      };
    case 'approval':
      return {
        ...(pending.length > 0
          ? {
              now: `Подобрали ${pricedCount} из ${countPositions(totalCount)}. Найти ${missing} пока не удалось.`,
              action: `Оформить заказ без ${pending.length === 1 ? 'этой позиции' : 'этих позиций'}?`,
              actionText: 'Недостающее можно будет заказать позже отдельной заявкой.',
            }
          : {
              now: `Подобрали все товары: ${countPositions(totalCount)} на ${total}.`,
              action: 'Подтвердите состав заказа',
              actionText: 'Проверьте товары, количество и цены в таблице ниже.',
            }),
        next: 'Зафиксируем состав, и счёт можно будет оплатить.',
        payment: 'Не оплачен',
        paymentText: 'Оплачивать пока рано: сначала подтвердите состав заказа.',
      };
    case 'confirmed':
      return {
        now: `В заказе ${countPositions(pricedCount)} на ${total}. Состав и сумма больше не изменятся.`,
        action: 'Оплатите счёт',
        actionText: 'Скачайте счёт и оплатите его банковским переводом.',
        next: 'Когда поступит оплата, начнём готовить отгрузку.',
        payment: 'Ждёт оплаты',
        paymentText: 'Сроки отгрузки отсчитываются от дня оплаты.',
      };
    case 'shipping':
      return {
        now:
          shippedCount > 0
            ? `Отгрузили ${shippedCount} из ${countPositions(pricedCount)}. Собираем остальное.`
            : `Оплата ${total} получена. Собираем ${countPositions(pricedCount)}.`,
        action: 'Ничего не требуется',
        actionText: 'Срок отгрузки указан у каждой позиции.',
        next: 'Отгрузим товары и обновим статус на этой странице.',
        payment: 'Оплачен',
        paymentText: `Получили ${total}.`,
      };
    case 'shipped':
      return {
        now: `Отгрузили все товары из заказа: ${countPositions(pricedCount)}.`,
        action: 'Ничего не требуется',
        actionText: 'Счёт и состав заказа остаются на этой странице.',
        next: 'Работа по заявке завершена.',
        payment: 'Оплачен',
        paymentText: `Получили ${total}.`,
      };
  }
}
