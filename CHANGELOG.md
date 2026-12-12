# Changelog

All notable changes to **SSE Accounts Web** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [3.7.3] - 2026-12-12

### Added
- **Role-Based GitHub URL Visibility (`src/lib/ecosystem-apps.ts`, `/api/apps`, `/api/admin/studio-apps`, `AppForm.tsx`, `src/app/page.tsx`):**
  - Added per-app `githubVisibility` (`admins` default, `roles`, `signed_in`, `public`) and `githubAllowedRoles` controls in Studio → Apps so only authorized members (Admins/Head by default, or specific chosen roles) can view an app's GitHub repository URL.
  - Enforced visibility strictly server-side in `GET /api/apps` (with `Cache-Control: private, no-store` and `Vary: Cookie`) and in `src/app/page.tsx` SSR so restricted GitHub URLs are never exposed to unauthorized visitors, and updated `/apps` to fetch with credentials and refresh on auth changes.

### Fixed
- **Studio Apps URL Wrapping & SVG Icons (`src/app/studio/apps/page.tsx`):** Replaced `break-all` on app website and GitHub URLs with single-line `truncate` flex layouts so long domains never wrap a trailing character onto a new line or misalign the external-link icon; added `app.iconSvg` rendering for custom SVG Studio icons and a visibility indicator badge on GitHub links.
- **Cleaner `/apps` Cards (`src/app/apps/page.tsx`):** Removed the `Pinned` badge from `/apps` cards to give domain names proper breathing room on mobile, and added clear (`X`) buttons to search boxes on `/apps` and `/studio/apps`.

### Changed
- Updated `package.json`, `package-lock.json`, and `/api/endpoints` version to `3.7.3`.

## [3.7.2] - 2026-12-12

### Fixed
- **Custom Portal Tag Filter Dropdown (`src/components/AppTagFilterDropdown.tsx`, `/apps`, `/studio/apps`):** Replaced native HTML `<select>` tag filters on both the public `/apps` directory and **Studio → Apps** with a custom portal-rendered dropdown matching the SSE theme across mobile and desktop (with tag counts, optional search, and active checkmarks).
- **Light Mode Tag Contrast (`src/app/globals.css`, `src/components/studio/AppTagCombobox.tsx`):** Mapped `.text-indigo-200` and `.text-indigo-100` to `var(--accent-400)` in `globals.css` and updated `AppTagCombobox` selected pill and create button text styling so tags render crisply in Light Mode as well as Dark Mode.

### Changed
- Updated `package.json`, `package-lock.json`, and `/api/endpoints` version to `3.7.2`.

## [3.7.1] - 2026-12-12

### Added
- **Creatable App Tag Dropdown (`src/components/studio/AppTagCombobox.tsx`, `src/lib/ecosystem-apps.ts`):**
  - Replaced the plain text tag input in **Studio → Apps** (`AppForm.tsx`) with a searchable, creatable dropdown matching SSE Icons' combobox UX.
  - Automatically scans all apps in MongoDB (`collectAppTagsFromApps`) to gather and deduplicate every existing tag (e.g. `Discord App`, `SSE Central SSO`, `Study`) along with app usage counts, returned via `availableTags` in `GET /api/admin/studio-apps` and `GET /api/apps`.
  - Typing a tag that does not exist yet reveals a 1-click **`+ Create "<tag>"`** button (also triggered via `Enter`) that adds and selects it immediately.
- **Tag Filter Dropdowns (`src/app/studio/apps/page.tsx`, `src/app/apps/page.tsx`):** Added tag filter dropdowns with per-tag counts across both Studio Apps and the public `/apps` directory.

### Changed
- Updated `package.json`, `package-lock.json`, and `/api/endpoints` version to `3.7.1`.

## [3.7.0] - 2026-12-11

