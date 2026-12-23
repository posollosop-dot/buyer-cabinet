import type { Invoice } from '../domain/order';

interface Props {
  invoice: Invoice;
  tone: 'primary' | 'secondary';
}

/** Обычная ссылка с download: работает без JS-обработчиков и открывается в новой вкладке. */
export function InvoiceDownload({ invoice, tone }: Props) {
  // В JSON путь от корня домена, а сайт может лежать в подпапке.
  const href = import.meta.env.BASE_URL + invoice.url.replace(/^\//, '');

  return (
    <a className={`button button--${tone}`} href={href} download={`Счёт ${invoice.number}.pdf`}>
      <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
        <path d="M10 3v9m0 0 4-4m-4 4L6 8M4 16h12" fill="none" stroke="currentColor" strokeWidth="2" />
      </svg>
      Скачать счёт, PDF
    </a>
  );
}
