import { countPositions, formatEta, formatMoney, formatQuantity } from '../domain/format';
import type { OrderSummary } from '../domain/order';
import type { Stage } from '../domain/stage';

interface Props {
  stage: Stage;
  summary: OrderSummary;
}

export function TotalPanel({ stage, summary }: Props) {
  const { pricedCount, totalCount, pricedTotalKopecks, pending, shippedCount, etaGroups } = summary;

  if (pricedCount === 0) {
    return (
      <section className="total" aria-labelledby="total-title">
        <h2 id="total-title">Стоимость</h2>
        <p className="total__empty">Пока не рассчитана</p>
        <p>Цены появятся, когда мы подберём товары.</p>
      </section>
    );
  }

  const isFinal = pending.length === 0;

  return (
    <section className="total" aria-labelledby="total-title">
      <h2 id="total-title">
        {isFinal
          ? `Итог заказа: ${countPositions(pricedCount)}`
          : `Предварительный итог: ${pricedCount} из ${countPositions(totalCount)}`}
      </h2>
      <p className="total__sum">{formatMoney(pricedTotalKopecks)}</p>

      {!isFinal && (
        <>
          <ul className="total__pending">
            {pending.length > 2 && (
              <li>
                <span>Ещё {countPositions(pending.length)}</span>
                <span>цены пока неизвестны</span>
              </li>
            )}
            {pending.length <= 2 && pending.map((item) => (
              <li key={item.id}>
                <span>
                  {item.clientName}, {formatQuantity(item.quantity, item.unit)}
                </span>
                <span>цена пока неизвестна</span>
              </li>
            ))}
          </ul>
          <p>
            Итог может измениться. {stage === 'approval' ? 'Если вы решите подождать, а' : 'Когда'}{' '}
            мы подберём {pending.length === 1 ? 'эту позицию, её' : 'эти позиции, их'} стоимость
            прибавится к сумме.
          </p>
        </>
      )}

      {stage === 'shipped' && <p>Все товары из этой суммы уже отгружены.</p>}

      {etaGroups.length > 0 && (
        <dl className="total__eta">
          {shippedCount > 0 && (
            <div>
              <dt>Отгружено: {countPositions(shippedCount)}</dt>
              <dd>уже в пути</dd>
            </div>
          )}
          {etaGroups.map(({ eta, count }) => (
            <div key={eta}>
              <dt>К отгрузке: {countPositions(count)}</dt>
              <dd>{formatEta(eta)}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
