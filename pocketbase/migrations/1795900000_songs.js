// Songs and samples are managed by the application API and explicit local tooling.
// Files remain publicly readable; record writes require the backend service account.
migrate((app) => {
    const samples = new Collection({
        name: "samples",
        type: "base",
    });
    samples.fields.add(
        new TextField({ name: "name", required: true, max: 500 })
    );
    samples.fields.add(
        new FileField({
            name: "audio",
            required: true,
            maxSelect: 1,
            maxSize: 50 * 1024 * 1024,
            mimeTypes: ["audio/mpeg"],
        })
    );
    samples.fields.add(
        new JSONField({
            name: "metadata",
            required: true,
            maxSize: 1024 * 1024,
        })
    );
    samples.addIndex("idx_samples_name", true, "name", "");
    app.save(samples);

    const songs = new Collection({
        name: "songs",
        type: "base",
    });
    songs.fields.add(
        new TextField({ name: "title", required: true, max: 200 })
    );
    songs.fields.add(
        new JSONField({
            name: "definition",
            required: true,
            maxSize: 10 * 1024 * 1024,
        })
    );
    songs.fields.add(
        new RelationField({
            name: "samples",
            collectionId: samples.id,
            maxSelect: 10000,
            cascadeDelete: false,
        })
    );
    app.save(songs);

    const playlists = new Collection({
        name: "playlists",
        type: "base",
    });
    playlists.fields.add(
        new TextField({ name: "name", required: true, max: 200 })
    );
    playlists.fields.add(
        new JSONField({ name: "songIds", maxSize: 1024 * 1024 })
    );
    app.save(playlists);

    const stations = new Collection({
        name: "stations",
        type: "base",
    });
    stations.fields.add(
        new TextField({ name: "name", required: true, max: 200 })
    );
    stations.fields.add(
        new RelationField({
            name: "playlist",
            required: true,
            collectionId: playlists.id,
            maxSelect: 1,
            cascadeDelete: false,
        })
    );
    stations.fields.add(
        new NumberField({
            name: "epochMs",
            required: true,
            min: 1,
            onlyInt: true,
        })
    );
    app.save(stations);
});

// No destructive rollback: removing the application must not drop saved content.
