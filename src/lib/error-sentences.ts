const sentences: Record<string, string> = {
  account_inactive: "This account is not active. Write to vael-support@vael.email.",
  active_invoice_exists: "You already have an open payment. Finish it or stop it first.",
  address_unavailable: "That address is already taken. Try another one.",
  alias_daily_limit: "You have made a lot of new addresses today. Try again tomorrow.",
  alias_limit:
    "You have used all your addresses of this kind. Delete one you no longer need, or get Plus for more.",
  attachment_limit: "That is too much for one message. Remove a file and try again.",
  authorization_expired: "This took too long. Please start again.",
  bulk_limit: "That is too many messages at once. Select fewer and try again.",
  cannot_cancel_order: "This payment can no longer be stopped. We may already see your money.",
  checkout_unavailable: "Payments are not available right now. Try again in a few minutes.",
  connection_limit: "Too many windows are open. Close one and try again.",
  credential_limit: "You have the most app passwords allowed. Remove one first.",
  deletion_confirmation_required: "Please confirm the deletion first.",
  dns_check_unavailable: "We could not check your domain right now. Try again in a few minutes.",
  dns_not_ready:
    "We can't see the new domain records yet. This can take a few hours. Check again later.",
  domain_associated: "Another service already uses this domain.",
  domain_limit: "You have used all your own domains. Remove one first.",
  draft_conflict: "This draft was changed somewhere else.",
  draft_queued: "This message is already on its way out, so it can't be changed.",
  draft_write_failed: "We could not save your draft. Keep this window open and try again.",
  duplicate_send: "This message was already sent. Look in Sent before you send it again.",
  export_busy: "Another copy is being made right now. Try again in a few minutes.",
  export_in_progress: "Your copy is already being made.",
  folder_exists: "You already have a folder with that name.",
  folder_limit: "You have the most folders allowed. Delete one first.",
  form_already_submitted: "This was already sent. Check before you try again.",
  image_too_large: "That picture is too big.",
  invalid_address: "That name is not allowed. Use 3 to 32 small letters or numbers.",
  invalid_credentials:
    "The account number or the code is not right. If you just used this code, wait about 30 seconds for the next one.",
  invalid_domain: "Enter only the domain, like example.com.",
  invalid_email: "That is not a complete email address.",
  invalid_json: "Something went wrong. Reload the page and try again.",
  invalid_request: "Something in the form is missing or not right. Check it and try again.",
  invalid_time: "Pick a time in the future.",
  link_expired: "This link is too old. Ask for a new one.",
  mailbox_busy: "Your mailbox is busy. Try again in a moment.",
  mailbox_changed: "Your mailbox changed in the meantime. Reload the page.",
  mailbox_full: "Your mailbox is full. Delete some mail, or get Plus for more space.",
  mailbox_key_invalid: "That key does not match.",
  mailbox_locked: "Your mailbox is locked. Unlock it with your key first.",
  mailbox_unavailable: "We can't reach your mailbox right now. Try again in a minute.",
  message_changed: "This message changed in the meantime. Open it again.",
  message_too_large: "This message is too big to send. Remove a file and try again.",
  move_to_trash_first: "Move it to Trash first. Then you can delete it for good.",
  network_error: "We can't reach VaelMail. Check your internet and try again.",
  not_found: "We could not find that. It may have been deleted.",
  order_expired: "This payment ran out of time. Start a new one.",
  order_limit: "You have started a lot of payments. Wait a while and try again.",
  passkey_declined: "Your device did not confirm it. Try again.",
  passkey_limit: "You have the most passkeys allowed. Remove one first.",
  pgp_key_missing: "There is no OpenPGP key for one of the people you write to.",
  plus_required: "This needs Plus.",
  provider_unavailable: "The payment service is not answering. Try again in a few minutes.",
  recipient_limit: "That is too many people for one message.",
  request_too_large: "That is too big.",
  resource_limit: "You have reached the limit. Delete one you no longer need.",
  save_and_verify_required: "Enter the 16 digits you saved.",
  security_changed:
    "Your security settings changed in the meantime. Reload the page and start again.",
  sending_unavailable: "Sending is not working right now. Your draft is safe. Try again later.",
  service_unavailable: "This is not working right now. Try again in a minute.",
  shared_sender_domain: "Many different people use this address ending, so it cannot be a service.",
  submission_not_accepted: "This message was not accepted for sending. Your draft is still here.",
  too_many_attempts: "Too many tries. Wait a few minutes, then try again.",
  totp_already_enabled: "The second step is already on.",
  two_factor_not_enabled: "The second step is not on.",
  undo_expired: "It is too late to undo this.",
  upload_failed: "The file could not be added. Try again.",
  upload_limit: "Files can be up to 10 MB each.",
  verification_expired: "This took too long. Please start again.",
};

const plain = (value: string) => value.replace(/_/g, " ").trim().toLowerCase();

export function errorSentence(code: unknown, message?: unknown): string {
  const key = typeof code === "string" ? code : "";
  const text = typeof message === "string" ? message.trim() : "";
  if (key && text && plain(text) !== plain(key)) return text;
  if (key && Object.hasOwn(sentences, key)) return sentences[key]!;
  return "That did not work. Try again in a moment.";
}

export const knownErrorCodes = Object.keys(sentences);
