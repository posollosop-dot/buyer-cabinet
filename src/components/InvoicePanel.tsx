import { nameItems, type StageCopy } from '../domain/copy';
import { countPositions, formatMoney } from '../domain/format';
import type { OrderSummary } from '../domain/order';
import type { OrderView } from '../domain/engine';
import { InvoiceDownload } from './InvoiceDownload';

interface Props {
  order: OrderView;
  summary: OrderSummary;
  copy: StageCopy;
}

/** Оплата живёт здесь, отдельно от этапов обработки. */
export function InvoicePanel({ order, summary, copy }: Props) {
  const { invoice, stage, paymentStatus } = order;
  const tone = paymentStatus === 'paid' ? 'done' : stage === 'confirmed' ? 'due' : 'idle';
  const notIncluded = [...summary.pending, ...summary.excluded];

  return (
    <section className="invoice" aria-labelledby="invoice-title">
      <h2 id="invoice-title">Счёт и оплата</h2>
      <p className={`invoice__payment invoice__payment--${tone}`}>{copy.payment}</p>
      <p>{copy.paymentText}</p>

      {invoice && (
        <div className="invoice__file">
          <p className="invoice__number">Счёт {invoice.number}</p>
          <p>
            {countPositions(summary.pricedCount)} на {formatMoney(summary.pricedTotalKopecks)}.
            {notIncluded.length > 0 && ` Не входит в счёт: ${nameItems(notIncluded)}.`}
          </p>
          <InvoiceDownload invoice={invoice} tone={stage === 'confirmed' ? 'secondary' : 'primary'} />
          {invoice.isTraining && <p className="note">{invoice.note}</p>}
        </div>
      )}
    </section>
  );
}
