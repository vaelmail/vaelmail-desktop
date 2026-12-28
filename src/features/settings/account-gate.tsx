import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { AccountContext } from "@/features/dashboard/context";
import { useMail } from "@/features/mailbox/context";
import type { AccountActionResult, AccountSnapshot } from "@/lib/account";
import { ApiError } from "@/lib/mail/client";
import { Button, Failure, Loading } from "@/ui/controls";

export function AccountGate({ children }: { children: ReactNode }) {
  const { data, request, refresh } = useMail();
  const [busy, setBusy] = useState(false);
  const account = useQuery({
    queryKey: ["account", data.mailbox.id, data.mailbox.generation],
    queryFn: () => request<AccountSnapshot>("/api/account"),
  });

  if (!account.data) {
    return account.error ? (
      <Failure error={account.error} retry={() => void account.refetch()} />
    ) : (
      <Loading what="Loading your account…" />
    );
  }

  const { revision } = account.data;
  const action = async (body: Record<string, unknown>) => {
    setBusy(true);
    try {
      const result = await request<AccountActionResult>("/api/account", "POST", {
        ...(body.type === "purchase" ? {} : { revision }),
        ...body,
      });
      await refresh();
      return result;
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) await refresh();
      throw error;
    } finally {
      setBusy(false);
    }
  };

  return (
    <AccountContext.Provider value={{ account: account.data, busy, action }}>
      {account.error && (
        <div className="wm-notice" role="alert">
          <p>We could not refresh your account. You see what was loaded last.</p>
          <Button onClick={() => void account.refetch()}>Try again</Button>
        </div>
      )}
      {children}
    </AccountContext.Provider>
  );
}
