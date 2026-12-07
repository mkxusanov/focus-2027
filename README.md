# FOCUS 2027

A local-first student productivity dashboard with a customizable dark interface.

**[Launch FOCUS](https://mkxusanov.github.io/focus-2027/)** · [Privacy and data guide](https://mkxusanov.github.io/focus-2027/privacy.html)

## Public beta v2.1

- IELTS and SAT mock score tracking and mistake review
- Task management, rolling monthly habit tracker and study calendar
- Study session logging, focus timer and progress analytics
- Personal transaction ledger (UZS)
- Three themes, command palette (`Ctrl+K`), quick entry and movable dashboard cards
- Local browser storage and JSON backup/restore

## Getting started

Open the website, go to Settings, and set your own targets and budget. Use Quick add to record your first task or mock. Export regular JSON backups.

## Data and privacy

The public edition has no accounts, shared database, or automatic cross-device synchronization. Records stay in browser local storage; they are not encrypted by FOCUS. Keep exported backups private. The separate personal server and its records are not part of this repository.

## Local development

Open `index.html` in a modern browser, or serve the repository with a static HTTP server. No build tools, package installs or API credentials are required. The website is hosted via GitHub Pages.

## Release validation

The v2.1 build was tested in an isolated Chrome profile on Windows for page rendering, task and habit interaction, SAT quick entry, theme switching, local reload persistence, backup migration and validation, mobile overview width, and uncaught runtime errors. This is a public beta; additional device and accessibility testing is welcome.

## Roadmap

Optional accounts and cross-device synchronization, expanded application tracking, and integrations. These features are not included in the current release.
