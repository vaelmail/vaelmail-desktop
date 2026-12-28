import { useEffect, useState } from "react";
import {
  ArchiveIcon,
  ArrowBendDoubleUpLeftIcon,
  ArrowBendUpLeftIcon,
  ArrowBendUpRightIcon,
  ClockIcon,
  FolderSimpleIcon,
  MagnifyingGlassIcon,
  PencilSimpleIcon,
  SlidersHorizontalIcon,
  TrashIcon,
  XIcon,
  type Icon,
} from "@phosphor-icons/react";
import type { Command, CommandId, Commands } from "./commands";
import { keyText } from "./keys";
import { useMailControls } from "./mail-controls";
import { platform } from "./platform";
import { openHref } from "./store";

type Tool = [CommandId, string, Icon];

const groups: Tool[][] = [
  [
    ["reply", "Reply", ArrowBendUpLeftIcon],
    ["replyAll", "Reply all", ArrowBendDoubleUpLeftIcon],
    ["forward", "Forward", ArrowBendUpRightIcon],
  ],
  [
    ["archive", "Archive", ArchiveIcon],
    ["trash", "Delete", TrashIcon],
    ["move", "Move", FolderSimpleIcon],
    ["later", "Later", ClockIcon],
  ],
];

function ToolButton({ tool: [id, text, Glyph], command }: { tool: Tool; command: Command }) {
  const name = command.label.replace("…", "");
  return (
    <button
      type="button"
      className="vx-tool"
      data-command={id}
      aria-label={name}
      title={command.keys ? `${name} (${keyText(command.keys)})` : name}
      disabled={command.enabled === false}
      onClick={command.run}
    >
      <Glyph size={16} aria-hidden />
      <span>{text}</span>
    </button>
  );
}

function SearchField({ commands }: { commands: Commands }) {
  const applied = useMailControls((state) => state.controls.query);
  const [text, setText] = useState(applied);
  useEffect(() => setText(applied), [applied]);
  const search = (query: string) =>
    void openHref(query ? "/webmail/search?q=" + encodeURIComponent(query) : "/webmail/inbox");

  return (
    <form
      className="vx-search"
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        const query = text.trim();
        if (query || applied) search(query);
      }}
    >
      <MagnifyingGlassIcon size={16} aria-hidden />
      <input
        id="mail-search"
        aria-label="Search mail"
        placeholder="Search mail"
        autoComplete="off"
        spellCheck={false}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          if (text !== applied) setText(applied);
          else event.currentTarget.blur();
        }}
      />
      {text || applied ? (
        <button
          type="button"
          className="wm-icon"
          aria-label="Clear search"
          title="Clear search"
          onClick={() => {
            setText("");
            if (applied) search("");
            document.getElementById("mail-search")?.focus();
          }}
        >
          <XIcon size={16} />
        </button>
      ) : (
        <kbd aria-hidden>{keyText(commands.search.keys)}</kbd>
      )}
      <button
        type="button"
        className="wm-icon"
        aria-label="Search by sender, date and more"
        title="Search by sender, date and more"
        onClick={commands.detailedSearch.run}
      >
        <SlidersHorizontalIcon size={16} />
      </button>
    </form>
  );
}

export function Toolbar({ commands, mailShown }: { commands: Commands; mailShown: boolean }) {
  return (
    <div className="vx-toolbar" data-platform={platform} data-tauri-drag-region>
      <button
        type="button"
        className="vx-tool vx-compose"
        title={`New message (${keyText(commands.compose.keys)})`}
        onClick={commands.compose.run}
      >
        <PencilSimpleIcon size={16} aria-hidden />
        <span>New message</span>
      </button>
      {mailShown &&
        groups.map((group, index) => (
          <div
            key={index}
            className="vx-tools"
            role="toolbar"
            aria-label={index ? "File" : "Answer"}
          >
            {group.map((tool) => (
              <ToolButton key={tool[0]} tool={tool} command={commands[tool[0]]} />
            ))}
          </div>
        ))}
      <SearchField commands={commands} />
    </div>
  );
}
