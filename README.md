# CRM frontend

The pages of the studio CRM. What they must do and what is left is in [docs/PRD.md](docs/PRD.md). Everything about a studio comes from the backend, and changes are saved there.
The look and how to add to it is in [docs/DESIGN.md](docs/DESIGN.md). Read it before drawing or building a screen.

```bash
npm install
npm run dev
```

Open http://127.0.0.1:5190. `BACKEND_URL` says where the backend runs (default http://127.0.0.1:8100).

**Without a backend:** `npm run practice` starts a small practice server on port 5198 with invented people. The accounts
are at the top of `makeApi` in `dev/fake-api.ts`. Then run `BACKEND_URL=http://127.0.0.1:5198 npm run dev`.

**Checks:** `npm run check` builds the pages and runs the tests. It needs Node 22.18 or newer, because the tests
are run straight from TypeScript. `.nvmrc` names the version used here, so `nvm use` is enough.
One test reads the built pages and fails when it finds invented names or dates in them.

- `src/core`: the studio's rules. The backend has the same rules and decides. Here they give an answer at once.
- `src/app`: signing in, loading and saving, shared parts, the Agent panel.
- `src/pages`: one file for each page.
