/** Типы учебной заявки и расчёты по ней. Деньги всегда в целых копейках. */

export type SourceItemStatus = 'matched' | 'pending';

/** excluded появляется, когда покупатель решил оформить заказ без этой позиции. */
export type ItemStatus = SourceItemStatus | 'excluded';

export interface OrderItem {
  id: number;
  clientName: string;
  supplierName: string | null;
  supplierSku: string | null;
  quantity: number;
  unit: string;
  unitPriceKopecks: number | null;
  lineTotalKopecks: number | null;
  shippingEta: string | null;
  status: ItemStatus;
}

export type PaymentStatus = 'unpaid' | 'paid';

export interface Payer {
  name: string;
  inn: string;
  kpp: string;
  address: string;
  email: string;
  isFictional: boolean;
  note: string;
}

export interface Invoice {
  number: string;
  filename: string;
  url: string;
  isTraining: boolean;
  note: string;
}

/** Форма order.json: так ответ выглядел бы и у настоящего API. */
export interface Order {
  number: string;
  paymentStatus: PaymentStatus;
  processedCount: number;
  totalCount: number;
  currency: string;
  totalKopecks: number;
  payer: Payer;
  invoice: Invoice | null;
  items: OrderItem[];
}

export type PricedItem = OrderItem & {
  supplierName: string;
  unitPriceKopecks: number;
  lineTotalKopecks: number;
};

/** Есть предложение с ценой. Строка без цены никогда не считается нулём. */
export function isPriced(item: OrderItem): item is PricedItem {
  return (
    item.status === 'matched' &&
    item.supplierName !== null &&
    item.unitPriceKopecks !== null &&
    item.lineTotalKopecks !== null
  );
}

export interface EtaGroup {
  eta: string;
  count: number;
}

export interface OrderSummary {
  totalCount: number;
  pricedCount: number;
  /** Сумма только по строкам, у которых есть цена. */
  pricedTotalKopecks: number;
  pending: OrderItem[];
  excluded: OrderItem[];
  shippedCount: number;
  /** Сроки по товарам, которые ещё не отгружены. */
  etaGroups: EtaGroup[];
}

export function summarize(items: OrderItem[], shippedIds: number[] = []): OrderSummary {
  const priced = items.filter(isPriced);
  const waiting = priced.filter((item) => !shippedIds.includes(item.id));
  const etaCounts = new Map<string, number>();
  for (const { shippingEta } of waiting) {
    if (shippingEta) etaCounts.set(shippingEta, (etaCounts.get(shippingEta) ?? 0) + 1);
  }

  return {
    totalCount: items.length,
    pricedCount: priced.length,
    pricedTotalKopecks: priced.reduce((sum, item) => sum + item.lineTotalKopecks, 0),
    pending: items.filter((item) => item.status === 'pending'),
    excluded: items.filter((item) => item.status === 'excluded'),
    shippedCount: priced.length - waiting.length,
    etaGroups: [...etaCounts].map(([eta, count]) => ({ eta, count })),
  };
}
