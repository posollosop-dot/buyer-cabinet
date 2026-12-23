import { STAGE_TITLE } from '../domain/copy';
import type { DemoCommand, OrderView } from '../domain/engine';
import { STAGES, type Stage } from '../domain/stage';
import type { Connection } from '../useOrder';

const CONNECTION_TEXT: Record<Connection, string> = {
  server: 'Сервер подключён, заявка хранится в базе',
  connecting: 'Сервер просыпается, это до минуты. Пока всё работает в браузере',
  ready: 'Сервер проснулся. Обновите страницу, чтобы перейти на него',
  browser: 'Работает в браузере, без сервера',
  lost: 'Сервер недоступен, продолжаем в браузере',
};

interface Props {
  order: OrderView;
  connection: Connection;
  busy: boolean;
  onCommand: (command: DemoCommand) => void;
}

/**
 * Служебная панель: заменяет сотрудников компании и банк.
 * В настоящем кабинете её не будет.
 */
export function DemoBar({ order, connection, busy, onCommand }: Props) {
  const { stage, running, history } = order;
  const moves = stage === 'received' || stage === 'matching' || stage === 'shipping';
  const showStage = (next: Stage) => onCommand({ type: 'show', stage: next });

  return (
    <aside className="demo" aria-label="Управление демонстрацией">
      <div className="demo__inner">
        <div className="demo__row">
          <button
            type="button"
            className="demo__play"
            disabled={busy}
            onClick={() => onCommand({ type: 'start' })}
          >
            {history.length > 0 ? 'Запустить сначала' : 'Запустить заявку'}
          </button>
          {moves && history.length > 0 && (
            <button
              type="button"
              className="demo__action"
              disabled={busy}
              onClick={() => onCommand({ type: running ? 'pause' : 'resume' })}
            >
              {running ? 'Пауза' : 'Продолжить'}
            </button>
          )}
          {stage === 'confirmed' && (
            <button
              type="button"
              className="demo__action demo__action--pay"
              disabled={busy}
              onClick={() => onCommand({ type: 'pay' })}
            >
              Имитировать оплату
            </button>
          )}
          <span className="demo__hint">{hint(order)}</span>
          <span className={`demo__connection demo__connection--${connection}`}>
            {CONNECTION_TEXT[connection]}
          </span>
        </div>

        <div className="demo__row">
          <span className="demo__label">Или сразу этап</span>
          <div className="demo__buttons">
            {STAGES.map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={item === stage}
                onClick={() => showStage(item)}
              >
                {STAGE_TITLE[item]}
              </button>
            ))}
          </div>
          {/* На телефоне шесть кнопок не помещаются, поэтому там обычный список. */}
          <select
            className="demo__select"
            aria-label="Этап заявки"
            value={stage}
            onChange={(event) => showStage(event.target.value as Stage)}
          >
            {STAGES.map((item) => (
              <option key={item} value={item}>
                {STAGE_TITLE[item]}
              </option>
            ))}
          </select>
        </div>
      </div>
    </aside>
  );
}

function hint({ stage, running, history }: OrderView): string {
  if (stage === 'approval') return 'Ждём решения покупателя: кнопки ниже';
  if (stage === 'confirmed') return 'Ждём оплату';
  if (stage === 'shipped') return 'Путь заявки пройден';
  if (running) return 'Заявка движется';
  return history.length > 0 ? 'Остановлено' : 'Пройдёт весь путь, время ускорено';
}
