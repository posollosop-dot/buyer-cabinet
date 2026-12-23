import { useCallback, useEffect, useRef, useState } from 'react';
import {
  API_URL,
  connectToServer,
  createBrowserClient,
  RejectedError,
  type OrderClient,
} from './api/client';
import { stateAtStage, toView, type Command, type OrderView } from './domain/engine';
import type { Order } from './domain/order';
import { isStage, type Stage } from './domain/stage';

/**
 * browser — сервера нет, connecting — просыпается, server — работаем с ним,
 * ready — проснулся, когда пользователь уже начал без него, lost — пропал по ходу дела.
 */
export type Connection = 'browser' | 'connecting' | 'server' | 'ready' | 'lost';

const STAGE_PARAM = 'stage';

function stageFromUrl(): Stage | undefined {
  const value = new URLSearchParams(window.location.search).get(STAGE_PARAM);
  return isStage(value) ? value : undefined;
}

/** В адресе остаётся только этап, выбранный вручную: ссылку на него можно отправить. */
function rememberInUrl(command: Command) {
  const url = new URL(window.location.href);
  if (command.type === 'show') url.searchParams.set(STAGE_PARAM, command.stage);
  else url.searchParams.delete(STAGE_PARAM);
  window.history.replaceState(null, '', url);
}

export function useOrder(source: Order) {
  const [order, setOrder] = useState<OrderView>(() =>
    toView(source, stateAtStage(source, stageFromUrl()), Date.now()),
  );
  const [connection, setConnection] = useState<Connection>(
    API_URL === null ? 'browser' : 'connecting',
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const client = useRef<OrderClient>(null);
  client.current ??= createBrowserClient(source, stageFromUrl());
  const latest = useRef(order);
  const touched = useRef(false);

  const show = useCallback((next: OrderView) => {
    latest.current = next;
    setOrder(next);
  }, []);

  /** Сервер пропал: продолжаем в браузере с последнего известного состояния. */
  const continueInBrowser = useCallback(() => {
    client.current = createBrowserClient(source, latest.current);
    setConnection('lost');
    return client.current;
  }, [source]);

  // Страница доступна сразу, сервер подключается в фоне.
  useEffect(() => {
    if (API_URL === null) return;
    let cancelled = false;
    connectToServer(API_URL, source.number)
      .then(async (server) => {
        const stage = stageFromUrl();
        const next = stage ? await server.client.send({ type: 'show', stage }) : server.order;
        if (cancelled) return;
        if (touched.current) {
          setConnection('ready');
          return;
        }
        client.current = server.client;
        show(next);
        setConnection('server');
      })
      .catch(() => !cancelled && setConnection('browser'));
    return () => {
      cancelled = true;
    };
  }, [source, show]);

  // Сервер сообщает, когда ждать следующего шага, поэтому постоянный опрос не нужен.
  useEffect(() => {
    if (order.nextStepInMs === null) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const active = client.current!;
      const next = await active
        .load()
        .catch(() => active.load())
        .catch(() => (cancelled ? null : continueInBrowser().load()));
      // Пока ждали ответ, пользователь мог что-то нажать: старый ответ не нужен.
      if (!cancelled && next) show(next);
    }, order.nextStepInMs + 60);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [order, show, continueInBrowser]);

  const send = async (command: Command): Promise<boolean> => {
    touched.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const next = await client.current!.send(command).catch((error) => {
        if (error instanceof RejectedError || client.current!.kind === 'browser') throw error;
        return continueInBrowser().send(command);
      });
      rememberInUrl(command);
      show(next);
      return true;
    } catch (error) {
      if (!(error instanceof RejectedError)) throw error;
      show(error.order);
      setNotice(error.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  return { order, connection, busy, notice, send };
}
