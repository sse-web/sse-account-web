# Changelog

All notable changes to **SSE Accounts Web** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [3.5.0] - 2026-12-08

### Added
- **SVG Studio (`/studio/svgs`)**: Store, sanitize, tag, preview, upload (`.svg`), and manage reusable vector icons directly in MongoDB (`svg_assets`).
- **Exclude Pages Combobox**: Searchable checklist dropdown on each SVG asset to exclude it from specific pages (`scopes`, `badges`, `roles`, `apps`, `oauth`).
- **Searchable SVG Picker**: Replaced static icon grids and static ID selectors in Scopes, Badges, and Apps Studio with a searchable combobox combining SVG Studio assets and built-in icons.
- **Apps Studio (`/studio/apps`)**: Manage official SSE ecosystem websites, URLs, descriptions, accent colours, and SVG icons in MongoDB (`studio_apps`).
- **6-App Launcher & More Apps Redirect**: App Launcher now displays up to 6 pinned Studio Apps with a **More Apps** button redirecting to `/account/apps`, where the full ecosystem directory is listed.
- **GitHub Actions CI & Auto-Release**: Added `.github/workflows/ci.yml` (TypeScript types check, lint, and production build) and `.github/workflows/release.yml` (automatic GitHub Release creation from `CHANGELOG.md` with duplicate tag/release checks).

### Changed
- Preserved all previous built-in Lucide and medallion SVGs as fallbacks alongside custom database SVGs across `ScopeIcon`, `BadgeIcon`, `BadgeArtwork`, and OAuth Consent screens.
- Updated `package.json` and `/api/endpoints` version to `3.5.0`.

### Removed
- Removed the **Show in App Launcher** option and field from OAuth Apps (`/developers/oauth` and `/api/admin/oauth-clients`).

## [3.4.0] - 2026-12-06

### Added
- Unified **Identity Studio** for Roles, Badges, and live OAuth 2.1 / OIDC Scopes.
- Dynamic ecosystem API endpoint discovery and Developer Portal for OAuth & Email API clients.
