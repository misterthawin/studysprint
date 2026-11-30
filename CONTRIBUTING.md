# Contributing

Thanks for helping make StudySprint more useful, accessible, and dependable.

## Before opening a change

- Keep the app dependency-free unless a dependency solves a concrete problem that cannot be handled well by browser APIs.
- Keep personal tasks and session data local. Do not add analytics, remote storage, or external asset requests without discussing the privacy impact.
- Preserve keyboard access, visible focus, readable contrast, and reduced-motion behavior.
- Add or update a focused test for changes to the pure logic in `src/core.js`.
- Bump the service-worker cache name in `sw.js` when changing precached app assets.

## Local checks

Use Node.js 20 or newer. No install step is needed.

```sh
npm test
npm run check
python3 -m http.server 4173
```

Check the app at `http://localhost:4173`, including a narrow viewport and an offline reload after the service worker has installed.

## Pull requests

Describe the user-facing behavior, note any privacy or data-format implications, and include the checks you ran. If a change alters exported backup data, explain how existing backups continue to work.
