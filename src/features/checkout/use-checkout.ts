import { useCallback, useEffect, useRef, useState } from "react";
import { useWindowCloseGuard } from "@/shell/close-guard";
import { api, ApiError } from "@/lib/mail/client";
import {
  activeStates,
  compareOptions,
  failure,
  terminalStates,
  type Order,
  type PayOption,
} from "@/lib/checkout";
import { prepayPeriods, type PrepayMonths } from "@/lib/registration";

type Pending = {
  sessionId: string;
  requestId: string;
  months: PrepayMonths;
  asset: string;
  network: string;
};
const pendingKey = "vael-pending-checkout";
const within = (ms: number, signal?: AbortSignal) =>
  signal ? AbortSignal.any([signal, AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms);
const isTerm = (value: unknown): value is PrepayMonths =>
  prepayPeriods.includes(value as PrepayMonths);

export type CheckoutInput = {
  sessionId?: string;
  months?: number | null;
  orderId?: string | null;
  onGranted?: () => void;
};
export function useCheckout({
  sessionId,
  months: firstMonths,
  orderId: firstOrder = null,
  onGranted,
}: CheckoutInput) {
  const [months, setMonths] = useState<PrepayMonths>(isTerm(firstMonths) ? firstMonths : 1);
  const [options, setOptions] = useState<PayOption[]>([]),
    [optionsLoading, setOptionsLoading] = useState(true),
    [open, setOpen] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]),
    [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true),
    [historyError, setHistoryError] = useState("");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [pollError, setPollError] = useState("");
  const [pending, setPending] = useState<Pending | null>(null),
    [storageReady, setStorageReady] = useState(false);
  const [retry, setRetry] = useState(0),
    [now, setNow] = useState(() => Date.now());
  const pendingRef = useRef<Pending | null>(null),
    selectedId = useRef<string | null>(null),
    requestBusy = useRef(false),
    granted = useRef(onGranted);
  useEffect(() => {
    granted.current = onGranted;
  }, [onGranted]);

  useWindowCloseGuard(() => {
    if (busy || requestBusy.current || pendingRef.current)
      throw new Error(
        "Check your payment request before you close. Checking never makes a second one.",
      );
  });

  const select = useCallback((value: Order | null) => {
    selectedId.current = value?.id || null;
    setOrder(value);
    if (value && isTerm(value.months)) setMonths(value.months);
  }, []);

  const loadOrders = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      try {
        const values = await api<Order[]>(
          "/api/billing/orders",
          "GET",
          undefined,
          undefined,
          within(20_000, signal),
        );
        if (signal?.aborted) return;
        setOrders(values);
        setHistoryError("");
        select(
          values.find((v) => v.id === (selectedId.current || firstOrder)) ||
            values.find((v) => activeStates.includes(v.state)) ||
            null,
        );
      } catch (cause) {
        if (!signal?.aborted) setHistoryError(failure(cause));
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [firstOrder, select],
  );

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      setOptionsLoading(true);
      void api<{ options: PayOption[]; checkoutEnabled: boolean }>(
        "/api/billing/options?months=" + months,
        "GET",
        undefined,
        undefined,
        within(25_000, controller.signal),
      )
        .then((value) => {
          if (controller.signal.aborted) return;
          setOptions([...value.options].sort(compareOptions));
          setOpen(value.checkoutEnabled);
          setError("");
        })
        .catch((cause) => {
          if (controller.signal.aborted) return;
          setOptions([]);
          setError(failure(cause));
        })
        .finally(() => {
          if (!controller.signal.aborted) setOptionsLoading(false);
        });
    });
    return () => controller.abort();
  }, [months, retry]);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) void loadOrders(controller.signal);
    });
    return () => controller.abort();
  }, [loadOrders, retry]);

  useEffect(() => {
    let live = true;
    queueMicrotask(() => {
      if (!live) return;
      try {
        const raw = sessionStorage.getItem(pendingKey);
        if (raw) {
          const value = JSON.parse(raw) as Pending;
          if (
            value.sessionId === sessionId &&
            typeof value.requestId === "string" &&
            isTerm(value.months) &&
            typeof value.asset === "string" &&
            typeof value.network === "string"
          ) {
            pendingRef.current = value;
            setPending(value);
          } else sessionStorage.removeItem(pendingKey);
        }
        setStorageReady(true);
      } catch {
        setError(
          "VaelMail could not keep a note of this payment. Restart the app, then start the payment.",
        );
      }
    });
    return () => {
      live = false;
    };
  }, [sessionId]);

  const deadline = order?.deadline;
  useEffect(() => {
    if (!deadline) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      clearTimeout(timer);
      if (document.visibilityState !== "visible") return;
      const current = Date.now();
      setNow(current);
      if (Date.parse(deadline) > current) timer = setTimeout(tick, 1000);
    };
    tick();
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [deadline]);

  const orderId = order?.id,
    orderState = order?.state;
  useEffect(() => {
    if (!orderId || !orderState || terminalStates.includes(orderState)) return;
    const controller = new AbortController(),
      id = orderId;
    let running = false;
    const poll = async () => {
      if (document.visibilityState !== "visible" || running) return;
      running = true;
      try {
        const value = await api<Order>(
          "/api/billing/orders/" + id,
          "GET",
          undefined,
          undefined,
          within(15_000, controller.signal),
        );
        if (!controller.signal.aborted && selectedId.current === id) {
          setOrder(value);
          setOrders((old) => old.map((o) => (o.id === id ? value : o)));
          setPollError("");
          if (value.state === "granted") granted.current?.();
        }
      } catch (cause) {
        if (!controller.signal.aborted) setPollError(failure(cause));
      } finally {
        running = false;
      }
    };
    const timer = setInterval(() => void poll(), 5000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      clearInterval(timer);
      controller.abort();
      document.removeEventListener("visibilitychange", poll);
    };
  }, [orderId, orderState]);

  const forget = () => {
    try {
      sessionStorage.removeItem(pendingKey);
    } catch {}
    pendingRef.current = null;
    setPending(null);
  };
  const adopt = (value: Order) => {
    select(value);
    setOrders((old) => [value, ...old.filter((o) => o.id !== value.id)]);
    if (value.state === "granted") granted.current?.();
  };
  const refused = (cause: unknown) => {
    if (cause instanceof ApiError && cause.detail?.code === "active_invoice_exists")
      void loadOrders();
    setError(failure(cause));
  };

  async function submit(value: Pending) {
    if (requestBusy.current) return;
    requestBusy.current = true;
    setBusy(true);
    setError("");
    try {
      sessionStorage.setItem(pendingKey, JSON.stringify(value));
      pendingRef.current = value;
      setPending(value);
      const created = await api<Order>(
        "/api/billing/orders",
        "POST",
        {
          requestId: value.requestId,
          months: value.months,
          asset: value.asset,
          network: value.network,
        },
        undefined,
        within(40_000),
      );
      forget();
      adopt(created);
    } catch (cause) {
      if (
        cause instanceof ApiError &&
        cause.status >= 400 &&
        cause.status < 500 &&
        ![401, 403, 429].includes(cause.status)
      )
        forget();
      refused(cause);
    } finally {
      requestBusy.current = false;
      setBusy(false);
    }
  }

  return {
    months,
    setMonths,
    options,
    optionsLoading,
    open,
    orders,
    order,
    loading,
    historyError,
    busy,
    pending,
    now,
    error: error || pollError,
    ready: !!sessionId && storageReady && !loading && !historyError,
    select,
    loadOrders,
    leave: () => select(null),
    resume: () => {
      if (pending) void submit(pending);
    },
    payWithCoin(option: PayOption) {
      if (!sessionId || pendingRef.current) return;
      void submit({
        sessionId,
        requestId: crypto.randomUUID(),
        months,
        asset: option.asset,
        network: option.network,
      });
    },
    async payWithStars() {
      if (requestBusy.current) return;
      requestBusy.current = true;
      setBusy(true);
      setError("");
      try {
        adopt(
          await api<Order>("/api/billing/stars", "POST", { months }, undefined, within(25_000)),
        );
      } catch (cause) {
        refused(cause);
      } finally {
        requestBusy.current = false;
        setBusy(false);
      }
    },
    async stop(target: Order) {
      if (busy) return;
      setBusy(true);
      setError("");
      try {
        await api(`/api/billing/orders/${target.id}/cancel`, "POST");
        forget();
        select(null);
        await loadOrders();
      } catch (cause) {
        setError(failure(cause));
        void loadOrders();
      } finally {
        setBusy(false);
      }
    },
    tryAgain() {
      setError("");
      setPollError("");
      setRetry((value) => value + 1);
    },
  };
}
export type CheckoutState = ReturnType<typeof useCheckout>;
