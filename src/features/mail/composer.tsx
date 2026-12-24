import { ComposeFrom } from "./compose-from";
import { draftContentKey } from "@/lib/mail/draft-content";
import { useEffect, useMemo, useRef, useState } from "react";
import { onlineManager, useQuery, useQueryClient } from "@tanstack/react-query";
import {} from "@base-ui/react/autocomplete";
import { useEditor, useEditorState, EditorContent, Extension } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { fileProblem, removedLines } from "./compose-text";
import { Placeholder } from "@tiptap/extensions";
import { toast } from "sonner";
import { ClockIcon, PaperclipIcon, PaperPlaneTiltIcon, TrashIcon } from "@phosphor-icons/react";
import {
  api,
  ApiError,
  recovery,
  recoveryKey,
  startUpload,
  storeRecovery,
} from "@/lib/mail/client";
import { type Attachment, type Draft, type Job, type SendPreparation } from "@/lib/mail/types";
import { useMail } from "@/features/mailbox/context";
import { offline, queueSend } from "@/features/mailbox/outbox";
import { useWorkspace } from "./workspace";
import { Button, Confirm, Dropdown, Failure, IconButton, Modal } from "@/ui/controls";
import { openHref, useDesktop } from "@/shell/store";
import { useWindowCloseGuard } from "@/shell/close-guard";
import { registerDraftSaver, saveOpenDrafts } from "@/lib/workspace-navigation";
import { ComposeTypography } from "./typography-extension";
import { promisesAttachment } from "@/lib/mail/plugins";
import { RecipientField } from "./recipient-field";
import { ComposeAttachments, FormattingToolbar, type PendingUpload } from "./composer-parts";
import { ComposerPgpToggle, usePgpCompose } from "./composer-pgp";
import { attachmentBytes, encryptedDraftField } from "@/lib/encryption/api";
import { htmlToPlainText } from "@/lib/encryption/pgp-mime";
import { htmlToPlain, plainToHtml } from "@/lib/mail/plain-text";
import {
  AttachmentReminderModal,
  ConflictModal,
  LinkModal,
  PreparationModal,
  RecoveredDraftModal,
  ScheduleModal,
  UpgradeModal,
} from "./composer-dialogs";
const KeepModEnter = Extension.create({
  name: "keepModEnter",
  priority: 1000,
  addKeyboardShortcuts: () => ({ "Mod-Enter": () => true }),
});

