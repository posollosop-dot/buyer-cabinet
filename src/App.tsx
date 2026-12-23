import { useEffect, useRef, useState } from 'react';
import source from './data/order.json';
import { DemoBar } from './components/DemoBar';
import { InvoicePanel } from './components/InvoicePanel';
import { ItemsTable } from './components/ItemsTable';
import { PayerDetails } from './components/PayerDetails';
import { StatusHeader } from './components/StatusHeader';
import { TotalPanel } from './components/TotalPanel';
import { STAGE_TITLE, stageCopy } from './domain/copy';
import { summarize, type Order } from './domain/order';
import { canMove, orderAtStage, type Stage } from './domain/stage';
import { useDemoStage } from './useDemoStage';

const order = source as Order;

export function App() {
  const [stage, setStage] = useDemoStage();
  const [keepWaiting, setKeepWaiting] = useState(false);
  const statusRef = useRef<HTMLHeadingElement>(null);

  const view = orderAtStage(order, stage);
  const summary = summarize(view.items);
  const copy = stageCopy(stage, summary, keepWaiting);

  useEffect(() => {
    document.title = `${STAGE_TITLE[stage]} — заявка № ${order.number}`;
  }, [stage]);

  const showStage = (next: Stage) => {
    setKeepWaiting(false);
    setStage(next);
  };

  /** Решение покупателя, в отличие от демо-панели, подчиняется правилам переходов. */
  const decide = (next: Stage) => {
    if (!canMove(stage, next)) return;
    setKeepWaiting(next === 'matching');
    setStage(next);
    // Нажатая кнопка исчезает, поэтому фокус переносим на новый статус.
    statusRef.current?.focus();
  };

  return (
    <>
      <DemoBar stage={stage} onChange={showStage} />
      <StatusHeader
        order={view}
        summary={summary}
        copy={copy}
        statusRef={statusRef}
        onConfirm={() => decide('confirmed')}
        onKeepWaiting={() => decide('matching')}
      />
      <main className="page">
        <div className="money">
          <TotalPanel stage={stage} summary={summary} />
          <InvoicePanel order={view} summary={summary} copy={copy} />
        </div>
        <ItemsTable stage={stage} items={view.items} summary={summary} />
        <PayerDetails payer={view.payer} invoice={view.invoice} />
      </main>
    </>
  );
}
