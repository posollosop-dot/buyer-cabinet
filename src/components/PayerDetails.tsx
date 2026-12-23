import type { Invoice, Payer } from '../domain/order';

interface Props {
  payer: Payer;
  invoice: Invoice | null;
}

export function PayerDetails({ payer, invoice }: Props) {
  return (
    <section className="payer" aria-labelledby="payer-title">
      <div>
        <h2 id="payer-title">Покупатель и плательщик</h2>
        <p>{invoice ? 'Эти реквизиты указаны в счёте.' : 'Эти реквизиты мы укажем в счёте.'}</p>
        {payer.isFictional && <p className="note">{payer.note}</p>}
      </div>
      <dl>
        <div><dt>Организация</dt><dd>{payer.name}</dd></div>
        <div><dt>ИНН</dt><dd>{payer.inn}</dd></div>
        <div><dt>КПП</dt><dd>{payer.kpp}</dd></div>
        <div><dt>Адрес</dt><dd>{payer.address}</dd></div>
        <div><dt>Эл. почта</dt><dd>{payer.email}</dd></div>
      </dl>
    </section>
  );
}
