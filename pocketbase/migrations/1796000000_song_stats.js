// Adopt Song naming automatically without replacing the collection or its records.
migrate((app) => {
    const collections = app.findAllCollections("base");
    const previous = collections.find(
        (collection) => collection.name === "trackStats"
    );
    const current = collections.find(
        (collection) => collection.name === "songStats"
    );
    if (previous && current) {
        throw new Error(
            "Both trackStats and songStats exist; reconcile before migrating"
        );
    }
    if (!previous) {
        return;
    }
    previous.fields.getByName("trackId").name = "songId";
    previous.name = "songStats";
    previous.removeIndex("idx_track_stats_track_id");
    previous.indexes = previous.indexes.map((index) =>
        index
            .replace(/\btrackStats\b/g, "songStats")
            .replace(/\btrackId\b/g, "songId")
    );
    previous.addIndex("idx_song_stats_song_id", true, "songId", "");
    app.save(previous);
});
