import type { ReactNode } from "react";
import { settingId } from "@/lib/mail/settings-registry";
import { VaelSelect } from "./select";

export function Set({
  title,
  id,
  help,
  action,
  children,
}: {
  title: string;
  id?: string;
  help?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="wm-set" id={id ?? settingId(title)} tabIndex={-1}>
      <header>
        <h2>{title}</h2>
        {action}
      </header>
      {help && <p className="wm-help">{help}</p>}
      {children}
    </section>
  );
}

export function SettingRow({
  title,
  description,
  anchor,
  children,
}: {
  title: string;
  description?: ReactNode;
  anchor?: string;
  children: ReactNode;
}) {
  return (
    <div className="wm-line" id={settingId(anchor ?? title)} tabIndex={-1}>
      <div>
        <h3>{title}</h3>
        {description && <p>{description}</p>}
      </div>
      <div className="wm-line-control">{children}</div>
    </div>
  );
}

export function SwitchRow({
  title,
  description,
  anchor,
  checked,
  disabled,
  onChange,
}: {
  title: string;
  description?: ReactNode;
  anchor?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => unknown;
}) {
  return (
    <SettingRow title={title} description={description} anchor={anchor}>
      <input
        className="wm-switch"
        type="checkbox"
        role="switch"
        aria-label={title}
        checked={checked}
        disabled={disabled ?? false}
        onChange={(event) => void onChange(event.target.checked)}
      />
    </SettingRow>
  );
}

export function SelectRow<T extends string | number>({
  title,
  description,
  anchor,
  value,
  options,
  onChange,
}: {
  title: string;
  description?: ReactNode;
  anchor?: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => unknown;
}) {
  return (
    <SettingRow title={title} description={description} anchor={anchor}>
      <VaelSelect
        aria-label={title}
        value={String(value)}
        onChange={(event) => {
          const option = options.find(([entry]) => String(entry) === event.target.value);
          if (option) void onChange(option[0]);
        }}
      >
        {options.map(([entry, label]) => (
          <option value={String(entry)} key={String(entry)}>
            {label}
          </option>
        ))}
      </VaelSelect>
    </SettingRow>
  );
}

export function ChoiceRow<T extends string>({
  title,
  anchor,
  value,
  options,
  onChange,
}: {
  title: string;
  anchor?: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => unknown;
}) {
  return (
    <SettingRow title={title} anchor={anchor}>
      <div className="wm-choices" role="group" aria-label={title}>
        {options.map(([entry, label]) => (
          <button
            type="button"
            key={entry}
            aria-pressed={entry === value}
            onClick={() => void onChange(entry)}
          >
            {label}
          </button>
        ))}
      </div>
    </SettingRow>
  );
}
