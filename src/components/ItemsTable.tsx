import {
  countPositions,
  formatEta,
  formatMoney,
  formatProductName,
  formatQuantity,
} from '../domain/format';
import { isPriced, type OrderItem, type OrderSummary } from '../domain/order';
import type { Stage } from '../domain/stage';

interface Props {
  stage: Stage;
  items: OrderItem[];
  summary: OrderSummary;
  shippedIds: number[];
  /** Подсвечивать строки, которые меняются на глазах. */
  isLive: boolean;
}

/*
 * Явные role нужны из-за телефона: там строки превращаются в блоки через CSS,
 * и без role браузер перестаёт считать разметку таблицей.
 */
export function ItemsTable({ stage, items, summary, shippedIds, isLive }: Props) {
  const hasOffers = stage !== 'received';
  const tableClass = [!hasOffers && 'is-request-only', isLive && 'is-live'].filter(Boolean).join(' ');

  return (
    <section className="items" aria-labelledby="items-title">
      <div className="items__head">
        <h2 id="items-title">{hasOffers ? 'Что вы просили и что мы подобрали' : 'Ваш список'}</h2>
        {hasOffers && (
          <p>
            Поставщики называют товары по-своему: Ду110 и DN110 — один и тот же диаметр,
            3{'\u00a0'}м — это 3000{'\u00a0'}мм.
          </p>
        )}
      </div>

      <table role="table" className={tableClass || undefined}>
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader" scope="col">№</th>
            <th role="columnheader" scope="col">Вы просили</th>
            {hasOffers && <th role="columnheader" scope="col">Мы подобрали</th>}
            <th role="columnheader" scope="col" className="num">Кол-во</th>
            {hasOffers && (
              <>
                <th role="columnheader" scope="col" className="num">Цена</th>
                <th role="columnheader" scope="col" className="num">Сумма</th>
                <th role="columnheader" scope="col">Отгрузка</th>
              </>
            )}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {items.map((item) => (
            <ItemRow
              // Новый ключ пересоздаёт строку, и подсветка изменения проигрывается заново.
              key={`${item.id}-${item.status}-${shippedIds.includes(item.id)}`}
              item={item}
              stage={stage}
              hasOffers={hasOffers}
              isShipped={shippedIds.includes(item.id)}
            />
          ))}
        </tbody>
        {summary.pricedCount > 0 && (
          <tfoot role="rowgroup">
            <tr role="row">
              <td role="cell" className="foot-label" colSpan={5}>
                {summary.pending.length > 0 ? 'Предварительный итог' : 'Итог заказа'}:{' '}
                {countPositions(summary.pricedCount)}
              </td>
              <td role="cell" className="foot-sum num">
                {formatMoney(summary.pricedTotalKopecks)}
              </td>
              <td role="cell" className="foot-note">
                {summary.pending.length > 0 && 'Может измениться'}
              </td>
            </tr>
          </tfoot>
        )}
      </table>
    </section>
  );
}

interface RowProps {
  item: OrderItem;
  stage: Stage;
  hasOffers: boolean;
  isShipped: boolean;
}

function ItemRow({ item, stage, hasOffers, isShipped }: RowProps) {
  const requested = (
    <>
      <td role="cell" className="cell-id">{item.id}</td>
      <td role="cell" className="cell-client" data-label="Вы просили">
        {formatProductName(item.clientName)}
      </td>
    </>
  );
  const quantity = (
    <td role="cell" className="cell-quantity num" data-label="Кол-во">
      {formatQuantity(item.quantity, item.unit)}
    </td>
  );

  if (!hasOffers) {
    return (
      <tr role="row">
        {requested}
        {quantity}
      </tr>
    );
  }

  if (!isPriced(item)) {
    const text = missingOffer(item, stage);
    return (
      <tr role="row" className={`row-${item.status}`}>
        {requested}
        <td role="cell" className="cell-supplier" data-label="Мы подобрали">
          <span className="cell-supplier__state">{text.title}</span>
          <span className="cell-supplier__sku">{text.description}</span>
        </td>
        {quantity}
        <td role="cell" className="cell-missing" colSpan={3}>{text.price}</td>
      </tr>
    );
  }

  return (
    <tr role="row" className="row-matched">
      {requested}
      <td role="cell" className="cell-supplier" data-label="Мы подобрали">
        {formatProductName(item.supplierName)}
        <span className="cell-supplier__sku">Артикул {item.supplierSku}</span>
      </td>
      {quantity}
      <td role="cell" className="cell-price num" data-label="Цена">
        {formatMoney(item.unitPriceKopecks)}
      </td>
      <td role="cell" className="cell-sum num" data-label="Сумма">
        {formatMoney(item.lineTotalKopecks)}
      </td>
      <td role="cell" className="cell-eta" data-label="Отгрузка">
        {isShipped
          ? 'Отгружено'
          : item.shippingEta
            ? formatEta(item.shippingEta)
            : 'Срок уточняем'}
      </td>
    </tr>
  );
}

function missingOffer(item: OrderItem, stage: Stage) {
  if (item.status === 'excluded') {
    return {
      title: 'Не вошло в заказ',
      description: 'Вы оформили заказ без этой позиции',
      price: 'Не входит в счёт и сумму заказа',
    };
  }
  if (stage === 'approval') {
    return {
      title: 'Пока не нашли',
      description: 'Решите, ждать ли эту позицию',
      price: 'Цена и срок неизвестны, в итог не входит',
    };
  }
  return {
    title: 'Ещё подбираем',
    description: 'Предложение появится здесь',
    price: 'Цена и срок появятся после подбора, в итог пока не входит',
  };
}