export default function ComposeWindow({ id }: { id: string }) {
  const { data } = useMail();
  const query = useQuery({
    queryKey: ["draft", data.mailbox.id, data.mailbox.generation, id],
    queryFn: () => api<Draft>("drafts/" + id),
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  if (query.error) {
    return (
      <div className="wm wm-compose-state">
        <Failure error={query.error} retry={() => void query.refetch()} />
        <Button onClick={() => useWorkspace.getState().closeDraft(id)}>Close</Button>
      </div>
    );
  }
  if (!query.data) {
    return (
      <div className="wm wm-compose-state">
        <p role="status">Opening draft…</p>
      </div>
    );
  }
  return <Composer initial={query.data} />;
}
function Composer({ initial }: { initial: Draft }) {
  const client = useQueryClient();
  const dispatch = useDesktop((state) => state.dispatch);
  const [baseline] = useState(initial);
  const { data, request, refresh } = useMail();
  const closeDraft = useWorkspace((s) => s.closeDraft);
  const [subjectPrompt, setSubjectPrompt] = useState(false);
  const [filePrompt, setFilePrompt] = useState(false);
  const subjectDecision = useRef<((value: boolean) => void) | null>(null);
  const fileDecision = useRef<((value: boolean) => void) | null>(null);
  const [attachmentPrompt, setAttachmentPrompt] = useState(false);
  const [upgradePrompt, setUpgradePrompt] = useState(false);
  const attachmentDecision = useRef<((value: boolean) => void) | null>(null);
  const [preparationPrompt, setPreparationPrompt] = useState<SendPreparation | null>(null);
  const [fileChoices, setFileChoices] = useState<Record<string, "original" | "remove">>({});
  const preparationDecision = useRef<
    ((value: Record<string, "original" | "remove"> | null) => void) | null
  >(null);
  const preparationCache = useRef<SendPreparation | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [value, setValue] = useState(initial),
    [status, setStatus] = useState("saved"),
    [error, setError] = useState<ApiError | Error | null>(null),
    [conflict, setConflict] = useState<Draft | null>(null),
    [local, setLocal] = useState<Draft | null>(null);
  const [plainText, setPlainText] = useState(() =>
    initial.plain ? htmlToPlain(initial.html) : "",
  );
  const [cc, setCc] = useState(!!initial.cc.length),
    [bcc, setBcc] = useState(!!initial.bcc.length),
    [invalid, setInvalid] = useState({ to: false, cc: false, bcc: false });
  const [schedule, setSchedule] = useState(false),
    [sendAt, setSendAt] = useState(""),
    [link, setLink] = useState(false),
    [linkUrl, setLinkUrl] = useState("");
  const [uploads, setUploads] = useState<PendingUpload[]>([]),
    [sending, setSending] = useState(false);
  const recipientEmails = useMemo(
    () => [...value.to, ...value.cc, ...value.bcc].map((r) => r.email),
    [value.to, value.cc, value.bcc],
  );
  const pgp = usePgpCompose(recipientEmails, true);
  const localRecovery = data.mailbox.settings.localRecovery && pgp.encrypted === false;
  const pgpStored = useRef(
    !!(
      initial as Draft & {
        pgp?: unknown;
      }
    ).pgp,
  );
  const attention =
    status === "save failed" || !!conflict || uploads.some((upload) => upload.state === "failed");
  useEffect(() => {
    dispatch({ type: "attention", id: "compose:" + initial.id, attention });
  }, [dispatch, initial.id, attention]);
  const current = useRef(value),
    version = useRef(initial.revision),
    pending = useRef<Promise<Draft> | null>(null),
    alive = useRef(true),
    lastSaved = useRef(JSON.stringify(initial));
  useEffect(() => {
    if (initial.to.length) return;
    const timer = setTimeout(
      () => document.getElementById("recipient-to-" + initial.id)?.focus(),
      120,
    );
    return () => clearTimeout(timer);
  }, [initial]);
  useEffect(() => {
    useWorkspace.getState().nameDraft(initial.id, value.subject);
  }, [initial.id, value.subject]);
  const key = recoveryKey(data.mailbox.id, data.mailbox.generation, initial.id),
    fileInput = useRef<HTMLInputElement>(null),
    sendKey = useRef<string>("");
  const update = (patch: Partial<Draft>) => {
    if (patch.plain === true) patch = { ...patch, trackOpens: false };
    const next = { ...current.current, ...patch, revision: version.current };
    current.current = next;
    setValue(next);
    if (localRecovery)
      void storeRecovery(key, data.mailbox.id, data.mailbox.generation, next).catch(() => {});
    setStatus("unsaved");
    setError(null);
  };
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      ComposeTypography,
      KeepModEnter,
      StarterKit.configure({
        link: { openOnClick: false, protocols: ["http", "https", "mailto"] },
      }),
      Placeholder.configure({
        placeholder: "Write your message here",
      }),
    ],
    content: initial.editor || initial.html,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": "Message",
        class: "wm-editor",
      },
    },
    onUpdate: ({ editor }) => update({ html: editor.getHTML(), editor: editor.getJSON() }),
  });
  const formatting = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor?.isActive("bold") || false,
      italic: editor?.isActive("italic") || false,
      list: editor?.isActive("bulletList") || false,
      link: editor?.isActive("link") || false,
      undo: editor?.can().undo() || false,
      redo: editor?.can().redo() || false,
    }),
  });
  const files = useQuery({
    queryKey: ["draft-files", initial.id],
    queryFn: () => request<Attachment[]>("drafts/" + initial.id + "/files"),
  });
  useEffect(() => {
    alive.current = true;
    if (!localRecovery) {
      if (pgp.encrypted) void recovery.drafts.delete(key).catch(() => {});
      return () => {
        alive.current = false;
      };
    }
    void recovery.drafts
      .get(key)
      .then((cached) => {
        if (
          cached &&
          cached.savedAt > Date.parse(baseline.updatedAt) &&
          draftContentKey(cached.draft) !== draftContentKey(baseline)
        )
          setLocal(cached.draft);
      })
      .catch(() => {});
    return () => {
      alive.current = false;
    };
  }, [key, baseline, localRecovery, pgp.encrypted]);
  const plainDraftBody = (body: Omit<Draft, "id" | "updatedAt">) => {
    const out: Record<string, unknown> = { ...body };
    delete out.pgp;
    out.pgp = null;
    return out;
  };
  const save = async (): Promise<Draft> => {
    if (pending.current) {
      await pending.current;
      if (JSON.stringify(current.current) === lastSaved.current) return current.current;
    }
    const snapshot = { ...current.current, revision: version.current },
      { id, updatedAt, ...body } = snapshot;
    void updatedAt;
    if (JSON.stringify(snapshot) === lastSaved.current) return snapshot;
    if (conflict) throw new Error("Choose which copy of this message to keep first.");
    setStatus("saving");
    pending.current = (async () => {
      if (localRecovery)
        await recovery.drafts
          .put({
            key,
            mailboxId: data.mailbox.id,
            generation: data.mailbox.generation,
            draft: snapshot,
            savedAt: Date.now(),
          })
          .catch(() => {});
      try {
        const saved = await request<Draft>("drafts/" + id, "PATCH", plainDraftBody(body));
        pgpStored.current = false;
        client.setQueryData(["draft", data.mailbox.id, data.mailbox.generation, id], saved);
        version.current = saved.revision;
        const unchanged = JSON.stringify(current.current) === JSON.stringify(snapshot);
        const next = unchanged
          ? saved
          : {
              ...current.current,
              revision: saved.revision,
              updatedAt: saved.updatedAt,
            };
        current.current = next;
        lastSaved.current = JSON.stringify(saved);
        if (alive.current) {
          setValue(next);
          setStatus(unchanged ? "saved" : "unsaved");
          setError(null);
        }
        if (unchanged) await recovery.drafts.delete(key);
        return saved;
      } catch (e) {
        if (alive.current) {
          setError(e as Error);
          setStatus("save failed");
          if (e instanceof ApiError && (e.detail.latest || e.detail.code === "draft_conflict")) {
            if (e.detail.latest) {
              setConflict(e.detail.latest);
            } else {
              void request<Draft>(`drafts/${initial.id}`, "GET")
                .then((d) => {
                  if (alive.current) setConflict(d);
                })
                .catch(() => {});
            }
          }
        }
        throw e;
      } finally {
        pending.current = null;
      }
    })();
    return pending.current;
  };
  const saveRef = useRef<() => Promise<Draft>>(async () => initial);
  useEffect(() => {
    saveRef.current = save;
  });
  useEffect(() => registerDraftSaver(initial.id, () => saveRef.current()), [initial.id]);
  const blank = (d: Draft) =>
    !d.to.length &&
    !d.cc.length &&
    !d.bcc.length &&
    !d.subject.trim() &&
    !d.quote &&
    !d.attachmentIds.length &&
    !htmlToPlain(d.html).trim();
  const dropIfBlank = async () => {
    if (!blank(baseline) || !blank(current.current)) return false;
    if (pending.current) await pending.current.catch(() => {});
    await request("drafts/" + initial.id, "DELETE");
    await recovery.drafts.delete(key).catch(() => {});
    return true;
  };
  const dropRef = useRef<() => Promise<boolean>>(async () => false);
  useEffect(() => {
    dropRef.current = dropIfBlank;
  });
  useWindowCloseGuard(async () => {
    if (sending || preparing) throw new Error("Your message is being sent. Wait a moment.");
    if (uploads.some((upload) => upload.state === "uploading"))
      throw new Error("Wait for your files to finish adding, or cancel them.");
    if (Object.values(invalid).some(Boolean)) {
      throw new Error("Finish or clear the address that is not complete.");
    }
    if (!(await dropRef.current().catch(() => false))) await saveRef.current();
  });
  useEffect(
    () => () => {
      void refresh();
    },
    [refresh],
  );
  useEffect(() => {
    if (status !== "unsaved" || conflict || local) return;
    const timer = setTimeout(() => void saveRef.current().catch(() => {}), 800);
    return () => clearTimeout(timer);
  }, [value, status, conflict, local]);
  useEffect(() => {
    const before = (e: BeforeUnloadEvent) => {
      if (JSON.stringify(current.current) !== lastSaved.current) {
        e.preventDefault();
        if (localRecovery)
          void recovery.drafts.put({
            key,
            mailboxId: data.mailbox.id,
            generation: data.mailbox.generation,
            draft: current.current,
            savedAt: Date.now(),
          });
      }
    };
    window.addEventListener("beforeunload", before);
    return () => window.removeEventListener("beforeunload", before);
  }, [key, data.mailbox.id, data.mailbox.generation, localRecovery]);
  useEffect(() => {
    if (pgp.on || !pgpStored.current) return;
    lastSaved.current = "";
    setStatus("unsaved");
  }, [pgp.on]);
  const uploading = uploads.some((upload) => upload.state === "uploading");
  const failed = uploads.filter((upload) => upload.state === "failed");
  const openBilling = () => {
    void saveOpenDrafts()
      .then(() => openHref("/dashboard/billing"))
      .catch((error) =>
        toast.error(
          error instanceof Error ? error.message : "Save your draft before you continue.",
        ),
      );
  };
  const encryptDraft = async (saved: Draft): Promise<Draft> => {
    const { buildEncryptedMime } = await import("@/lib/encryption/pgp");
    const listed = files.data || [];
    const attachments = await Promise.all(
      saved.attachmentIds.map(async (id) => {
        const meta = listed.find((f) => f.id === id);
        return {
          name: meta?.name || "attachment",
          type: meta?.type || "application/octet-stream",
          bytes: await attachmentBytes(id),
        };
      }),
    );
    const html = saved.plain ? null : saved.html + (saved.quote || "");
    const text = html
      ? htmlToPlainText(html)
      : editor?.getText({ blockSeparator: "\n" }) || htmlToPlainText(saved.html);
    const mime = await buildEncryptedMime({
      recipients: [...saved.to, ...saved.cc, ...saved.bcc].map((r) => r.email),
      subject: saved.subject,
      text,
      html,
      attachments,
    });
    const { id, updatedAt, ...body } = saved;
    void updatedAt;
    const next = await request<Draft>("drafts/" + id, "PATCH", {
      ...body,
      ...encryptedDraftField(mime),
    });
    pgpStored.current = true;
    version.current = next.revision;
    lastSaved.current = JSON.stringify(next);
    current.current = {
      ...current.current,
      revision: next.revision,
      updatedAt: next.updatedAt,
    };
    return next;
  };
  const queueOffline = async () => {
    try {
      await queueSend(data.mailbox.id, data.mailbox.generation, {
        ...current.current,
        revision: version.current,
      });
      await recovery.drafts.delete(key).catch(() => undefined);
      useWorkspace.getState().closeDraft(initial.id);
      toast.message("you're offline. VaelMail sends this as soon as you're back online.");
    } catch {
      toast.error("you're offline and the message couldn't be queued. it stays open here.");
    }
  };
  const send = async (dueAt?: string) => {
    if (sending) return;
    if (uploading) {
      toast.error("Wait for your files to finish adding, or cancel them.");
      return;
    }
    if (Object.values(invalid).some(Boolean)) {
      toast.error("One address is not complete. Fix or remove it.");
      return;
    }
    if (!current.current.to.length && !current.current.cc.length && !current.current.bcc.length) {
      toast.error("Add at least one address under To.");
      return;
    }
    if (!data.capabilities.send) {
      setUpgradePrompt(true);
      return;
    }
    if (pgp.on && pgp.missing.length) {
      toast.error(
        "There is no OpenPGP key for " +
          pgp.missing.join(", ") +
          ". Turn off encryption or remove them.",
      );
      return;
    }
    if (pgp.on && current.current.trackOpens) update({ trackOpens: false });
    if (failed.length) {
      const proceed = await new Promise<boolean>((resolve) => {
        fileDecision.current = resolve;
        setFilePrompt(true);
      });
      if (!proceed) return;
      setUploads((s) => s.filter((u) => u.state !== "failed"));
    }
    if (!current.current.subject.trim()) {
      const proceed = await new Promise<boolean>((resolve) => {
        subjectDecision.current = resolve;
        setSubjectPrompt(true);
      });
      if (!proceed) {
        document.getElementById("subject-" + initial.id)?.focus();
        return;
      }
    }
    if (!dueAt && !pgp.on && !onlineManager.isOnline()) {
      await queueOffline();
      return;
    }
    setSending(true);
    try {
      let saved = await save();
      if (
        data.mailbox.settings.attachmentReminder &&
        !saved.attachmentIds.length &&
        promisesAttachment(
          saved.subject,
          saved.html,
          saved.plain,
          data.resources.identities.find((i) => i.id === saved.identityId)?.signature,
        )
      ) {
        const proceed = await new Promise<boolean>((resolve) => {
          attachmentDecision.current = resolve;
          setAttachmentPrompt(true);
        });
        if (!proceed) return;
        if (draftContentKey(saved) !== draftContentKey(current.current))
          throw new Error("Your message changed. Check it and send again.");
      }
      let preparation: SendPreparation | undefined;
      let originalApprovals: {
        id: string;
        hash: string;
      }[] = [];
      {
        for (let attempt = 0; attempt < 31; attempt++) {
          setPreparing(true);
          preparation =
            preparationCache.current?.revision === saved.revision
              ? preparationCache.current
              : await request<SendPreparation>("drafts/" + initial.id + "/prepare-send", "POST", {
                  revision: saved.revision,
                });
          preparationCache.current = preparation;
          setPreparing(false);
          const unresolved = preparation.files.filter((f) => f.status === "original-required");
          if (!unresolved.length) break;
          const decisions = await new Promise<Record<string, "original" | "remove"> | null>(
            (resolve) => {
              preparationDecision.current = resolve;
              setFileChoices({});
              setPreparationPrompt(preparation!);
            },
          );
          if (!decisions) {
            preparationCache.current = null;
            return;
          }
          if (draftContentKey(saved) !== draftContentKey(current.current))
            throw new Error("Your message changed. Check it and send again.");
          const remove = unresolved.filter((f) => decisions[f.id] === "remove").map((f) => f.id);
          if (remove.length) {
            update({
              attachmentIds: current.current.attachmentIds.filter((id) => !remove.includes(id)),
            });
            saved = await save();
            preparationCache.current = null;
            continue;
          }
          originalApprovals = unresolved.map((f) => ({
            id: f.id,
            hash: f.hash,
          }));
          break;
        }
      }
      if (draftContentKey(saved) !== draftContentKey(current.current))
        throw new Error("Your message changed. Check it and send again.");
      if (pgp.on) {
        saved = await encryptDraft(saved);
        {
          preparation = await request<SendPreparation>(
            "drafts/" + initial.id + "/prepare-send",
            "POST",
            { revision: saved.revision },
          );
          preparationCache.current = preparation;
        }
      }
      if (!sendKey.current) sendKey.current = crypto.randomUUID();
      const job = await request<Job>("drafts/" + initial.id + "/send", "POST", {
        key: sendKey.current,
        revision: saved.revision,
        ...(preparation ? { preparationId: preparation.id, originalApprovals } : {}),
        ...(dueAt ? { dueAt } : {}),
      });
      await recovery.drafts.delete(key).catch(() => {});
      closeDraft(initial.id);
      const wait = Math.max(0, Date.parse(job.dueAt) - Date.now());
      const removed = removedLines(preparation?.files || []).join(" ");
      const to = [...saved.to, ...saved.cc, ...saved.bcc];
      const sent =
        to.length === 1
          ? "On its way to " + to[0]!.email + "."
          : "On its way to " + to.length + " people.";
      let undone = false;
      const show = (seconds: number) =>
        toast.success(
          dueAt ? "Message scheduled" : seconds > 0 ? "Sending in " + seconds + " s" : sent,
          {
            id: "send-" + job.id,
            description: removed || undefined,
            duration: seconds > 0 && !dueAt ? Infinity : removed ? 8000 : 5000,
            action:
              seconds > 0 && !dueAt
                ? {
                    label: "Undo",
                    onClick: () => {
                      undone = true;
                      clearInterval(countdown);
                      void request<Draft>("jobs/" + job.id + "/cancel", "POST", {})
                        .then((d) => {
                          useWorkspace.getState().openDraft(d.id);
                          return refresh();
                        })
                        .catch((e) => toast.error(e.message));
                    },
                  }
                : undefined,
          },
        );
      const until = Date.now() + wait;
      const countdown = setInterval(() => {
        const left = Math.ceil((until - Date.now()) / 1000);
        if (left <= 0) clearInterval(countdown);
        if (!undone) show(Math.max(0, left));
      }, 1000);
      if (dueAt || !wait) clearInterval(countdown);
      show(Math.ceil(wait / 1000));
      void refresh().catch(() => {});
    } catch (e) {
      if (offline(e) && !dueAt && !pgp.on) await queueOffline();
      else toast.error((e as Error).message);
    } finally {
      setSending(false);
      setPreparing(false);
    }
  };
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key === "Enter" &&
        (event.target as HTMLElement).closest<HTMLElement>(".wm-compose")?.dataset.draftId ===
          initial.id
      ) {
        event.preventDefault();
        void send();
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  });
  const upload = (file: File, retryId?: string) => {
    const id = retryId || crypto.randomUUID();
    const problem = fileProblem(file.size);
    if (problem) {
      setUploads((s) => [
        ...s.filter((u) => u.id !== id),
        { id, name: file.name, progress: 0, state: "failed", file, reason: problem },
      ]);
      return;
    }
    const xhr = startUpload(file, initial.id, data.mailbox.generation, {
      progress: (progress) =>
        setUploads((s) => s.map((u) => (u.id === id ? { ...u, progress } : u))),
      done: (value) => {
        const f = value as Attachment;
        update({ attachmentIds: [...current.current.attachmentIds, f.id] });
        setUploads((s) => s.filter((u) => u.id !== id));
        void files.refetch();
      },
      fail: (message) => {
        const reason =
          message === "connection lost"
            ? "The connection dropped. Try again."
            : message === "upload failed"
              ? "The file could not be added. Try again."
              : message;
        setUploads((s) => s.map((u) => (u.id === id ? { ...u, state: "failed", reason } : u)));
      },
      cancel: () => setUploads((s) => s.filter((u) => u.id !== id)),
    });
    setUploads((s) => [
      ...s.filter((u) => u.id !== id),
      { id, name: file.name, progress: 0, state: "uploading", file, xhr },
    ]);
  };
  const toggleCopies = (field: "cc" | "bcc", shown: boolean, show: (value: boolean) => void) => {
    const input = document.getElementById(
      "recipient-" + field + "-" + initial.id,
    ) as HTMLInputElement | null;
    if (shown && (current.current[field].length || input?.value.trim())) {
      input?.focus();
      return;
    }
    show(!shown);
    if (!shown)
      setTimeout(
        () => document.getElementById("recipient-" + field + "-" + initial.id)?.focus(),
        0,
      );
  };
  const applyLocal = (d: Draft) => {
    version.current = initial.revision;
    update({ ...d, revision: version.current });
    editor?.commands.setContent(d.editor || d.html);
    if (d.plain) setPlainText(htmlToPlain(d.html));
    setLocal(null);
  };
  const content = (
    <>
      {
        <>
          <div
            className="wm-compose-scroll"
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes("Files")) e.preventDefault();
            }}
            onDrop={(e) => {
              if (e.dataTransfer.files.length) {
                e.preventDefault();
                Array.from(e.dataTransfer.files).forEach((f) => upload(f));
              }
            }}
          >
            <div className="wm-compose-from">
              <ComposeFrom
                id={"from-" + initial.id}
                identities={data.resources.identities}
                value={value.identityId}
                onChange={(identityId) => update({ identityId })}
              />
              <Button aria-expanded={cc} onClick={() => toggleCopies("cc", cc, setCc)}>
                Cc
              </Button>
              <Button aria-expanded={bcc} onClick={() => toggleCopies("bcc", bcc, setBcc)}>
                Bcc
              </Button>
            </div>
            <RecipientField
              name={"to-" + initial.id}
              value={value.to}
              onChange={(to) => update({ to })}
              invalid={invalid.to}
              setInvalid={(to) => setInvalid((s) => ({ ...s, to }))}
            />
            {cc && (
              <RecipientField
                name={"cc-" + initial.id}
                value={value.cc}
                onChange={(cc) => update({ cc })}
                invalid={invalid.cc}
                setInvalid={(cc) => setInvalid((s) => ({ ...s, cc }))}
              />
            )}
            {bcc && (
              <RecipientField
                name={"bcc-" + initial.id}
                value={value.bcc}
                onChange={(bcc) => update({ bcc })}
                invalid={invalid.bcc}
                setInvalid={(bcc) => setInvalid((s) => ({ ...s, bcc }))}
              />
            )}
            <label className="wm-compose-subject">
              <span>Subject</span>
              <input
                id={"subject-" + initial.id}
                aria-label="Subject"
                value={value.subject}
                onChange={(e) => update({ subject: e.target.value })}
              />
            </label>
            {value.plain ? (
              <textarea
                className="wm-plain-editor"
                aria-label="Message, plain text"
                placeholder="Write your message here"
                value={plainText}
                onChange={(e) => {
                  const html = plainToHtml(e.target.value);
                  setPlainText(e.target.value);
                  editor?.commands.setContent(html);
                  update({ html, editor: editor?.getJSON() || null });
                }}
              />
            ) : (
              <EditorContent editor={editor} />
            )}
            {value.quote && (
              <details className="wm-quote">
                <summary>Earlier message included</summary>
                <p className="wm-muted">The message you are answering goes below your reply.</p>
                <Button onClick={() => update({ quote: "" })}>Remove it</Button>
              </details>
            )}
            <ComposeAttachments
              attachments={(files.data || []).filter((f) => value.attachmentIds.includes(f.id))}
              uploads={uploads}
              onRemove={(f) => {
                update({
                  attachmentIds: current.current.attachmentIds.filter((i) => i !== f.id),
                });
                void saveRef
                  .current()
                  .then(() =>
                    f.draftId
                      ? request("attachments/" + f.id, "DELETE").catch((error) => {
                          if (error instanceof ApiError && error.detail.code === "not_found")
                            return;
                          throw error;
                        })
                      : Promise.resolve(),
                  )
                  .then(() => files.refetch())
                  .catch((e) => toast.error(e.message));
              }}
              onRetry={(u) => upload(u.file, u.id)}
              onCancel={(u) => {
                u.xhr?.abort();
                setUploads((s) => s.filter((x) => x.id !== u.id));
              }}
            />
          </div>
          {error && (
            <div className="wm-compose-error" role="alert">
              {error.message}
              <Button onClick={() => void save().catch(() => {})}>Try saving again</Button>
            </div>
          )}
          <FormattingToolbar
            editor={editor}
            formatting={formatting}
            plain={!!value.plain}
            status={status}
            onLink={() => {
              setLinkUrl(editor?.getAttributes("link").href || "");
              setLink(true);
            }}
          />
          <div className="wm-compose-plugins">
            {data.mailbox.settings.stripMetadata &&
              !!(value.attachmentIds.length || uploads.length) && (
                <span role="status">
                  {preparing
                    ? "Removing hidden details…"
                    : "Hidden details are removed from photos and files when you send."}
                </span>
              )}
            {
              <label
                title={
                  value.plain
                    ? "Switch to formatted text to track opens"
                    : "Adds a tiny picture that reports when it is loaded. Some mail apps load it on their own."
                }
              >
                <input
                  type="checkbox"
                  checked={!!value.trackOpens && !value.plain && !pgp.on}
                  disabled={value.plain || sending || pgp.on}
                  onChange={(e) => update({ trackOpens: e.target.checked })}
                />
                Track opens{value.plain ? " (formatted text only)" : ""}
              </label>
            }
            <ComposerPgpToggle pgp={pgp} disabled={sending} />
          </div>
          {!data.capabilities.send && (
            <p className="wm-compose-note">
              You can save this message. Sending needs Plus (€5 a month).
            </p>
          )}
          <div className="wm-compose-footer">
            <div className="wm-row">
              <Button
                primary
                busy={sending}
                disabled={uploading || !!conflict || !!local}
                onClick={() => void send()}
              >
                <PaperPlaneTiltIcon size={17} />
                Send
              </Button>
              <Button
                className="wm-compose-tool"
                aria-label="Send later"
                title="Send later"
                disabled={sending || uploading}
                onClick={() => setSchedule(true)}
              >
                <ClockIcon size={18} />
                <span>Send later</span>
              </Button>
              <Button
                className="wm-compose-tool"
                aria-label="Attach files"
                title="Attach files, up to 10 MB each"
                onClick={() => fileInput.current?.click()}
              >
                <PaperclipIcon size={18} />
                <span>Attach</span>
              </Button>
              <input
                type="file"
                multiple
                hidden
                ref={fileInput}
                onChange={(e) => {
                  Array.from(e.target.files || []).forEach((f) => upload(f));
                  e.target.value = "";
                }}
              />
              <Dropdown
                label="More message options"
                className="wm-compose-more"
                items={[
                  {
                    label: value.plain ? "Use formatted text" : "Use plain text",
                    action: () => {
                      if (!value.plain && editor) {
                        const text = editor.getText({ blockSeparator: "\n" });
                        const html = plainToHtml(text);
                        setPlainText(text);
                        editor.commands.setContent(html);
                        update({ plain: true, html, editor: editor.getJSON() });
                      } else update({ plain: false });
                    },
                  },
                  {
                    label: "Add my signature",
                    action: () => {
                      const signature = data.resources.identities.find(
                        (i) => i.id === value.identityId,
                      )?.signature;
                      if (signature && value.plain) {
                        const text =
                          (plainText ? plainText + "\n" : "") + htmlToPlainText(signature);
                        const html = plainToHtml(text);
                        setPlainText(text);
                        editor?.commands.setContent(html);
                        update({ html, editor: editor?.getJSON() || null });
                      } else if (signature) editor?.chain().focus().insertContent(signature).run();
                      else toast.info("You have no signature yet. Add one in Settings.");
                    },
                  },
                ]}
              >
                <span>More</span>
              </Dropdown>
            </div>
            <Confirm
              title={
                value.subject.trim()
                  ? "Discard “" + value.subject.trim().slice(0, 60) + "”?"
                  : "Discard this draft?"
              }
              description="The draft and its files are removed. You can’t get them back."
              confirm="Discard draft"
              danger
              trigger={(open) => (
                <IconButton label="Discard draft" onClick={open}>
                  <TrashIcon size={18} />
                </IconButton>
              )}
              action={async () => {
                try {
                  if (pending.current) await pending.current;
                  await request("drafts/" + initial.id, "DELETE");
                  await recovery.drafts.delete(key);
                  closeDraft(initial.id);
                  void refresh().catch(() => {});
                } catch (e) {
                  toast.error((e as Error).message);
                  throw e;
                }
              }}
            />
          </div>
        </>
      }
    </>
  );
  return (
    <>
      <div className="wm-compose wm-compose-body" data-draft-id={initial.id}>
        {content}
      </div>
      <Modal
        open={subjectPrompt}
        onClose={() => {
          setSubjectPrompt(false);
          subjectDecision.current?.(false);
        }}
        title="Send without a subject?"
      >
        <div className="wm-modal-actions">
          <Button
            onClick={() => {
              setSubjectPrompt(false);
              subjectDecision.current?.(false);
            }}
          >
            Add a subject
          </Button>
          <Button
            primary
            onClick={() => {
              setSubjectPrompt(false);
              subjectDecision.current?.(true);
            }}
          >
            Send without subject
          </Button>
        </div>
      </Modal>
      <Modal
        open={filePrompt}
        onClose={() => {
          setFilePrompt(false);
          fileDecision.current?.(false);
        }}
        title={
          failed.length === 1
            ? "Send without " + failed[0]!.name + "?"
            : "Send without " + failed.length + " files?"
        }
        description="These files were not added to your message."
      >
        <div className="wm-modal-actions">
          <Button
            onClick={() => {
              setFilePrompt(false);
              fileDecision.current?.(false);
            }}
          >
            Go back
          </Button>
          <Button
            primary
            onClick={() => {
              setFilePrompt(false);
              fileDecision.current?.(true);
            }}
          >
            Send without
          </Button>
        </div>
      </Modal>
      <AttachmentReminderModal
        open={attachmentPrompt}
        onAdd={() => {
          setAttachmentPrompt(false);
          attachmentDecision.current?.(false);
          fileInput.current?.click();
        }}
        onReturn={() => {
          setAttachmentPrompt(false);
          attachmentDecision.current?.(false);
        }}
        onSendAnyway={() => {
          setAttachmentPrompt(false);
          attachmentDecision.current?.(true);
        }}
      />
      <UpgradeModal
        open={upgradePrompt}
        onClose={() => setUpgradePrompt(false)}
        onUpgrade={openBilling}
      />
      <PreparationModal
        prompt={preparationPrompt}
        choices={fileChoices}
        setChoices={setFileChoices}
        onCancel={() => {
          setPreparationPrompt(null);
          preparationDecision.current?.(null);
        }}
        onContinue={() => {
          setPreparationPrompt(null);
          preparationDecision.current?.(fileChoices);
        }}
      />
      <ScheduleModal
        open={schedule}
        onClose={() => setSchedule(false)}
        sendAt={sendAt}
        setSendAt={setSendAt}
        sending={sending}
        production={true}
        onSchedule={() => void send(new Date(sendAt).toISOString())}
      />
      <LinkModal
        open={link}
        onClose={() => setLink(false)}
        url={linkUrl}
        setUrl={setLinkUrl}
        onRemove={
          editor?.isActive("link")
            ? () => {
                editor.chain().focus().extendMarkRange("link").unsetLink().run();
                setLink(false);
              }
            : undefined
        }
        onSubmit={(href) => {
          if (editor?.state.selection.empty && !editor.isActive("link"))
            editor
              .chain()
              .focus()
              .insertContent({
                type: "text",
                text: linkUrl.trim(),
                marks: [{ type: "link", attrs: { href } }],
              })
              .run();
          else editor?.chain().focus().extendMarkRange("link").setLink({ href }).run();
          setLink(false);
        }}
      />
      <RecoveredDraftModal
        open={!!local}
        onUseServer={() => {
          setLocal(null);
          void recovery.drafts.delete(key);
        }}
        onRestore={() => local && applyLocal(local)}
      />
      <ConflictModal
        open={!!conflict}
        onLoadSaved={() => {
          if (!conflict) return;
          current.current = conflict;
          version.current = conflict.revision;
          lastSaved.current = JSON.stringify(conflict);
          setValue(conflict);
          editor?.commands.setContent(conflict.editor || conflict.html);
          if (conflict.plain) setPlainText(htmlToPlain(conflict.html));
          setConflict(null);
          setError(null);
          setStatus("saved");
          void recovery.drafts.delete(key);
        }}
        onSaveCopy={() => {
          const { id, updatedAt, ...body } = current.current;
          void id;
          void updatedAt;
          void request<Draft>("drafts", "POST", body)
            .then((d) => {
              useWorkspace.getState().closeDraft(initial.id);
              useWorkspace.getState().openDraft(d.id);
            })
            .catch((e) => toast.error(e.message));
        }}
      />
    </>
  );
}
