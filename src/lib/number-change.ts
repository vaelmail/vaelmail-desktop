export const numberChangeUnsure =
  "We could not tell if the change went through. Keep BOTH numbers. Try the new one first when you sign in, then the old one.";

export function answerLost(error: unknown): boolean {
  if (!(error instanceof Error && "status" in error)) return true;
  return Number((error as { status?: number }).status) >= 500;
}
