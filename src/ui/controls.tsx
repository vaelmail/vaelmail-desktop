import { useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Menu } from "@base-ui/react/menu";
import { Tooltip } from "@base-ui/react/tooltip";
import { CheckIcon, CircleNotchIcon, XIcon } from "@phosphor-icons/react";
import clsx from "clsx";
import { useWindowCloseGuard } from "@/shell/close-guard";
import { AppLink } from "@/shell/app-link";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  primary?: boolean;
  danger?: boolean;
  busy?: boolean;
};

export function Button({ children, primary, danger, busy, className, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      {...props}
      disabled={props.disabled || busy}
      className={clsx("wm-button", primary && "primary", danger && "danger", className)}
    >
      {busy && <CircleNotchIcon className="wm-spin" size={16} />}
      {children}
    </button>
  );
}

export function IconButton({
  label,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        render={
          <button
            type="button"
            {...props}
            aria-label={label}
            className={clsx("wm-icon", props.className)}
          />
        }
      >
        {children}
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Positioner className="wm-tooltip-positioner" sideOffset={4}>
          <Tooltip.Popup className="wm-tooltip">{label}</Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  wide = false,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  wide?: boolean;
  className?: string;
}) {
  const popup = useRef<HTMLDivElement>(null);
  useWindowCloseGuard(() => {
    if (open) throw new Error("Finish or cancel the open dialog first.");
  });
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="wm-backdrop" />
        <Dialog.Popup
          ref={popup}
          className={clsx("wm-dialog", wide && "wide", className)}
          initialFocus={() =>
            popup.current?.querySelector<HTMLElement>(
              "input:not([type=checkbox], [type=radio], [disabled], [readonly]), textarea",
            ) ?? popup.current
          }
        >
          <div className="wm-modal-heading">
            <div>
              <Dialog.Title className="wm-title">{title}</Dialog.Title>
              {description && (
                <Dialog.Description className="wm-muted">{description}</Dialog.Description>
              )}
            </div>
            <Dialog.Close className="wm-icon" aria-label="Close">
              <XIcon size={16} />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export type MenuEntry = {
  label: string;
  action: () => void;
  danger?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  checked?: boolean;
};

export function Dropdown({
  label,
  children,
  items,
  className,
}: {
  label: string;
  children: ReactNode;
  items: (MenuEntry | "-")[];
  className?: string;
}) {
  return (
    <Menu.Root>
      <Menu.Trigger className={clsx("wm-icon", className)} aria-label={label}>
        {children}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner className="wm-menu-positioner" sideOffset={4} align="end">
          <Menu.Popup className="wm-menu">
            {items.map((item, index) =>
              item === "-" ? (
                <Menu.Separator key={index} className="wm-menu-separator" />
              ) : item.checked !== undefined ? (
                <Menu.CheckboxItem
                  key={index}
                  className="wm-menu-item"
                  checked={item.checked}
                  onCheckedChange={item.action}
                  disabled={item.disabled}
                  closeOnClick
                >
                  <span className="wm-menu-tick" aria-hidden>
                    {item.checked && <CheckIcon size={14} />}
                  </span>
                  {item.label}
                </Menu.CheckboxItem>
              ) : (
                <Menu.Item
                  key={index}
                  className={clsx("wm-menu-item", item.danger && "danger")}
                  disabled={item.disabled}
                  onClick={item.action}
                >
                  {item.icon}
                  {item.label}
                </Menu.Item>
              ),
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function Empty({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="wm-empty">
      <h2>{title}</h2>
      {description && <p>{description}</p>}
      {children}
    </div>
  );
}

export function Failure({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <div className="wm-empty" role="alert">
      <h2>This did not load</h2>
      <p>{error.message}</p>
      <Button onClick={retry}>Try again</Button>
    </div>
  );
}

export function Loading({ what = "Loading…" }: { what?: string }) {
  return (
    <p className="wm-loading" role="status" aria-busy="true">
      {what}
    </p>
  );
}

type ConfirmProps = {
  title: string;
  description: string;
  confirm: string;
  danger?: boolean;
  action: () => Promise<unknown>;
} & (
  | { trigger: (open: () => void) => ReactNode; open?: never; onClose?: never }
  | { trigger?: never; open: boolean; onClose: () => void }
);

export function Confirm({
  title,
  description,
  confirm: confirmLabel,
  danger = false,
  trigger,
  action,
  open: controlled,
  onClose,
}: ConfirmProps) {
  const [own, setOwn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const open = controlled ?? own;
  const close = () => {
    setError("");
    setOwn(false);
    onClose?.();
  };

  const confirm = async () => {
    setBusy(true);
    try {
      await action();
      close();
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {trigger?.(() => setOwn(true))}
      <Modal
        open={open}
        onClose={() => {
          if (!busy) close();
        }}
        title={title}
        description={description}
      >
        {error && (
          <p className="wm-field-error" role="alert">
            {error}
          </p>
        )}
        <div className="wm-modal-actions">
          <Button disabled={busy} onClick={close}>
            Cancel
          </Button>
          <Button danger={danger} primary={!danger} busy={busy} onClick={() => void confirm()}>
            {confirmLabel}
          </Button>
        </div>
      </Modal>
    </>
  );
}

export const MailLink = AppLink;
