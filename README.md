<div align="center">

<img src="src-tauri/icons/128x128@2x.png" width="96" alt="">

# VaelMail Desktop

Your [VaelMail](https://vaelmail.com) inbox, as an app for Windows, macOS and Linux.

[Install](#install) · [Download](#download) · [Privacy](#privacy) · [Shortcuts](#shortcuts) · [Build it yourself](#build-it-yourself)

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/mail-light.webp">
  <img src="docs/screenshots/mail-dark.webp" alt="The VaelMail window: folders and addresses, the inbox, and an open message">
</picture>

<br><br>

</div>

VaelMail is email without a phone number: your account is a 16-digit number, and nobody asks for your name. This app puts the whole of vaelmail.com on your desktop, then adds what a browser tab can't do. It tells you when mail arrives, works offline, opens email links and lives in your tray.

## Install

**Linux and macOS**

```bash
curl -fsSL https://vaelmail.com/desktop/install.sh | bash
```

**Windows**, in PowerShell

```powershell
irm https://vaelmail.com/desktop/install.ps1 | iex
```

The script picks the right build for your computer. Run it again to update, repair or remove VaelMail. If you'd rather not pipe a script into your shell, [read it first](install.sh) or [download the app yourself](#download).

You need a VaelMail account. [Make one](https://vaelmail.com/register) on the website, then sign in here with your number.

<details>
<summary>Installer options</summary>

<br>

On Linux and macOS, put options after `bash -s --`:

```bash
curl -fsSL https://vaelmail.com/desktop/install.sh | bash -s -- --uninstall
```

| Option        | What it does                                                |
| ------------- | ----------------------------------------------------------- |
| `--yes`       | Use the defaults and ask nothing                            |
| `--appimage`  | Linux only. Install the AppImage, no sudo needed            |
| `--package`   | Linux only. Install the `.deb` or `.rpm`                    |
| `--uninstall` | Remove VaelMail                                             |
| `--purge`     | With `--uninstall`, also delete settings, cache and sign-in |
| `--no-launch` | Don't open VaelMail afterwards                              |

On Windows, `-Quiet` installs without the setup window and `-Uninstall` removes the app:

```powershell
& ([scriptblock]::Create((irm https://vaelmail.com/desktop/install.ps1))) -Quiet
```

</details>

## What it does

<table>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/encrypted-light.webp">
        <img src="docs/screenshots/encrypted-dark.webp" alt="A locked mailbox asking for the mailbox key">
      </picture>
      <h3>A mailbox only you can unlock</h3>
      <p>Turn on encryption and your stored mail is locked with a key only you hold. Lock it when you walk away, and nothing can be read until you type the key.</p>
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/trackers-light.webp">
        <img src="docs/screenshots/trackers-dark.webp" alt="A newsletter with one picture not loaded and one tracker removed">
      </picture>
      <h3>Senders can't watch you read</h3>
      <p>Remote pictures stay off until you ask for them. Tracking pixels are blocked, and mail can't run code.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/fake-sender-light.webp">
        <img src="docs/screenshots/fake-sender-dark.webp" alt="A fake PayPal message with a red warning above the text">
      </picture>
      <h3>Fake senders stand out</h3>
      <p>When a message fails the checks that prove who sent it, a red bar above the text says so. Normal mail gets no badge at all.</p>
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/search-light.webp">
        <img src="docs/screenshots/search-dark.webp" alt="Typing mar finds a message, a person and a setting">
      </picture>
      <h3>Every command from the keyboard</h3>
      <p><kbd>Ctrl</kbd> <kbd>K</kbd> runs any command and finds mail, people, addresses, folders and settings. On a Mac it's <kbd>Cmd</kbd> <kbd>K</kbd>.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/write-light.webp">
        <img src="docs/screenshots/write-dark.webp" alt="Answering a message with the conversation still in view">
      </picture>
      <h3>Write without losing your place</h3>
      <p>An answer opens under the message it belongs to. Open other mail and your draft waits at the bottom of the window. Send now, send later, or take a message back in the seconds after you hit send.</p>
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/aliases-light.webp">
        <img src="docs/screenshots/aliases-dark.webp" alt="A table of addresses with who writes to each one">
      </picture>
      <h3>A different address for every site</h3>
      <p>Your addresses are one table: who writes to each, how much, and whether it's on. If a stranger turns up on the one you gave a shop, pause it. Everything else still arrives.</p>
    </td>
  </tr>
</table>

Being a real app, it also does this:

- **New mail alerts.** Sender and subject stay hidden unless you choose to show them.
- **Offline reading.** Recent mail is kept in an encrypted file. What you send offline leaves when you're back.
- **Tray icon.** Close the window and VaelMail keeps running, with a mark when something is unread.
- **Email links.** Make it your default mail app and `mailto:` links open a new message.
- **Files by drag and drop,** into a message or out of one.
- **Your own proxy,** including Tor over SOCKS5.
- **Portable builds.** Run it from a USB stick. Everything stays in one folder next to the app.
- **Crash recovery.** If the page crashes, it reloads by itself and you stay signed in.

<details>
<summary>More pictures</summary>

<br>

<table>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/openpgp-light.webp">
        <img src="docs/screenshots/openpgp-dark.webp" alt="A decrypted OpenPGP message">
      </picture>
      <br><sub>An OpenPGP message, decrypted on your computer</sub>
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/columns-light.webp">
        <img src="docs/screenshots/columns-dark.webp" alt="The inbox in columns with the message below">
      </picture>
      <br><sub>One line per message, with the message below the list</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/settings-light.webp">
        <img src="docs/screenshots/settings-dark.webp" alt="Settings for this computer">
      </picture>
      <br><sub>Settings for this computer</sub>
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/sign-in-light.webp">
        <img src="docs/screenshots/sign-in-dark.webp" alt="Sign-in screen">
      </picture>
      <br><sub>Signing in</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/security-check-light.webp">
        <img src="docs/screenshots/security-check-dark.webp" alt="Security check with a short code">
      </picture>
      <br><sub>The security check during an attack on the site</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/setup.webp" alt="VaelMail Setup with the install options">
      <br><sub>VaelMail Setup on Windows</sub>
    </td>
  </tr>
</table>

</details>

## Privacy

- **It only talks to VaelMail.** The window can't reach the network at all. Every request goes through the Rust core, which connects to vaelmail.com and nowhere else. The one exception is the update check on GitHub, and you can turn that off.
- **It doesn't report on you.** There are no analytics and no crash reports.
- **Your sign-in is kept in the system keychain,** and so is the key to the offline copy of your mail. Signing out deletes that copy.
- **An encrypted mailbox leaves nothing readable on disk.** Turning on encryption wipes the offline copy. You can allow a new one in the settings.

Encryption has limits worth knowing. It covers mail once it's stored. Our server still sees ordinary email as it arrives, and opens it to show it to you while your mailbox is unlocked. For mail that nobody in between can read, use OpenPGP, which the app supports for reading and writing.

[How the app is built](docs/architecture.md) goes into the details.

## Download

|                         | Installer                                                       | Portable               |
| ----------------------- | --------------------------------------------------------------- | ---------------------- |
| **Windows** 10 and 11   | [.exe][win-x64]                                                 | [.zip][win-x64-zip]    |
| **Windows** 11 on ARM   | [.exe][win-arm]                                                 | [.zip][win-arm-zip]    |
| **macOS** Apple silicon | [.dmg][mac-arm]                                                 | [.zip][mac-arm-zip]    |
| **macOS** Intel         | [.dmg][mac-intel]                                               | [.zip][mac-intel-zip]  |
| **Linux** x64           | [AppImage][lin-x64] · [.deb][lin-x64-deb] · [.rpm][lin-x64-rpm] | [.tar.gz][lin-x64-tar] |
| **Linux** ARM           | [AppImage][lin-arm] · [.deb][lin-arm-deb] · [.rpm][lin-arm-rpm] | [.tar.gz][lin-arm-tar] |

You need macOS 11 or newer on a Mac. Older versions are on the [releases page](https://github.com/vaelmail/vaelmail-desktop/releases).

The Windows and Mac apps and the AppImage update themselves. For a `.deb` or `.rpm`, run the install script again or install the new package. For a portable build, replace the app and keep the `VaelMail Data` folder.

## Signing in

Type your account number. If you've turned on two-step sign-in, add a code from your authenticator app or one of your backup codes.

If you use a passkey, choose **Continue in the browser**. The app and the browser both show a six-digit code. If they match, approve with your passkey and the app signs you in.

## Shortcuts

| Keys                                                       | Action                         |
| ---------------------------------------------------------- | ------------------------------ |
| <kbd>Ctrl</kbd> <kbd>K</kbd>                               | Find a command, mail or person |
| <kbd>↓</kbd> / <kbd>↑</kbd> or <kbd>J</kbd> / <kbd>K</kbd> | Next and previous message      |
| <kbd>Shift</kbd> with the arrows                           | Select several                 |
| <kbd>Ctrl</kbd> <kbd>N</kbd> or <kbd>C</kbd>               | Write a message                |
| <kbd>R</kbd>                                               | Reply                          |
| <kbd>E</kbd>                                               | Archive                        |
| <kbd>Delete</kbd>                                          | Move to Trash                  |
| <kbd>Ctrl</kbd> <kbd>F</kbd> or <kbd>/</kbd>               | Search mail                    |
| <kbd>Ctrl</kbd> <kbd>1</kbd>, <kbd>2</kbd>, <kbd>3</kbd>   | Mail, Addresses, Contacts      |
| <kbd>F10</kbd>                                             | Go to the menu                 |

Press <kbd>?</kbd> for the full list. You can turn the one-key shortcuts off in Settings.

## Build it yourself

You need Node 22, pnpm, stable Rust and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```bash
pnpm install
pnpm tauri dev      # run the app
pnpm tauri build    # build installers for your system
pnpm dev            # just the interface, in a browser, with sample mail
```

To run the real app without an account, start the local server with its sample mailbox:

```bash
pnpm dev:server
VAEL_DEV_ORIGIN=http://127.0.0.1:4010 pnpm tauri dev --features dev-origin
```

Release builds leave `dev-origin` out, so they can't be pointed at another server.

<details>
<summary>Checks</summary>

<br>

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm check:comments
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace --lib
```

On Linux, one more test drives the real app through signing in, reading, sending and encryption. It needs `webkit2gtk-driver`, `gnome-keyring` and `dbus-x11`:

```bash
pnpm build
cargo build -p vaelmail-desktop --features tauri/custom-protocol,dev-origin
pnpm test:native
```

</details>

<details>
<summary>Where things are</summary>

<br>

| Path                  | What's in it                                    |
| --------------------- | ----------------------------------------------- |
| `src`                 | The interface, in React                         |
| `src/styles`          | Colors, controls and layout                     |
| `src/lib/bridge`      | Typed calls from the interface into Rust        |
| `src/lib/bridge/mock` | The sample mailbox                              |
| `crates/vael-client`  | HTTP, live updates and the session              |
| `crates/vael-store`   | Keychain, encrypted cache and settings          |
| `src-tauri`           | The app itself: commands, tray, alerts, updates |
| `installer`           | VaelMail Setup                                  |
| `install.sh`          | Install script for Linux and macOS              |
| `install.ps1`         | Install script for Windows                      |

To publish a release, raise the version and run the Release workflow, or push a `vX.Y.Z` tag. GitHub Actions builds and signs every platform, then publishes.

</details>

## License

You can read the source and use the app for personal, noncommercial purposes under the [PolyForm Strict License 1.0.0](LICENSE). Copying, changing, redistributing or selling it needs written permission.

Icons by [Phosphor](https://phosphoricons.com). Other licenses are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

[win-x64]: https://github.com/vaelmail/vaelmail-desktop/releases/latest/download/VaelMail-windows-x64-setup.exe
[win-x64-zip]: https://github.com/vaelmail/vaelmail-desktop/releases/latest/download/VaelMail-windows-x64-portable.zip
[win-arm]: https://github.com/vaelmail/vaelmail-desktop/releases/latest/download/VaelMail-windows-arm64-setup.exe
[win-arm-zip]: https://github.com/vaelmail/vaelmail-desktop/releases/latest/download/VaelMail-windows-arm64-portable.zip
[mac-arm]: https://github.com/vaelmail/vaelmail-desktop/releases/latest/download/VaelMail-macos-apple-silicon.dmg
[mac-arm-zip]: https://github.com/vaelmail/vaelmail-desktop/releases/latest/download/VaelMail-macos-apple-silicon-portable.zip
[mac-intel]: https://github.com/vaelmail/vaelmail-desktop/releases/latest/download/VaelMail-macos-intel.dmg
[mac-intel-zip]: https://github.com/vaelmail/vaelmail-desktop/releases/latest/download/VaelMail-macos-intel-portable.zip
[lin-x64]: https://github.com/vaelmail/vaelmail-desktop/releases/latest/download/VaelMail-linux-x64.AppImage
[lin-x64-deb]: https://github.com/vaelmail/vaelmail-desktop/releases/latest/download/VaelMail-linux-x64.deb
[lin-x64-rpm]: https://github.com/vaelmail/vaelmail-desktop/releases/latest/download/VaelMail-linux-x64.rpm
[lin-x64-tar]: https://github.com/vaelmail/vaelmail-desktop/releases/latest/download/VaelMail-linux-x64-portable.tar.gz
[lin-arm]: https://github.com/vaelmail/vaelmail-desktop/releases/latest/download/VaelMail-linux-arm64.AppImage
[lin-arm-deb]: https://github.com/vaelmail/vaelmail-desktop/releases/latest/download/VaelMail-linux-arm64.deb
[lin-arm-rpm]: https://github.com/vaelmail/vaelmail-desktop/releases/latest/download/VaelMail-linux-arm64.rpm
[lin-arm-tar]: https://github.com/vaelmail/vaelmail-desktop/releases/latest/download/VaelMail-linux-arm64-portable.tar.gz
