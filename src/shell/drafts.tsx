import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowsInSimpleIcon, ArrowsOutSimpleIcon, MinusIcon, XIcon } from "@phosphor-icons/react";
import { setDraftsAside, useWorkspace } from "@/features/mail/workspace";
import { applications } from "@/lib/desktop/registry";
import type { DesktopWindow } from "@/lib/desktop/windows";
import { IconButton } from "@/ui/controls";
import { WindowGuardContext } from "./close-guard";
import { navigateWindow, useDesktop } from "./store";
import { useGuards } from "./view-frame";

export type DraftPlace = "answer" | "pane" | "full";

function threadOf(href: string | undefined): string | null {
  return href ? new URL(href, "https://desktop.invalid").searchParams.get("thread") : null;
}

export function useOpenThread(): string | null {
  return useDesktop((state) =>
    threadOf(state.windows.find((window) => window.id === "mail")?.href),
  );
}

export function useDrafts(mailShown: boolean) {
  const windows = useDesktop((state) => state.windows);
  const replies = useWorkspace((state) => state.replies);
  const thread = useOpenThread();
  const drafts = windows.filter((window) => window.appId === "compose");
  const placeOf = (draft: DesktopWindow): DraftPlace | null => {
    if (!mailShown || draft.mode === "minimized") return null;
    if (draft.mode === "maximized") return "full";
    const answering = replies[draft.instanceId ?? ""];
    if (!answering) return "pane";
    return answering === thread ? "answer" : null;
  };
  const front = drafts.findLast((draft) => placeOf(draft) !== null);
  return {
    drafts,
    front,
    place: front ? placeOf(front) : null,
    aside: drafts.filter((draft) => draft.id !== front?.id),
    replies,
  };
}

export function raiseDraft(draft: DesktopWindow, answering: string | undefined): void {
  const { windows, dispatch } = useDesktop.getState();
  const mail = windows.find((window) => window.id === "mail");
  if (mail) dispatch({ type: "activate", id: "mail" });
  if (answering && threadOf(mail?.href) !== answering) {
    const url = new URL(mail?.href ?? "/webmail/inbox", "https://desktop.invalid");
    url.searchParams.set("thread", answering);
    void navigateWindow("mail", url.pathname + url.search);
  }
  dispatch({ type: "activate", id: draft.id });
}

function DraftPanel({
  window,
  shown,
  place,
  children,
}: {
  window: DesktopWindow;
  shown: boolean;
  place: DraftPlace | null;
  children: ReactNode;
}) {
  const dispatch = useDesktop((state) => state.dispatch);
  const active = useDesktop((state) => state.active === window.id);
  const guards = useGuards(window.id);
  const [error, setError] = useState("");
  const [closing, setClosing] = useState(false);
  const title = window.title ?? applications.compose.title;
  const large = window.mode === "maximized";

  const close = async () => {
    if (closing) return;
    setClosing(true);
    setError("");
    try {
      for (const guard of guards) await guard();
      dispatch({ type: "close", id: window.id });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save this draft.");
    } finally {
      setClosing(false);
    }
  };

  return (
    <WindowGuardContext.Provider value={guards}>
      <section
        className="vx-draft"
        data-place={place ?? undefined}
        hidden={!shown}
        aria-label={title}
        onPointerDown={() => !active && dispatch({ type: "activate", id: window.id })}
      >
        <header className="vx-draft-head">
          <h2>{title}</h2>
          <IconButton
            label="Set aside"
            onClick={() => dispatch({ type: "minimize", id: window.id })}
          >
            <MinusIcon size={16} />
          </IconButton>
          <IconButton
            label={large ? "Make it smaller" : "Make it larger"}
            onClick={() => dispatch({ type: "maximize", id: window.id })}
          >
            {large ? <ArrowsInSimpleIcon size={16} /> : <ArrowsOutSimpleIcon size={16} />}
          </IconButton>
          <IconButton label="Save and close" disabled={closing} onClick={() => void close()}>
            <XIcon size={16} />
          </IconButton>
        </header>
        {error && (
          <p className="wm-notice" data-tone="bad" role="alert">
            {error}
          </p>
        )}
        <Suspense fallback={<p className="wm-loading">Opening the draft…</p>}>{children}</Suspense>
      </section>
    </WindowGuardContext.Provider>
  );
}

export function Drafts({
  mailShown,
  render,
}: {
  mailShown: boolean;
  render: (window: DesktopWindow) => ReactNode;
}) {
  const { drafts, front, place } = useDrafts(mailShown);
  const thread = useOpenThread();
  const lastThread = useRef(thread);

  useEffect(() => {
    if (lastThread.current === thread) return;
    lastThread.current = thread;
    if (thread) setDraftsAside();
  }, [thread]);

  if (!drafts.length) return null;
  return (
    <div className="vx-drafts" data-place={place ?? "none"}>
      {drafts.map((window) => (
        <DraftPanel
          key={window.id}
          window={window}
          shown={window.id === front?.id}
          place={window.id === front?.id ? place : null}
        >
          {render(window)}
        </DraftPanel>
      ))}
    </div>
  );
}
