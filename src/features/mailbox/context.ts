import { createContext, useContext } from "react";
import type { Bootstrap, Draft, Settings } from "@/lib/mail/types";
import type { SaveSnapshot } from "@/lib/mail/settings-writer";

export type MailState = {
  data: Bootstrap;
  refreshing: boolean;
  lastSync: number | null;
  refresh: () => Promise<void>;
  request: <T>(path: string, method?: string, body?: unknown) => Promise<T>;
  compose: (initial?: Partial<Draft>) => Promise<void>;
  setSettings: (patch: Partial<Settings>) => Promise<void>;
  settingsSave: SaveSnapshot;
  retrySettings: () => Promise<void>;
};

export const MailContext = createContext<MailState | null>(null);

export function useMail(): MailState {
  const value = useContext(MailContext);
  if (!value) throw new Error("missing mailbox");
  return value;
}

export function useOptionalMail(): MailState | null {
  return useContext(MailContext);
}
