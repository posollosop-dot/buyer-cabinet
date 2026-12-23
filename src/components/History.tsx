import { useState } from 'react';
import type { HistoryEntry } from '../domain/engine';

const SHORT_LENGTH = 5;
const time = new Intl.DateTimeFormat('ru-RU', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

/** Что происходило с заявкой, новое сверху. Для готовых этапов демо истории нет. */
export function History({ entries }: { entries: HistoryEntry[] }) {
  const [expanded, setExpanded] = useState(false);
  if (entries.length === 0) return null;

  const newestFirst = entries.map((entry, index) => ({ ...entry, index })).reverse();
  const visible = expanded ? newestFirst : newestFirst.slice(0, SHORT_LENGTH);

  return (
    <section className="history" aria-labelledby="history-title">
      <h2 id="history-title">История заявки</h2>
      <div>
        <ol>
          {visible.map((entry) => (
            <li key={entry.index}>
              <time dateTime={new Date(entry.at).toISOString()}>{time.format(entry.at)}</time>
              <span>{entry.text}</span>
            </li>
          ))}
        </ol>
        {entries.length > SHORT_LENGTH && (
          <button
            type="button"
            className="link"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? 'Свернуть' : `Показать все события: ${entries.length}`}
          </button>
        )}
      </div>
    </section>
  );
}
