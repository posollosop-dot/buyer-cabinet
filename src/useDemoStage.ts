import { useState } from 'react';
import { DEFAULT_STAGE, isStage, type Stage } from './domain/stage';

const PARAM = 'stage';

function readStage(): Stage {
  const value = new URLSearchParams(window.location.search).get(PARAM);
  return isStage(value) ? value : DEFAULT_STAGE;
}

/** Этап хранится в адресе (?stage=approval): ссылку на состояние можно отправить. */
export function useDemoStage(): [Stage, (next: Stage) => void] {
  const [stage, setStage] = useState(readStage);

  const changeStage = (next: Stage) => {
    const url = new URL(window.location.href);
    url.searchParams.set(PARAM, next);
    window.history.replaceState(null, '', url);
    setStage(next);
  };

  return [stage, changeStage];
}
