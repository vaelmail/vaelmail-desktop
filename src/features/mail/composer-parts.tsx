import type { Editor } from "@tiptap/react";
import {
  ArrowUUpLeftIcon,
  ArrowUUpRightIcon,
  LinkIcon,
  ListBulletsIcon,
  TextBIcon,
  TextItalicIcon,
  XIcon,
} from "@phosphor-icons/react";
import { type Attachment } from "@/lib/mail/types";
import { fileProblem } from "./compose-text";
import { Button, IconButton } from "@/ui/controls";
import { sizeText } from "./mail-text";

export type PendingUpload = {
  id: string;
  name: string;
  progress: number;
  state: string;
  file: File;
  reason?: string;
  xhr?: { abort: () => void };
};

type Formatting = {
  bold: boolean;
  italic: boolean;
  list: boolean;
  link: boolean;
  undo: boolean;
  redo: boolean;
} | null;

export function ComposeAttachments({
  attachments,
  uploads,
  onRemove,
  onRetry,
  onCancel,
}: {
  attachments: Attachment[];
  uploads: PendingUpload[];
  onRemove: (file: Attachment) => void;
  onRetry: (upload: PendingUpload) => void;
  onCancel: (upload: PendingUpload) => void;
}) {
  if (!attachments.length && !uploads.length) return null;
  return (
    <ul className="wm-files wm-compose-files" aria-label="Files">
      {attachments.map((f) => (
        <li key={f.id}>
          <span className="wm-file-name">{f.name}</span>
          <span>{sizeText(f.bytes)}</span>
          <IconButton label={"Remove " + f.name} onClick={() => onRemove(f)}>
            <XIcon size={16} />
          </IconButton>
        </li>
      ))}
      {uploads.map((u) => (
        <li key={u.id} data-failed={u.state === "failed" || undefined}>
          <span className="wm-file-name">{u.name}</span>
          <span role={u.state === "failed" ? "alert" : undefined}>
            {u.state === "failed"
              ? u.reason || "The file could not be added."
              : u.progress + "% added"}
          </span>
          {u.state === "failed" && !fileProblem(u.file.size) && (
            <Button onClick={() => onRetry(u)}>Try again</Button>
          )}
          <IconButton
            label={(u.state === "failed" ? "Remove " : "Cancel adding ") + u.name}
            onClick={() => onCancel(u)}
          >
            <XIcon size={16} />
          </IconButton>
        </li>
      ))}
    </ul>
  );
}

export const saveText: Record<string, string> = {
  saved: "Saved",
  saving: "Saving…",
  "save failed": "Could not save",
};

export function FormattingToolbar({
  editor,
  formatting,
  onLink,
}: {
  editor: Editor | null;
  formatting: Formatting | undefined;
  onLink: () => void;
}) {
  return (
    <div className="wm-compose-format" role="toolbar" aria-label="Text style">
      <IconButton
        label="Bold"
        aria-pressed={formatting?.bold}
        onClick={() => editor?.chain().focus().toggleBold().run()}
      >
        <TextBIcon size={16} />
      </IconButton>
      <IconButton
        label="Italic"
        aria-pressed={formatting?.italic}
        onClick={() => editor?.chain().focus().toggleItalic().run()}
      >
        <TextItalicIcon size={16} />
      </IconButton>
      <IconButton
        label="Bullet list"
        aria-pressed={formatting?.list}
        onClick={() => editor?.chain().focus().toggleBulletList().run()}
      >
        <ListBulletsIcon size={16} />
      </IconButton>
      <IconButton
        label={formatting?.link ? "Change link" : "Add link"}
        aria-pressed={formatting?.link}
        onClick={onLink}
      >
        <LinkIcon size={16} />
      </IconButton>
      <IconButton
        label="Undo typing"
        disabled={!formatting?.undo}
        onClick={() => editor?.chain().focus().undo().run()}
      >
        <ArrowUUpLeftIcon size={16} />
      </IconButton>
      <IconButton
        label="Redo typing"
        disabled={!formatting?.redo}
        onClick={() => editor?.chain().focus().redo().run()}
      >
        <ArrowUUpRightIcon size={16} />
      </IconButton>
    </div>
  );
}
