import { STAGE_TITLE } from '../domain/copy';
import { STAGES, type Stage } from '../domain/stage';

interface Props {
  stage: Stage;
  onChange: (stage: Stage) => void;
}

/** Служебная панель для проверки прототипа. В настоящем кабинете её не будет. */
export function DemoBar({ stage, onChange }: Props) {
  return (
    <aside className="demo" aria-label="Демонстрация состояний">
      <div className="demo__inner">
        <span className="demo__label">Демо: этап заявки</span>
        <div className="demo__buttons">
          {STAGES.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={item === stage}
              onClick={() => onChange(item)}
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
          onChange={(event) => onChange(event.target.value as Stage)}
        >
          {STAGES.map((item) => (
            <option key={item} value={item}>
              {STAGE_TITLE[item]}
            </option>
          ))}
        </select>
      </div>
    </aside>
  );
}
