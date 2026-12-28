import { useEffect, useRef } from "react";
import { CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu } from "@tauri-apps/api/menu";
import { native } from "@/lib/bridge/invoke";
import { reportError } from "@/lib/bridge/report";
import { menus, type Command, type CommandId, type Commands, type MenuEntry } from "./commands";
import { platform } from "./platform";

type Entry = MenuItem | CheckMenuItem | PredefinedMenuItem | Submenu;
type Standard = "Undo" | "Redo" | "Cut" | "Copy" | "Paste" | "SelectAll";

const separator = () => PredefinedMenuItem.new({ item: "Separator" });

function accelerator(keys: string | undefined): string | undefined {
  if (!keys?.startsWith("mod+") && !/^F\d+$/.test(keys ?? "")) return undefined;
  return keys?.replace("mod+", "CmdOrCtrl+");
}

async function build(run: (id: CommandId) => void, commands: Commands): Promise<Menu> {
  const entry = async (item: MenuEntry): Promise<Entry | null> => {
    if (item === "-") return separator();
    if (typeof item !== "string") {
      return Submenu.new({ text: item.label, items: await entries(item.items) });
    }
    const command: Command = commands[item];
    if (command.hidden) return null;
    const options = {
      id: item,
      text: command.label,
      enabled: command.enabled !== false,
      accelerator: accelerator(command.keys),
      action: () => run(item),
    };
    return command.checked === undefined
      ? MenuItem.new(options)
      : CheckMenuItem.new({ ...options, checked: command.checked });
  };
  const entries = async (items: MenuEntry[]): Promise<Entry[]> =>
    (await Promise.all(items.map(entry))).filter((item) => item !== null);

  const standard = (item: Standard) => PredefinedMenuItem.new({ item });
  const app = await Submenu.new({
    text: "VaelMail",
    items: [
      ...(await entries(["about", "updates", "-", "settings", "-", "lock", "signOut", "-"])),
      await PredefinedMenuItem.new({ item: "Hide" }),
      await PredefinedMenuItem.new({ item: "HideOthers" }),
      await PredefinedMenuItem.new({ item: "ShowAll" }),
      await separator(),
      await PredefinedMenuItem.new({ item: "Quit" }),
    ],
  });
  const taken: MenuEntry[] = ["settings", "lock", "signOut", "about", "updates"];
  const rest = await Promise.all(
    menus.map(async ({ label, items }) => {
      const own = items
        .filter((item) => !taken.includes(item))
        .filter((item, index, list) => item !== "-" || (index > 0 && list[index - 1] !== "-"));
      return Submenu.new({
        text: label,
        items: [
          ...(label === "Edit"
            ? [
                await standard("Undo"),
                await standard("Redo"),
                await separator(),
                await standard("Cut"),
                await standard("Copy"),
                await standard("Paste"),
                await standard("SelectAll"),
                await separator(),
              ]
            : []),
          ...(await entries(own)),
        ],
      });
    }),
  );
  return Menu.new({ items: [app, ...rest] });
}

export function useMacMenu(commands: Commands): void {
  const latest = useRef(commands);
  useEffect(() => {
    latest.current = commands;
  });
  const signature = JSON.stringify(
    Object.entries(commands).map(([id, command]: [string, Command]) => [
      id,
      command.label,
      command.enabled,
      command.checked,
      command.hidden,
    ]),
  );
  useEffect(() => {
    if (!native || platform !== "mac") return;
    const timer = window.setTimeout(() => {
      void build((id) => latest.current[id].run(), latest.current)
        .then((menu) => menu.setAsAppMenu())
        .catch((error: unknown) => reportError("the menu could not be built", String(error)));
    }, 120);
    return () => window.clearTimeout(timer);
  }, [signature]);
}
