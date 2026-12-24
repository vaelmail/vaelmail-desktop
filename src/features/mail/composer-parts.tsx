import type { Editor } from "@tiptap/react";
import {
  ArrowUUpLeftIcon,
  ArrowUUpRightIcon,
  CheckIcon,
  CircleNotchIcon,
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
  return (
    <div className="wm-compose-files">
      {!!attachments.length && (
        <p className="wm-compose-note">
          {attachments.length === 1 ? "1 file" : attachments.length + " files"},{" "}
          {sizeText(attachments.reduce((sum, f) => sum + f.bytes, 0))}
        </p>
      )}
      {attachments.map((f) => (
        <div key={f.id} className="wm-file">
          <span>
            <strong>{f.name}</strong>
            <small>{sizeText(f.bytes)}</small>
          </span>
          <IconButton label={"Remove " + f.name} onClick={() => onRemove(f)}>
            <XIcon size={16} />
          </IconButton>
        </div>
      ))}
      {uploads.map((u) => (
        <div className="wm-file" key={u.id}>
          <span>
            <strong>{u.name}</strong>
            <small role={u.state === "failed" ? "alert" : undefined}>
              {u.state === "failed"
                ? u.reason || "The file could not be added."
                : u.progress + "% added"}
            </small>
            {u.state === "uploading" && (
              <progress value={u.progress} max={100} aria-label={"Adding " + u.name} />
            )}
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
        </div>
      ))}
    </div>
  );
}

export function FormattingToolbar({
  editor,
  formatting,
  plain,
  status,
  onLink,
}: {
  editor: Editor | null;
  formatting: Formatting | undefined;
  plain: boolean;
  status: string;
  onLink: () => void;
}) {
  return (
    <div className="wm-compose-format" role="toolbar" aria-label="Text style">
      {!plain && (
        <>
          <IconButton
            label="Bold"
            aria-pressed={formatting?.bold}
            onClick={() => editor?.chain().focus().toggleBold().run()}
          >
            <TextBIcon size={18} />
          </IconButton>
          <IconButton
            label="Italic"
            aria-pressed={formatting?.italic}
            onClick={() => editor?.chain().focus().toggleItalic().run()}
          >
            <TextItalicIcon size={18} />
          </IconButton>
          <IconButton
            label="Bullet list"
            aria-pressed={formatting?.list}
            onClick={() => editor?.chain().focus().toggleBulletList().run()}
          >
            <ListBulletsIcon size={18} />
          </IconButton>
          <IconButton
            label={formatting?.link ? "Change link" : "Add link"}
            aria-pressed={formatting?.link}
            onClick={() => onLink()}
          >
            <LinkIcon size={18} />
          </IconButton>
          <IconButton
            label="Undo typing"
            disabled={!formatting?.undo}
            onClick={() => editor?.chain().focus().undo().run()}
          >
            <ArrowUUpLeftIcon size={17} />
          </IconButton>
          <IconButton
            label="Redo typing"
            disabled={!formatting?.redo}
            onClick={() => editor?.chain().focus().redo().run()}
          >
            <ArrowUUpRightIcon size={17} />
          </IconButton>
        </>
      )}
      <span className="wm-save-status" aria-live="polite">
        {status === "saved" && <CheckIcon size={13} />}
        {status === "saving" && <CircleNotchIcon size={13} className="wm-spin" />}
        {status === "saved"
          ? "Saved"
          : status === "saving"
            ? "Saving…"
            : status === "save failed"
              ? "Could not save"
              : "Not saved yet"}
      </span>
    </div>
  );
}
