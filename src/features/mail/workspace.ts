import { create } from "zustand";
import { openLocation, useDesktop } from "@/shell/store";

type Workspace = {
  composers: string[];
  replies: Record<string, string>;
  openDraft: (id: string, answering?: string | null) => void;
  closeDraft: (id: string) => void;
  nameDraft: (id: string, name: string) => void;
};

export const draftWindow = (draft: string) => `compose:${draft}`;
const defaultTitle = "New message";

export const useWorkspace = create<Workspace>((set) => ({
  composers: [],
  replies: {},
  openDraft: (id, answering) => {
    const { windows, dispatch } = useDesktop.getState();
    if (windows.some((window) => window.id === "mail")) dispatch({ type: "activate", id: "mail" });
    else openLocation({ appId: "mail", href: "/webmail/inbox" });
    if (answering) set((state) => ({ replies: { ...state.replies, [id]: answering } }));
    openLocation({ appId: "compose", href: "/webmail/compose", instanceId: id });
  },
  closeDraft: (id) => useDesktop.getState().dispatch({ type: "close", id: draftWindow(id) }),
  nameDraft: (id, name) =>
    useDesktop
      .getState()
      .dispatch({ type: "title", id: draftWindow(id), title: name.trim() || defaultTitle }),
}));

export function setDraftsAside(): void {
  const { windows, dispatch } = useDesktop.getState();
  const { replies } = useWorkspace.getState();
  for (const window of windows) {
    if (window.appId !== "compose" || window.mode === "minimized") continue;
    if (!replies[window.instanceId ?? ""]) dispatch({ type: "minimize", id: window.id });
  }
}

useDesktop.subscribe((state) => {
  const composers = state.windows.flatMap((window) =>
    window.appId === "compose" && window.instanceId ? [window.instanceId] : [],
  );
  const { composers: current, replies } = useWorkspace.getState();
  if (composers.length === current.length && composers.every((id, at) => id === current[at]))
    return;
  useWorkspace.setState({
    composers,
    replies: Object.fromEntries(Object.entries(replies).filter(([id]) => composers.includes(id))),
  });
});
