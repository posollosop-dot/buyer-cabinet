import type { RefObject } from 'react';
import { STAGE_TITLE, type StageCopy } from '../domain/copy';
import type { OrderView } from '../domain/engine';
import { countPositions, formatMoney } from '../domain/format';
import type { OrderSummary } from '../domain/order';
import { InvoiceDownload } from './InvoiceDownload';
import { Stepper } from './Stepper';

interface Props {
  order: OrderView;
  summary: OrderSummary;
  copy: StageCopy;
  statusRef: RefObject<HTMLHeadingElement | null>;
  busy: boolean;
  notice: string | null;
  onConfirm: () => void;
  onKeepWaiting: () => void;
  onPay: () => void;
}

/** Первый экран: что происходит, что нужно от покупателя, что будет дальше. */
export function StatusHeader({
  order,
  summary,
  copy,
  statusRef,
  busy,
  notice,
  onConfirm,
  onKeepWaiting,
  onPay,
}: Props) {
  const { stage, invoice } = order;
  const needsAction = stage === 'approval' || stage === 'confirmed';

  return (
    <header className="status">
      <div className="status__inner">
        <div className="status__order">
          <h1>Заявка № {order.number}</h1>
          <span>{order.payer.name}</span>
        </div>

        <p className="visually-hidden" role="status">Статус заявки: {STAGE_TITLE[stage]}</p>

        <div className="status__main">
          <div className="status__now">
            <h2 ref={statusRef} tabIndex={-1}>
              {STAGE_TITLE[stage]}
            </h2>
            <p>{copy.now}</p>
          </div>

          <div className={needsAction ? 'action action--needed' : 'action'}>
            <p className="action__label">Что нужно от вас</p>
            <p className="action__title">{copy.action}</p>
            <p>{copy.actionText}</p>
            {notice && <p className="action__notice" role="alert">{notice}</p>}
            {stage === 'approval' && (
              <div className="action__buttons">
                <button type="button" className="button button--accent" disabled={busy} onClick={onConfirm}>
                  Оформить {countPositions(summary.pricedCount)} на{' '}
                  {formatMoney(summary.pricedTotalKopecks)}
                </button>
                {summary.pending.length > 0 && (
                  <button type="button" className="button button--secondary" disabled={busy} onClick={onKeepWaiting}>
                    Подождать, пока найдёте
                  </button>
                )}
              </div>
            )}
            {stage === 'confirmed' && invoice && (
              <div className="action__buttons">
                <InvoiceDownload invoice={invoice} tone="primary" />
                {/* Только для демо: в жизни об оплате сообщит банк. */}
                <button type="button" className="button button--demo" disabled={busy} onClick={onPay}>
                  Имитировать оплату
                </button>
              </div>
            )}
            <p className="action__next">
              <strong>Дальше:</strong> {copy.next}
            </p>
          </div>
        </div>

        <Stepper stage={stage} summary={summary} />
      </div>
    </header>
  );
}
