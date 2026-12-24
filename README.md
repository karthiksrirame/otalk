# Otalk

**Otalk** is an invite-only, Windows-first anime & manga tracker with one mixed AniList + MyAnimeList shelf, private clubhouse text chat, and 1:1 voice calls. Built for a small circle of friends — AMOLED true-black UI, free/open-source tech, no subscriptions.

> Status: **v0.1.0 preview**. Local-first; not yet production-ready. See [Known limits](#known-limits).

## What's inside

- **One mixed shelf** — AniList + MyAnimeList entries live side by side with source badges, duplicate merging, and a conflict screen so nothing is silently overwritten. Provider-only fields stay local.
- **Discovery** — AniList search across all formats (TV, movie, OVA, ONA, special, music) with filters, sorting, and a detail view with score/progress editing.
- **MyAnimeList import, no API key** — Pull a public MAL list straight from MyAnimeList's own list feed (anime + manga, paginated), or import a MAL XML export for private lists. Unknown/private usernames get a clear message and fall back to XML export.
- **Share to chat** — Send a title card, a specific episode, or a review card into the clubhouse or a DM; tapping a card opens the detail view.
- **Clubhouse relay** — Tiny dependency-free WebSocket relay embedded in the Electron main process (TCP `47800` by default): invite key, presence, typing, clubhouse chat, 1:1 DMs, call signaling.
- **1:1 voice calls** — WebRTC with free Google STUN plus an embedded TURN relay (`node-turn`, UDP `3478`, relay UDP `49200–49299`) that starts with the host. Strict/carrier NATs are bounced through the host's machine while it is reachable.
- **Windows installer** — Themed NSIS wizard (`Otalk-0.1.0-Setup.exe`): welcome, options, install folder, shortcut choices (Desktop + Start Menu, both on by default, plus "Launch Otalk now"), progress, finish.

## Tech stack

- Electron `45.8.2`, React `19.3.1`, TypeScript `7.1.2`, Vite `8.4.5`, Tailwind CSS `4.3.5`
- `electron-vite` `6.0.0`, `electron-builder` `26.18.0` (NSIS, x64)
- `node-turn` (MIT, pure-JS TURN/STUN relay)
- `@supabase/supabase-js` (auth scaffolding, dormant until credentials are supplied)
- `lucide-react`, `@fontsource-variable/bricolage-grotesque`

## Getting started

Requirements: Node.js 22+ (tested on Node 26.15.1), npm, Windows 10/11 x64 for packaging.

```powershell
npm install
npm run dev        # Electron + Vite dev
npm run typecheck  # node + web TypeScript checks
npm run build      # typecheck + production bundles into out/
npm run dist       # build + NSIS installer into dist/
```

The installer is written to `dist/Otalk-0.1.0-Setup.exe`. Install location is per-user (`%LOCALAPPDATA%\Programs\Otalk`); silent install is supported with `/S`.

No code-signing certificate is required to build: if `CSC_LINK` is not set, electron-builder produces an unsigned installer. The releases in this repo are signed with a self-signed preview certificate (see [Code signing](#code-signing-preview)).

### Environment

Copy `.env.example` to `.env` (never commit `.env`):

- `VITE_SUPABASE_URL` — Supabase project URL.
- `VITE_SUPABASE_PUBLISHABLE_KEY` — Supabase publishable (anon) key.
- `VITE_API_BASE_URL` — optional catalog cache endpoint for later phases.

`VITE_*` values are baked in at build time, so rebuild the installer after changing them. Without them, Otalk runs on the local invite gate and local shelf.

### Voice ports (hosting beyond your LAN)

For friends outside your Wi-Fi, forward these on the host PC (or run the relay on a VPS):

- `TCP 47800` — clubhouse WebSocket relay (also carries call signaling)
- `UDP 3478` — embedded TURN/STUN
- `UDP 49200–49299` — TURN relay media allocations

Optional environment overrides: `OTALK_RELAY_KEY`, `OTALK_TURN_PORT`, `OTALK_TURN_USER`, `OTALK_TURN_PASS`, `OTALK_TURN_MIN_PORT`, `OTALK_TURN_MAX_PORT`, `OTALK_TURN_EXTERNAL_IP`.

## Code signing (preview)

Builds are signed with the self-signed certificate `CN=Otalk Preview` (valid until 2029). The public certificate is at `build/otalk-preview.cer`; import it into **Trusted Root Certification Authorities** and **Trusted Publisher** on another PC to verify the signature locally. This is not a substitute for a paid CA/EV certificate, which is required to clear SmartScreen for the general public. Private keys and `.pfx` files are never committed.

## Known limits

- **Cloud accounts are not wired end-to-end yet.** Supabase OTP sign-in scaffolding exists, but cloud sync, Realtime chat, MAL write-back, and AniList/MAL OAuth login are pending credentials and implementation. The app currently works local-first with the invite gate.
- **Internet calls are untested across real NATs.** TURN relay was verified on localhost with forced-relay ICE (`relay`/`udp` on both sides); real-world NAT traversal depends on the forwarded ports above or a public VPS.
- **MAL public list fetch** depends on MyAnimeList's public `load.json` feed (no API key). It can be slow or rate-limited; XML export remains the fallback for private lists.
- **Preview constants.** The default invite key (`OTALK-2026`) and preview TURN credentials are shared by design for the friends-and-family beta. Override them with environment variables before wider use.
- Windows x64 only for now. Video calls, group calls, and mobile/PWA are later phases.

## Project layout

```text
src/
  main/       Electron main process: window, IPC, AniList/MAL fetchers, relay, TURN
  preload/    Context-bridged window.otalk API
  renderer/   React app (pages, components, call/relay/library contexts)
  shared/     Types shared across processes
build/        Installer theme assets, NSIS include, preview public certificate
```

## License

MIT — see [LICENSE](LICENSE).

Otalk is an independent project and is not affiliated with AniList or MyAnimeList.
