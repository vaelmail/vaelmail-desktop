import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties } from "react";
import { appComponents, warmApps } from "@/apps";
import { useMail } from "@/features/mailbox/context";
import { applications } from "@/lib/desktop/registry";
import type { DesktopWindow } from "@/lib/desktop/windows";
import { Splitter } from "@/ui/splitter";
import { useCommands } from "./commands";
import { Drafts, useDrafts } from "./drafts";
import { FolderPane } from "./folder-pane";
import { useCommandKeys } from "./keys";
import { Launcher } from "./launcher";
import { limits, useLayout } from "./layout";
import { useMacMenu } from "./mac-menu";
import { useMailControls } from "./mail-controls";
import { MenuBar } from "./menu-bar";
import { platform } from "./platform";
import { ShortcutsDialog } from "./shortcuts-dialog";
import { StatusBar } from "./status-bar";
import { openHref, useDesktop } from "./store";
import { TitleBar } from "./title-bar";
import { Toolbar } from "./toolbar";
import { ViewBoundary } from "./view-boundary";
import { ViewFrame } from "./view-frame";
import { ResizeEdges } from "./window-controls";
import { WindowContext } from "./window-context";

function Content({ window }: { window: DesktopWindow }) {
  const Component = appComponents[window.appId];
  return (
    <WindowContext.Provider
      value={{
        id: window.id,
        appId: window.appId,
        href: window.href,
        instanceId: window.instanceId,
      }}
    >
      <ViewBoundary
        label={applications[window.appId].title}
        onHome={window.appId === "mail" ? undefined : () => void openHref(applications.mail.href)}
      >
        <Suspense
          fallback={
            <p className="wm-loading" role="status">
              Opening {applications[window.appId].title.toLowerCase()}…
            </p>
          }
        >
          <Component />
        </Suspense>
      </ViewBoundary>
    </WindowContext.Provider>
  );
}

export function AppShell({ onSignOut }: { onSignOut: () => void }) {
  const mail = useMail();
  const windows = useDesktop((state) => state.windows);
  const active = useDesktop((state) => state.active);
  const dispatch = useDesktop((state) => state.dispatch);
  const layout = useLayout();
  const content = useRef<HTMLDivElement>(null);
  const views = useMemo(
    () =>
      windows
        .filter((window) => window.appId !== "compose")
        .sort((a, b) => a.id.localeCompare(b.id)),
    [windows],
  );
  const current = windows.findLast((window) => window.appId !== "compose");
  const mailShown = current?.appId === "mail";
  const title = current ? (current.title ?? applications[current.appId].title) : "";
  const commands = useCommands(mail, mailShown, onSignOut);
  const { place } = useDrafts(mailShown);
  const panes = useMailControls((state) => state.controls.panes);
  useCommandKeys(commands);
  useMacMenu(commands);

  useLayoutEffect(() => {
    const element = content.current;
    if (!element) return;
    const resize = () =>
      dispatch({
        type: "viewport",
        viewport: { width: element.clientWidth, height: element.clientHeight },
      });
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();
    return () => observer.disconnect();
  }, [dispatch]);

  useEffect(() => {
    if (!useDesktop.getState().windows.some((window) => window.appId !== "compose")) {
      void openHref(applications.mail.href);
    }
    warmApps();
  }, []);

  useEffect(() => {
    document.title = title ? `${title}, VaelMail` : "VaelMail";
  }, [title]);

  const sizes = {
    "--folder-width": layout.folderWidth + "px",
    "--list-width": layout.listWidth + "px",
    "--list-height": layout.listHeight + "px",
  } as CSSProperties;

  return (
    <div
      className="vx-app"
      style={sizes}
      data-platform={platform}
      data-writing={place ? true : undefined}
    >
      <ResizeEdges />
      {platform !== "mac" && (
        <TitleBar>
          <MenuBar commands={commands} />
        </TitleBar>
      )}
      <Toolbar commands={commands} mailShown={mailShown} />
      <div className="vx-body">
        {!layout.foldersHidden && (
          <>
            <FolderPane mail={mail} current={current?.appId ?? null} />
            <Splitter
              label="Width of the folder pane"
              value={layout.folderWidth}
              {...limits.folderWidth}
              onChange={(folderWidth) => layout.set({ folderWidth })}
              onReset={() => layout.set({ folderWidth: 208 })}
            />
          </>
        )}
        <main
          className="vx-content"
          ref={content}
          data-draft={place ?? undefined}
          data-panes={panes}
          onPointerDownCapture={() => {
            if (current && active !== current.id) dispatch({ type: "activate", id: current.id });
          }}
        >
          {views.map((window) => (
            <ViewFrame
              key={window.id}
              id={window.id}
              visible={window.id === current?.id}
              label={window.title ?? applications[window.appId].title}
            >
              <Content window={window} />
            </ViewFrame>
          ))}
          <Drafts mailShown={mailShown} render={(window) => <Content window={window} />} />
        </main>
      </div>
      <StatusBar mail={mail} mailShown={mailShown} />
      <Launcher commands={commands} />
      <ShortcutsDialog />
    </div>
  );
}
