import type { OrderSummary } from '../domain/order';
import { STEPS, stepState, type Stage, type StepState } from '../domain/stage';

const STATE_LABEL: Record<StepState, string> = {
  done: 'пройдено',
  current: 'сейчас',
  upcoming: 'впереди',
};

interface Props {
  stage: Stage;
  summary: OrderSummary;
}

/** Путь заявки в виде трубы из пяти секций. */
export function Stepper({ stage, summary }: Props) {
  return (
    <ol className="stepper" aria-label="Этапы заявки">
      {STEPS.map((step, index) => {
        const state = stepState(stage, index);
        const showPositions = stage === 'matching' && state === 'current';
        return (
          <li
            key={step.title}
            className={`step step--${state}`}
            aria-current={state === 'current' ? 'step' : undefined}
          >
            <span className="step__pipe" aria-hidden="true">
              {showPositions &&
                Array.from({ length: summary.totalCount }, (_, i) => (
                  <i key={i} className={i < summary.pricedCount ? 'is-filled' : undefined} />
                ))}
            </span>
            <span className="step__text">
              <span className="step__title">{step.title}</span>
              <span className="visually-hidden">, {STATE_LABEL[state]}. </span>
              <span className="step__hint">
                {showPositions
                  ? `Подобрано ${summary.pricedCount} из ${summary.totalCount}`
                  : step.hint}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