### Added
- **Reserved `SSE` Branding Policy & Owner Approval Workflow (`src/lib/sse-branding.ts`)**:
  - Restricted regular accounts from using `"SSE"` (including mixed-case, spaced/punctuated forms like `S.S.E` / `s_s_e`, Unicode lookalikes, and zero-width bypasses) in Display Name, Username, and Bio across sign-up, profile updates, and Better Auth user hooks while permitting common everyday English words.
  - Added user request endpoints (`/api/account/sse-request`) and an **SSE Brand Name Permission** card in `/account` so users can request permission from the Owner (with desired profile fields and reason) or cancel a pending request.
  - Added Owner review endpoints (`/api/admin/sse-requests`), an **SSE Requests** tab with pending badge counter in `/admin/users`, optional automatic profile application on approval, email notifications, and a direct **Grant SSE / Revoke SSE** toggle inside the User Editor modal.
- **GitHub Repository URLs for Ecosystem Apps**:
  - Added optional `githubUrl` support across `src/lib/ecosystem-apps.ts`, `/api/admin/studio-apps`, `/api/apps`, and Studio's `AppForm` (accepting full GitHub URLs or `owner/repo` shorthand).
  - Displayed clickable GitHub repository links in `/studio/apps`, **GitHub** buttons on `/apps` directory cards, and GitHub repo icon links on homepage app cards.

### Changed
- **API & Frontend Performance Overhaul**:
  - Enabled Better Auth encrypted JWE cookie caching (`maxAge: 60`) for read routes while enforcing strict live-DB session verification (`getStrictAuthSession` / `getStrictRealAuthSession`) across all `/api/admin/*` routes and sensitive `/api/account/*` mutations.
  - Added non-blocking cold-start MongoDB index initialization, replaced sequential role/badge/scope seeding loops with `bulkWrite`, added 60-second in-memory caches with write invalidation, and collapsed the `/api/admin/users` per-user session count N+1 queries into a single aggregation.
  - Offloaded non-critical security logs, social username backfills, new-device alert emails, and `/api/email` delivery logging via Next.js `after()`; added CDN `Cache-Control` headers to public metadata endpoints (`/api/apps`, `/api/svgs`, `/api/scopes`, `/api/endpoints`) and a 60-second per-user cache on Discord guild fetches.
  - Stopped `AuthContext` from refetching `/api/me` on every route change, deduplicated `AppLauncher` requests, debounced `GlobalNetworkMonitor`, and dynamically code-split `ThemeCustomizer`, `AccountSwitcher`, `TwoFactorWizard`, and `PasskeyManager`.
- **Kanban/GitBox-Style App Launcher & UI Polish**:
  - Rebuilt `AppLauncher` into a 3-column centered tile grid rendered via `createPortal` with resolved SVG Studio markup (`iconSvg`), image fallback initials, `"Here"` active-site pills, and a refresh button; matched `AppForm`'s Launcher Tile Preview to the new layout.
  - Moved `ThemeCustomizer` into a viewport-clamped portal, added pre-paint theme bootstrapping in `layout.tsx` to prevent Light Mode flicker, improved Light Mode contrast/shadows, widened the desktop sidebar (`17rem`), and polished homepage and `/apps` cards.
- Updated `package.json`, `package-lock.json`, and `/api/endpoints` version to `3.7.0`.

### Fixed
- **OAuth 2.1 Token Exchange Compatibility (`src/app/api/auth/[...all]/route.ts`, `src/lib/auth.ts`)**: Normalized `client_secret_post` and duplicate `client_id` form parameters into RFC 6749 `Authorization: Basic` on `/api/auth/oauth2/token` and removed MongoDB `database.joins` to avoid mixed string/`ObjectId` lookup mismatches across external SSE apps.
- **Mobile Search Autofocus**: Removed `autoFocus` from the mobile dock search input in `AppShell.tsx` and dropdown search boxes in `ExcludePagesCombobox.tsx` and `SvgPickerCombobox.tsx` so mobile keyboards no longer open unexpectedly.
- **AppLauncher TypeScript Build Error**: Replaced self-referential promise comparison with a request sequence counter (`sharedAppsSeq`) in `src/components/AppLauncher.tsx`.

## [3.6.0] - 2026-12-10

