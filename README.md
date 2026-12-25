<h1 align="center">beets</h1>
<p align="center">
    <img src="assets/beets-hero.png" alt="A smiling beet wearing headphones next to a sampler" width="70%" />
</p>

A 24/7 internet radio station and simple sequencer.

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

Open [localhost:5173](http://localhost:5173). Stop PocketBase with `npm run db:stop`.

## Add music

The database starts empty. Run these commands in a second terminal from the repo root.

```sh
# Ensure ffmpeg and rubberband are installed
brew install ffmpeg rubberband

# Copy the sample config and setup the PocketBase credentials from earlier
cp packages/scripts/.env.sample packages/scripts/.env.local

npx beets make-placeholder-kit
npx beets prep-samples
npx beets upload-samples
npx beets generate-songs --station boombap
```

The first command creates demo samples. To use your own audio, skip it and set `SAMPLES_SOURCE_DIR` in `packages/scripts/.env.local` to a library organized as `<station>/<ambience|chops|drums|loops|one-shots>/…`. Upload removes samples missing from the prepared library unless a saved song uses them.

In [the song editor](http://localhost:5173/admin/songs/new), use **Import JSON** to paste a generated file from `packages/scripts/tmp/songs/`, then save. In [Stations](http://localhost:5173/admin/stations), create a station with the slug `boombap`, add the song and save. Restart the API and reload the homepage.

Inspired by [Lofi](https://github.com/jacbz/Lofi) by jacbz.
