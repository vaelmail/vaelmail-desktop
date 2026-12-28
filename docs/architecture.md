# Architecture

## Layers

1. **Interface** (`src`): the window (`src/shell`) and what it shows (`src/features`). State lives in
   React Query for mail data and in small zustand stores for the window. Styles are plain CSS in
   `src/styles`, built on `tokens.css`.
2. **Bridge** (`src/lib/bridge`): typed wrappers around Tauri commands and events. One tagged error
   type separates transport failures from HTTP responses.
3. **Rust core** (`crates/vael-client`): everything that touches the network.
4. **Store** (`crates/vael-store`): keychain secrets, the SQLCipher cache, draft recovery and desktop
   settings.
5. **Application** (`src-tauri`): command handlers, custom protocols, tray, badge, notifications,
   deep links and the updater.

## The window

From top to bottom: menu bar and window controls, one toolbar, then the folder pane, the list and the
message next to each other, and a status bar.

- `src/shell/commands.ts` is the one table of commands: label, shortcut, whether it can run now and
  what it does. The menu bar, the toolbar, the command finder (Ctrl K) and the keys all read it. To add
  a command, add it there and name it in `menus`.
- On macOS the same table fills the system menu (`src/shell/mac-menu.ts`) and the menu bar in the
  window is left out.
- The mail view tells the window what is open or selected through `src/shell/mail-controls.ts`, and
  runs the commands it is sent.
- Pane sizes and where a message opens are kept on this computer in `src/shell/layout.ts`.
- Drafts stay mounted and are placed over the reading pane by `src/shell/drafts.tsx`. An answer takes
  the lower part while its conversation is open. Opening another message sets a draft aside, and the
  status bar brings it back.
- `src/lib/desktop/registry.ts` maps every link to a page. Old links, also those the server sends, are
  redirected there.

### Rules for the interface

- Colours, text sizes, corners and row heights come from `tokens.css`. There are five text sizes and
  two weights.
- Green means the current selection, unread mail or the main button. Red and amber mean trouble.
- One filled button per view. Icons only in the toolbar, the folder pane and small state marks.
- A setting gets a caption only when the choice has a consequence the label does not say.
- Nothing that a key triggers is animated.

## Why the webview has no network access

VaelMail authenticates browsers with a host-only cookie and requires the request origin to be exactly
`https://vaelmail.com`. A webview served from a custom scheme cannot satisfy that, and a page
that could would also be able to leak mail. The Rust core sends the required headers itself and the
Content Security Policy forbids every other connection.

## Requests

`api_request` prefers the realtime WebSocket for allowlisted routes because that channel carries the
replay-safe operation id. Anything the socket cannot carry falls back to HTTPS. Writes are never
replayed automatically; an unconfirmed write surfaces as `operation_uncertain`.

## Realtime

The socket runs in Rust for the whole signed-in session, including while the window is hidden. A
snapshot updates the tray badge and triggers notifications, then is forwarded to the interface, which
applies it to its query cache. When the socket is down the core polls over HTTPS instead.

The task is supervised: if it ever panics it is started again after 30 seconds, and the core polls
until then. The interface asks for the current status with `realtime_status` once it listens, because
the first status event can be older than the listener. `crates/vael-client/src/tls.rs` picks the rustls
provider for the whole process. Two providers are compiled in through different dependencies, and
without a choice rustls panics on the first WebSocket connection.

## Changes show at once

`src/lib/mail/optimistic.ts` applies archive, trash, star, read and label changes to the query cache
before the server answers, and returns a function that puts everything back when it refuses.

## Message rendering

Sanitized message HTML is published to Rust and loaded in a sandboxed frame from the
`vaelframe://` scheme. The document carries its own Content Security Policy, so it does not inherit
the application policy. Remote images are fetched by Rust after the user grants them and handed to the
frame as data URLs.

Never animate the message frame itself, not even its opacity. WebKitGTK then often leaves the frame
unpainted when the reader scrolls while the message loads.

## Offline cache

Recent mail lists, threads and account data are written to a SQLCipher database keyed by a random
secret in the system keychain. An encrypted mailbox is not cached unless the user opts in: `cache_open` destroys
the file as soon as the mailbox counts as encrypted. Locking the mailbox also drops the open threads
from memory. The cache is deleted on sign-out, session end and account deletion. Without a keychain the cache is disabled and
the session lives in memory only.

## Passkey sign-in

WebAuthn assertions are bound to vaelmail.com, so the app hands the ceremony to the browser. After
`start` reports a passkey, `session_passkey_start` sends `{action:"desktop-handoff"}` with the pending
login cookie. The API stores a browser capability and a redeem capability in Redis for five minutes,
bound to a hash of that cookie, and returns both with a six-digit code. Rust keeps the redeem
capability and opens `https://vaelmail.com/desktop/passkey#<browser capability>`. The page shows the
code, runs the assertion and finishes the pending login on the server. The app polls
`/api/desktop/handoff` with the redeem capability; the API answers with the session cookie only when
the binding matches, so a leaked link alone cannot sign anyone in.

Sensitive changes use the same handoff with kind `action`. The app posts the change it is about to
make to `/api/account/desktop-passkey`, which returns a passkey ceremony bound to this session and
to a hash of that exact request. The browser signs it and the app polls with `kind: "action"`,
receiving the proof only when its session matches. The frontend does this transparently: any POST
whose `factor` is `@passkey` is rewritten by `src/lib/bridge/passkey.ts` and the code is shown by
`src/shell/passkey-prompt.tsx`.

## Notifications

`src-tauri/src/notify.rs` shows notifications through `notify-rust` and waits for the response on
a background thread, so a click opens the window and the thread it is about (toast activation on
Windows, the `default` action on Linux, the delegate callback on macOS).

## Offline sending

When the network is down, sending stores the draft as a recovery record with an `:outbox:` key
instead of failing. `OutboxRunner` replays the save, prepare and send steps once the connection is
back, with the record key as the idempotency key. A draft that changed elsewhere, or needs a file
decision, is reopened for review instead of being sent.

## Portable mode

`src-tauri/src/portable.rs` looks for `VaelMail.portable` next to the executable, the AppImage or the
`.app` bundle. When present, settings, data, logs and the web view profile move into `VaelMail Data`
beside it, secrets go to a file there instead of the keychain, window state is not persisted, and
autostart, the mail handler and the updater are turned off.

## Graphics and crashes on Linux

WebKitGTK draws through the GPU driver, and some drivers crash it. Three things keep that from taking
the app down:

- `src-tauri/src/graphics.rs` runs before the web view starts. It turns off explicit sync for NVIDIA on
  Wayland and the DMA-BUF renderer for NVIDIA on X11. After an unclean exit of the same version it uses
  the safe path for every card. **Settings, This computer, Graphics** overrules it.
- `src-tauri/src/recovery.rs` reloads the page when its process dies, up to three times a minute.
- The interface uses plain CSS animations. View transitions take GPU snapshots of the page and are
  not used.

## Local server and native test

`scripts/dev-server.mjs` serves the sample mailbox from `src/lib/bridge/mock` over HTTP and WebSocket.
The cargo feature `dev-origin` lets the client talk to it through `VAEL_DEV_ORIGIN`, for loopback
addresses only. `tests/native` drives the real Linux app through WebKitWebDriver with it, and CI runs
that on every change. Release builds never enable the feature.