### Added
- **OAuth Multi-Account Chooser (`/oauth/select-account`)**: Added a GitHub-style account selection screen powered by `@better-auth/oauth-provider`'s `selectAccount` flow. Whenever 2 or more accounts are signed in on the same browser (or when a client sends `prompt=select_account`), `/api/auth/oauth2/authorize` automatically prompts the user to **Continue** with the active account, **Select** another signed-in account, or **Use a different account**.
- **Single-Account Logout & Logout All Accounts (`src/lib/multi-session-client.ts`)**:
  - Upgraded `AccountSwitcher` (sidebar and mobile menu) with per-account single logout buttons, **Sign out `<current account>`** (automatically switches active session to the next signed-in account before revoking only the logged-out account), and **Sign out of all accounts**.
  - Added `DeviceAccountsCard` to `/account/security` so users can inspect, switch, individually sign out, or sign out of all accounts signed in on the current browser.

### Changed
- **Consent & Sign-In Flows**: Added a **Switch** link on `/oauth/consent` and a **Choose from signed-in accounts** return link on `/sign-in` while preserving Better Auth's signed `oauth_query` parameters intact; ensured Passkey and Email OTP sign-ins honour OAuth continuation redirects.
- **Focused Auth Shell**: Added `/oauth/select-account` to `AppShell`'s focused auth layout.
- Updated `package.json` and `/api/endpoints` version to `3.6.0`.

## [3.5.1] - 2026-12-08

### Added
- **Public Apps Directory (`/apps`)**: Added a publicly accessible `/apps` page listing all Studio Apps with search and category filters, without requiring sign-in.
- **Scope Studio Custom Endpoints Tab**: Split Unlocked API Endpoints into **Discovered APIs** and **Custom Input** tabs so multiple `METHOD /url` endpoints can be entered directly in a single box.

### Changed
- **App Launcher & Navigation**: Pointed the Launcher's **More Apps** button and the primary sidebar navigation link to `/apps`.
- **Connected Apps Cleanup**: Removed the SSE Ecosystem Apps section from `/account/apps`, keeping it dedicated to user OAuth consents and revocation.
- **Release Workflow**: Switched `.github/workflows/release.yml` to `workflow_dispatch` only so GitHub Releases run manually on demand.
- **Endpoint Validation**: Raised Scope Studio endpoint limits to up to 50 entries and 240 characters per entry to support full API URLs.
- Updated `package.json` and `/api/endpoints` version to `3.5.1`.

### Fixed
- **Checkbox Sizing**: Fixed checkboxes shrinking inside flex label containers across pages by excluding checkboxes/radios from `min-width: 0` in `globals.css` and adding `flex-shrink: 0` globally and per-component.

## [3.5.0] - 2026-12-08

### Added
- **SVG Studio (`/studio/svgs`)**: Store, sanitize, tag, preview, upload (`.svg`), and manage reusable vector icons directly in MongoDB (`svg_assets`).
- **Exclude Pages Combobox**: Searchable checklist dropdown on each SVG asset to exclude it from specific pages (`scopes`, `badges`, `roles`, `apps`, `oauth`).
- **Searchable SVG Picker**: Replaced static icon grids and static ID selectors in Scopes, Badges, and Apps Studio with a searchable combobox combining SVG Studio assets and built-in icons.
- **Apps Studio (`/studio/apps`)**: Manage official SSE ecosystem websites, URLs, descriptions, accent colours, and SVG icons in MongoDB (`studio_apps`).
- **6-App Launcher**: Updated App Launcher to display up to 6 pinned Studio Apps with a **More Apps** link.
- **GitHub Actions CI & Release**: Added `.github/workflows/ci.yml` (TypeScript types check, lint, and production build) and `.github/workflows/release.yml` (changelog-driven GitHub Release creation with duplicate version checks).

### Changed
- Preserved all previous built-in Lucide and medallion SVGs as fallbacks alongside custom database SVGs across `ScopeIcon`, `BadgeIcon`, `BadgeArtwork`, and OAuth Consent screens.

### Fixed
- Split client-safe SVG constants into `src/lib/svg-constants.ts` to prevent `mongodb` Node.js modules from leaking into the Next.js client bundle.

### Removed
- Removed the **Show in App Launcher** option and field from OAuth Apps (`/developers/oauth` and `/api/admin/oauth-clients`).

## [3.4.0] - 2026-12-06

### Added
- Unified **Identity Studio** for Roles, Badges, and live OAuth 2.1 / OIDC Scopes.
- Dynamic ecosystem API endpoint discovery and Developer Portal for OAuth & Email API clients.
