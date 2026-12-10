# Changelog

All notable changes to **SSE Accounts Web** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
