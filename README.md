# StudySprint

**Make room to focus.** StudySprint is a calm, offline-first study planner for turning a busy week into a few manageable next steps.

It is a small, dependency-free Progressive Web App: tasks and focus sessions stay in your browser, the app shell can work offline after the first visit, and your data is never sent to a server.

## What it can do

- **Plan tasks** with a course, due date, and priority; search, filter, complete, and remove tasks.
- **Focus in sprints** with 25- or 50-minute sessions, pause/resume, refresh recovery, and a short break after each completed session.
- **See your progress** with today's summary, a study streak, and a seven-day focus chart.
- **Own your data** with versioned JSON export and import. Restoring a backup asks before replacing current data.
- **Keep working offline** after the app shell has been cached by the service worker.
- **Use it comfortably** with responsive layouts, keyboard-friendly controls, clear focus indicators, and reduced-motion support.

## Run locally

You need Python 3 to serve the static files and Node.js 20+ to run the test suite. There are no runtime or development dependencies to install.

```sh
python3 -m http.server 4173
```

Open <http://localhost:4173>. Service workers require `localhost` or HTTPS; opening `index.html` directly with `file://` will not enable offline support.

Run the checks:

```sh
npm test
npm run check
```

## Data and privacy

Tasks and focus sessions are stored in this browser's IndexedDB database. The selected theme and in-progress timer are kept in local storage. There is no account, analytics, remote database, or third-party asset request. Browser storage can be cleared by the user or browser, so export a backup if you want to keep a portable copy.

An imported backup replaces the tasks and sessions currently stored in the browser after confirmation. The importer validates the format and record contents before writing them.

## Project structure

```text
index.html                 Accessible app structure
styles.css                 Responsive themes and components
src/app.js                 UI, task actions, timer, and backup flow
src/core.js                Pure task, date, stats, and backup logic
src/storage.js             IndexedDB persistence
sw.js                      Offline app-shell cache
manifest.webmanifest       Installable PWA metadata
tests/core.test.js         Node's built-in test suite
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the small local workflow. Please report security concerns privately; see [SECURITY.md](SECURITY.md).

## License

StudySprint is available under the [MIT License](LICENSE).
