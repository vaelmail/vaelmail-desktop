import { Menu } from "@base-ui/react/menu";
import { Menubar } from "@base-ui/react/menubar";
import { CaretRightIcon, CheckIcon } from "@phosphor-icons/react";
import { menus, type Command, type CommandId, type Commands, type MenuEntry } from "./commands";
import { keyText } from "./keys";

function visible(items: MenuEntry[], commands: Commands): MenuEntry[] {
  return items.filter(
    (item) => typeof item !== "string" || item === "-" || !(commands[item] as Command).hidden,
  );
}

function Item({ id, commands }: { id: CommandId; commands: Commands }) {
  const command: Command = commands[id];
  const inner = (
    <>
      <span className="wm-menu-tick" aria-hidden>
        {command.checked && <CheckIcon size={14} />}
      </span>
      {command.label}
      {command.keys && <kbd>{keyText(command.keys)}</kbd>}
    </>
  );
  const disabled = command.enabled === false;
  return command.checked === undefined ? (
    <Menu.Item className="wm-menu-item" disabled={disabled} onClick={command.run}>
      {inner}
    </Menu.Item>
  ) : (
    <Menu.CheckboxItem
      className="wm-menu-item"
      checked={command.checked}
      disabled={disabled}
      closeOnClick
      onCheckedChange={command.run}
    >
      {inner}
    </Menu.CheckboxItem>
  );
}

function Entries({ items, commands }: { items: MenuEntry[]; commands: Commands }) {
  return visible(items, commands).map((item, index) =>
    item === "-" ? (
      <Menu.Separator key={"line" + index} className="wm-menu-separator" />
    ) : typeof item === "string" ? (
      <Item key={item} id={item} commands={commands} />
    ) : (
      <Menu.SubmenuRoot key={item.label}>
        <Menu.SubmenuTrigger className="wm-menu-item">
          <span className="wm-menu-tick" aria-hidden />
          {item.label}
          <span className="wm-menu-more" aria-hidden>
            <CaretRightIcon size={14} />
          </span>
        </Menu.SubmenuTrigger>
        <Menu.Portal>
          <Menu.Positioner className="wm-menu-positioner" sideOffset={2} alignOffset={-5}>
            <Menu.Popup className="wm-menu">
              <Entries items={item.items} commands={commands} />
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.SubmenuRoot>
    ),
  );
}

export function MenuBar({ commands }: { commands: Commands }) {
  return (
    <Menubar className="vx-menubar" aria-label="Menu">
      {menus.map((menu) => (
        <Menu.Root key={menu.label}>
          <Menu.Trigger className="vx-menu-title">{menu.label}</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner className="wm-menu-positioner" align="start" sideOffset={2}>
              <Menu.Popup className="wm-menu" data-menu={menu.label}>
                <Entries items={menu.items} commands={commands} />
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      ))}
    </Menubar>
  );
}
