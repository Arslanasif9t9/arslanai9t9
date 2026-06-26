
# Arslan9t9 AI Assistant — Build Plan

A full-stack PWA chat app on TanStack Start + Lovable Cloud (Supabase), with a multi-provider AI fallback engine, splash screen, and a complete admin panel at `/admin9t9/*`.

## Scope confirmation (please review before I build)

This is a large build. To deliver it cleanly, I'd like to confirm a few decisions and call out a few deviations from the spec that are required for security / platform fit. If anything below is wrong, tell me and I'll adjust.

1. **Backend.** I'll use **Lovable Cloud** (managed Supabase under the hood). The spec says "Supabase Edge Functions" — on this stack the equivalent is **TanStack server functions / server routes**, which I'll use instead. AI keys still live server-side only and are never exposed to the browser. Same security guarantee.
2. **Admin auth.** The spec hardcodes `Arslan9t9 / Arslan1257`. Hardcoded admin credentials are a serious security risk (anyone reading the published JS or guessing the URL gets full control of API keys + every user chat). I'll instead:
   - Use Lovable Cloud Auth (email + password) for the admin account.
   - Seed **one** admin user with email `arslan9t9@admin.local` (or an email you give me) and a `user_roles` table with `admin` role.
   - Keep the custom login URL `/admin9t9/login/1257` and dashboard `/admin9t9/dashboard` — but the form authenticates against Supabase Auth, not a hardcoded string.
   - You can set / rotate the password via the standard auth flow.
3. **API key storage.** Stored in the `api_providers` table, server-fetched only. "Encrypted at rest" in the spec → Lovable Cloud encrypts the DB at rest; we will not show the key value back in the UI after save (only last 4 chars), and all provider calls happen server-side.
4. **Conversation history.** Per the spec: stored in **localStorage** on the user side (last 20 messages, 6-hour reset). Also mirrored into the `messages` table so admin can see and reply. One conversation per guest session (no thread list on user side).
5. **Realtime admin replies.** Supabase Realtime subscription on `messages` filtered by `session_id`.
6. **PWA.** Manifest + icons + offline shell via `vite-plugin-pwa` with the guarded registration wrapper (disabled in Lovable preview, enabled in published app). Install prompt banner on mobile.
7. **Default model fallback.** Until you add provider keys in admin, I'll wire the Lovable AI Gateway (`google/gemini-3-flash-preview`) as an implicit final fallback so the app works out of the box. Tell me if you'd rather it just show "unavailable" until you add a key.

## What I'll build

### Backend (Lovable Cloud)
- Enable Cloud.
- Migration creating:
  - `admin_profile` (singleton row)
  - `api_providers` (priority-ordered, `is_active`, `last_status`)
  - `chat_sessions` (`guest_id` unique, `is_blocked`)
  - `messages` (`role` user/assistant/admin, `provider_used`)
  - `app_role` enum + `user_roles` + `has_role()` security-definer fn
- RLS:
  - Anon can `INSERT` into `chat_sessions` / `messages` and `SELECT` rows matching their `guest_id` (passed as request header / matched via session row).
  - `admin` role can do everything.
  - `api_providers` and `admin_profile`: admin-only.
- Storage bucket `profile-pictures` (public read) for the admin profile image.
- Seed: one default `admin_profile` row with the bio defaults from the spec.

### Server functions / routes
- `sendChatMessage({ guestId, messages })` — public server fn:
  1. Upserts `chat_sessions`, rejects if blocked.
  2. Inserts user message.
  3. Loads active providers ordered by priority.
  4. Builds system prompt from `admin_profile`.
  5. Tries each provider in order via a generic OpenAI-compatible adapter (special-cased body shape for Gemini's `generateContent`). Logs `last_status` + `last_used_at`.
  6. Falls back to Lovable AI Gateway if all admin providers fail (toggleable).
  7. Inserts assistant message, returns reply + `provider_used`.
- `testProvider({ id })` — admin-only, runs a "Hello" probe.
- `sendAdminReply({ sessionId, content })` — admin-only, inserts `role=admin` message (realtime delivers it).
- `blockUser / unblockUser` — admin-only.
- Admin CRUD for providers + profile.

### Frontend routes
- `/` — chat (splash on first paint, then chat UI).
- `/admin9t9/login/1257` — login form (public).
- `/_authenticated/admin9t9/dashboard` — stats + recent activity.
- `/_authenticated/admin9t9/chats` — session list + conversation view + admin reply composer (realtime).
- `/_authenticated/admin9t9/profile` — profile editor + image upload.
- `/_authenticated/admin9t9/api-keys` — provider CRUD, reorder, test.
- `/_authenticated/admin9t9/users` — block/unblock.
- `/_authenticated/admin9t9/messages` — direct-message-to-user composer.
- Admin layout uses sidebar (desktop) / bottom tab bar (mobile). Admin routes are code-split (lazy).

### Chat UI
- Built on AI Elements (`conversation`, `message`, `prompt-input`, `shimmer`).
- Dark theme tokens in `src/styles.css` per spec palette (#0A0A0F / #12121A / #6C3DE8→#00C6FF gradient, Inter font via `<link>` in root head).
- User bubble: gradient with high-contrast white text. Assistant bubble: dark glass. Admin reply: amber accent + "arslan9t9 Admin" label + logo avatar.
- Splash screen: 2.5s animated overlay using the generated A9 logo, fades into chat.
- Guest ID: `Guest_XXXX` in localStorage, persists; auto-reset chat after 6h gap with divider; cap to last 20 messages sent to model.
- Typing indicator via `Shimmer` ("Arslan's Assistant is typing...").
- Offline banner + blocked-user state.

### PWA
- `manifest.webmanifest` with name/theme/icons (A9 logo at 192 + 512).
- `vite-plugin-pwa` (`generateSW`, `autoUpdate`, `NetworkFirst` navigations) with the guarded registration wrapper that no-ops in Lovable preview.
- Install prompt bottom-sheet (Android `beforeinstallprompt`) + iOS instruction banner; dismissal stored in localStorage.

### Assets
- Generate the A9 gradient logo (premium tier, transparent PNG) used for: splash, header avatar, AI message avatar (when no admin profile pic), PWA icons.

## Technical notes (for reference)

- All AI calls in server functions; `LOVABLE_API_KEY` ensured via `ai_gateway--create`.
- Provider adapter normalizes to OpenAI chat-completions shape; Gemini path converts messages to `contents` + extracts `candidates[0].content.parts[0].text`.
- Bearer middleware (`attachSupabaseAuth`) appended in `src/start.ts` for admin server fns.
- `_authenticated/route.tsx` is integration-managed; child routes layer an additional `has_role('admin')` check via `beforeLoad` server fn — non-admin authenticated users get redirected.
- Realtime: admin chat view subscribes to `messages` inserts where `session_id = X`; user chat subscribes to its own `session_id` for admin replies.
- No persisted secrets in client; profile picture URL is public storage.

## Deliverable

A working app at `/` (chat) and `/admin9t9/login/1257` (admin), with seeded admin user, schema, RLS, provider fallback engine, splash, PWA install, and realtime admin replies. After you approve, I'll execute the build end-to-end.

**Confirm or correct items 1–7 above (especially #2 admin auth and #7 default fallback), and I'll start building.**
