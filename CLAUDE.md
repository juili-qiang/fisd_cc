# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a Chinese-language desktop accounting application (简易记账本) built with Electron. It uses a single-page HTML UI with vanilla JavaScript and Canvas-based charts. Data is persisted locally as JSON in the user's app data directory.

## Common Commands

- `npm start` — Run the app in development (launches Electron)
- `npm run build` — Package the app for distribution (uses `electron-builder`)

There are no test, lint, or format scripts configured.

## Architecture

### Process Model

- **Main process** (`main.js`): Handles window creation, file I/O, and native dialogs. Exposes IPC handlers for data operations.
- **Renderer process** (`renderer.js`): Runs the UI logic. Communicates with main via `window.electronAPI` (exposed through `preload.js`).
- **Preload** (`preload.js`): Bridges IPC channels securely with `contextIsolation: true`.

### Data Flow

All persistent data (transactions and categories) flows through `main.js`:

1. `readData()` / `writeData()` operate on `accounting-data.json` inside `app.getPath('userData')`.
2. Renderer calls `window.electronAPI.getData()` or `saveData(data)` to sync state.
3. Export/import uses Electron's `dialog` to let the user pick a file path.

### UI Structure

`index.html` contains three page sections toggled via CSS (`.page.active`):

- **record** (`#page-record`): Form to add income/expense entries with category selection.
- **list** (`#page-list`): Filterable transaction history grouped by date with summary totals.
- **stats** (`#page-stats`): Canvas-rendered bar chart (monthly trend) and donut chart (expense breakdown).

`renderer.js` manages state in memory (`appData`) and re-renders charts/lists on every data change.

### Key Implementation Details

- Categories are hardcoded defaults in `renderer.js` (`DEFAULT_CATEGORIES`). Users cannot edit categories through the UI.
- Charts are drawn manually with Canvas 2D (no charting library).
- `titleBarStyle: 'hiddenInset'` is used on macOS-style hidden title bars.
- `nodeIntegration: false` and `contextIsolation: true` are enforced.
