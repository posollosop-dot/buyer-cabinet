import { useEffect, useRef } from 'react';
import source from './data/order.json';
import { DemoBar } from './components/DemoBar';
import { History } from './components/History';
import { InvoicePanel } from './components/InvoicePanel';
import { ItemsTable } from './components/ItemsTable';
import { PayerDetails } from './components/PayerDetails';
import { StatusHeader } from './components/StatusHeader';
import { TotalPanel } from './components/TotalPanel';
import { STAGE_TITLE, stageCopy } from './domain/copy';
import type { Decision } from './domain/engine';
import { summarize, type Order } from './domain/order';
import { useOrder } from './useOrder';

export function App() {
  const { order, connection, busy, notice, send } = useOrder(source as Order);
  const statusRef = useRef<HTMLHeadingElement>(null);

  const { stage, keepWaiting, shippedIds, running } = order;
  const summary = summarize(order.items, shippedIds);
  const copy = stageCopy({ stage, summary, keepWaiting, hasInvoice: order.invoice !== null });

  useEffect(() => {
    document.title = `${STAGE_TITLE[stage]} — заявка № ${order.number}`;
  }, [stage, order.number]);

  const decide = async (decision: Decision) => {
    const accepted = await send({ type: decision, version: order.version });
    // Нажатая кнопка исчезает, поэтому фокус переносим на новый статус.
    if (accepted) statusRef.current?.focus();
  };

  return (
    <>
      <DemoBar order={order} connection={connection} busy={busy} onCommand={send} />
      <StatusHeader
        order={order}
        summary={summary}
        copy={copy}
        statusRef={statusRef}
        busy={busy}
        notice={notice}
        onConfirm={() => decide('confirm')}
        onKeepWaiting={() => decide('keep_waiting')}
        onPay={async () => {
          if (await send({ type: 'pay' })) statusRef.current?.focus();
        }}
      />
      <main className="page">
        <div className="money">
          <TotalPanel stage={stage} summary={summary} />
          <InvoicePanel order={order} summary={summary} copy={copy} />
        </div>
        <ItemsTable
          stage={stage}
          items={order.items}
          summary={summary}
          shippedIds={shippedIds}
          isLive={running}
        />
        <History entries={order.history} />
        <PayerDetails payer={order.payer} invoice={order.invoice} />
      </main>
    </>
  );
}
