const NBSP = '\u00a0';

const whole = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
const withKopecks = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 13178600 → «131 786 ₽». Копейки показываем, только если они есть. */
export function formatMoney(kopecks: number): string {
  const format = kopecks % 100 === 0 ? whole : withKopecks;
  return `${format.format(kopecks / 100)}${NBSP}₽`;
}

/** Русское склонение: plural(9, 'позиция', 'позиции', 'позиций') → «позиций». */
export function plural(count: number, one: string, few: string, many: string): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export function countPositions(count: number): string {
  return `${count}${NBSP}${plural(count, 'позиция', 'позиции', 'позиций')}`;
}

export function formatQuantity(quantity: number, unit: string): string {
  return `${whole.format(quantity)}${NBSP}${unit}`;
}

/** Ставит тире в диапазон и не даёт сроку «2–3 рабочих дня» разорваться при переносе. */
export function formatEta(eta: string): string {
  return eta
    .replace(/(\d)-(\d)/g, '$1–$2')
    .replace(/(\d) (рабочих) (дня|дней)/g, `$1${NBSP}$2${NBSP}$3`);
}

/** Не даёт размеру «3000 мм» разорваться при переносе. Сам текст названия не меняется. */
export function formatProductName(name: string): string {
  return name.replace(/(\d) (мм|м)(?=$|[\s,])/g, `$1${NBSP}$2`);
}
