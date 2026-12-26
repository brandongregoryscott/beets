## Run locally

Use the Node version in [.nvmrc](.nvmrc) and install Docker with Compose. Run these commands from the repo root.

```sh
nvm install
npm ci
cp .env.sample .env
cp apps/api/.env.sample apps/api/.env.local
cp apps/web/.env.sample apps/web/.env.local
```

Set the same `POCKETBASE_SUPERUSER_EMAIL` and `POCKETBASE_SUPERUSER_PASSWORD` in `.env` and `apps/api/.env.local`.

```sh
npm run db:start
npm run dev
```

Open [localhost:5656](http://localhost:5656). Stop PocketBase with `npm run db:stop`.

## Add music

The database starts empty. Load the demo station from the repo root in a second terminal.

```sh
# Copy the sample config and set the PocketBase credentials from earlier
cp packages/scripts/.env.sample packages/scripts/.env.local

npx beets import-content --url http://127.0.0.1:5658 --from packages/scripts/demo --apply
```

Restart the API and reload the homepage.

### Use your own samples

Set `SAMPLES_SOURCE_DIR` in `packages/scripts/.env.local` to a library organized as `<station>/<ambience|chops|drums|loops|one-shots>/…`, then run:

```sh
# Ensure ffmpeg and rubberband are installed
brew install ffmpeg rubberband

npx beets prep-samples
npx beets upload-samples
npx beets generate-songs --station boombap
```

Upload removes samples missing from the prepared library unless a saved song uses them.

In [the song editor](http://localhost:5656/admin/songs/new), use **Import JSON** to paste a generated file from `packages/scripts/tmp/songs/`, then save. In [Stations](http://localhost:5656/admin/stations), add the song to a station and save. Restart the API and reload the homepage.

## Write tests

- Put a test beside the module it covers: `foo.test.ts`, or `foo.integration.test.ts` if it needs PocketBase or another external tool.
- Only import other modules to set up data. If the assertion is about another module, move the test to that module's suite.
- Each `describe` covers one thing: a class, a function or method, or a scenario. If a module exports several functions, name the top-level `describe` after the file and nest one `describe` per function.
- Put tests with no single module, such as CLI commands, the built server, migrations and shipped config, in the workspace's `test/integration/` directory, named after what they cover.
