import { isMailboxLockedFailure, reportMailboxLocked } from "@/lib/encryption/lock-state";
import { errorSentence } from "@/lib/error-sentences";
import type { ApiFailure } from "@/lib/mail/types";

export type BridgeFailure =
  | { kind: "offline" }
  | { kind: "sessionEnded" }
  | { kind: "challenge"; retryAfter: number }
  | { kind: "cancelled" }
  | { kind: "status"; status: number }
  | { kind: "invalid"; message: string };

export class ApiError extends Error {
  constructor(
    public status: number,
    public detail: ApiFailure,
  ) {
    super(errorSentence(detail.code, detail.message));
    if (isMailboxLockedFailure(status, detail)) reportMailboxLocked();
  }
}

export class BridgeError extends Error {
  constructor(public failure: BridgeFailure) {
    super(describeFailure(failure));
  }

  get offline(): boolean {
    return this.failure.kind === "offline";
  }

  get cancelled(): boolean {
    return this.failure.kind === "cancelled";
  }
}

function describeFailure(failure: BridgeFailure): string {
  switch (failure.kind) {
    case "offline":
      return "We can't reach VaelMail. Check your internet and try again.";
    case "sessionEnded":
      return "You are signed out. Sign in again.";
    case "challenge":
      return "VaelMail is checking the traffic. Try again in a moment.";
    case "cancelled":
      return "That was cancelled.";
    case "status":
      return `That did not work (${failure.status}). Try again in a moment.`;
    case "invalid":
      return failure.message;
  }
}

export function isBridgeFailure(value: unknown): value is BridgeFailure {
  return typeof value === "object" && value !== null && "kind" in value;
}
