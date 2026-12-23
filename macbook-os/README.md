# UsmanOS: interactive MacBook portfolio

A macOS desktop in the browser that doubles as **Usman Anwar's** portfolio. React 19, TypeScript, Vite and plain CSS, with no UI library. It is separate from the main site in the repository root.

## Run it

```bash
cd macbook-os
npm install
npm run dev
```

Then open **http://localhost:5173**. `npm run build` type-checks and builds to `dist/`.

### Sending mail

The Mail app posts to `/api/send-email`: a Vite middleware locally, `api/send-email.mjs` on Vercel. It sends two emails: the visitor's message to Usman (`Reply-To` set to the visitor) and a confirmation back to the visitor.

To deliver to real inboxes, create `macbook-os/.env` and restart the dev server:

| Variable | Value |
|---|---|
| `SMTP_USER` | The Gmail address to send from |
| `SMTP_PASS` | A 16-character Gmail App Password |
| `SMTP_HOST`, `SMTP_PORT` | Optional. Default `smtp.gmail.com`, `465` |
| `OWNER_EMAIL` | Optional. Where visitors' messages go |
| `VITE_MAIL_API_URL` | Optional. Base URL of the mail API when it is hosted elsewhere |

Without `SMTP_USER` and `SMTP_PASS`, Nodemailer uses an Ethereal test account and nothing reaches a real inbox.

## What's inside

**The system**

- Boot sequence, lock screen, sleep, restart and shut down, with synthesized sounds.
- Windows that drag, resize, tile, zoom and minimize into the Dock with the genie effect.
- Mission Control, Launchpad, Spotlight with inline maths, and an app switcher.
- Menu bar with real per-app menus, Control Center, Notification Center and banners.
- Desktop icons, widgets, a context menu, and seven wallpapers (two of them live).
- Light and dark appearance and accent colors. Settings persist in `localStorage`.

**The apps**

| App | What it shows |
|---|---|
| Finder | Projects, experience, audits and tech stack, with four views and Quick Look |
| Notes | About Usman, engineering principles, and a scratchpad for visitors |
| Visual Studio Code | Tech stack README, Solidity and Cairo samples |
| Terminal | A zsh-style shell with a virtual file system. Type `help` |
| ChainSec | The PayMate audit: 16 findings by severity, pipeline, focus areas |
| Safari | The live portfolio site, plus GitHub and project pages |
| Spotify | Usman's playlists, driving Now Playing in Control Center |
| Preview | The resume: zoom, find, print |
| Mail | Write to Usman |
| System Settings | Appearance, wallpaper, Dock, sound, Wi-Fi, Focus and more |
| Trash | See for yourself |

## Shortcuts

| Keys | Action |
|---|---|
| ⌘K or Ctrl+K | Spotlight |
| F3 or Ctrl+↑ | Mission Control (also the top-left hot corner) |
| F4 | Launchpad |
| ⌥Tab | App switcher |

## Jumping to a state

Add these to the URL while developing or taking screenshots:

| Parameter | Effect |
|---|---|
| `skip=1` | Skip boot and lock |
| `open=finder,notes` | Open these apps (empty for none) |
| `theme=light` or `dark` | Force appearance |
| `wallpaper=<id>`, `accent=<id>` | Force wallpaper or accent |
| `overlay=spotlight`, `launchpad`, `mission-control`, `about-mac` | Open a full-screen layer |
| `panel=control-center`, `notification-center` | Open a menu bar panel |
| `power=booting`, `locked`, `sleeping`, `off` | Start in a power state |
| `welcome=0` | Suppress the welcome banner |

`window.__os` exposes the store's actions in the console.

## How the code is laid out

| Path | Contents |
|---|---|
| `src/os/` | The state store (`useOS`, `os.*`), the app registry, motion tokens, window motion |
| `src/components/` | The system UI: menu bar, Dock, windows, overlays, lock screen, desktop |
| `src/components/ui/Menu.tsx` | The one native menu used everywhere |
| `src/apps/` | One file per app, with its parts in a folder beside it. Each app loads as its own chunk |
| `src/data/` | Portfolio content, wallpapers and music. Edit these to change what the apps say |
| `src/styles/` | `tokens.css` for design tokens, then one stylesheet per area |
| `server/`, `api/` | The mailer and its Vercel function |

Two conventions to know when adding an app:

- Register it in `src/os/apps.ts`. With `chrome: 'unified'` it draws its own toolbar under the traffic lights and marks the drag area with `data-window-drag`.
- To restart, shut down or log out, call `requestPower` in `components/menubar/powerPrompt.ts` so the visitor is asked first.
