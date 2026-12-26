// A stock-PocketBase baseline. Names, rather than installation-specific IDs,
// let the same migration bootstrap a clean database and adopt an existing one.
migrate((app) => {
    const collections = app.findAllCollections("base");
    const current = collections.find((item) => item.name === "trackStats");
    const legacy = collections.find((item) => item.name === "track_stats");
    if (current && legacy) {
        throw new Error(
            "Both trackStats and track_stats exist; reconcile before migrating"
        );
    }
    const collection =
        current ||
        legacy ||
        new Collection({ name: "trackStats", type: "base" });
    if (legacy) {
        collection.fields.getByName("track_id").name = "trackId";
        collection.name = "trackStats";
    }
    if (!current && !legacy) {
        collection.fields.add(
            new TextField({ name: "trackId", required: true, max: 100 })
        );
        for (const name of ["likes", "dislikes", "listens"]) {
            collection.fields.add(
                new NumberField({ name, min: 0, onlyInt: true })
            );
        }
        collection.listRule = "";
        collection.viewRule = "";
        collection.createRule = null;
        collection.updateRule = null;
        collection.deleteRule = null;
    }
    // Preserve existing field identities, records, rules and unrelated indexes.
    // Legacy counter fields used numbers before the integer constraint existed.
    for (const name of ["likes", "dislikes", "listens"]) {
        const field = collection.fields.getByName(name);
        if (!field || field.type() !== "number") {
            throw new Error("Invalid track stats counter: " + name);
        }
        field.onlyInt = true;
        field.min = 0;
    }
    const trackId = collection.fields.getByName("trackId");
    if (!trackId || trackId.type() !== "text") {
        throw new Error("Missing trackId text field");
    }
    trackId.required = true;
    trackId.max = 100;
    collection.removeIndex("idx_track_stats_track_id");
    collection.addIndex("idx_track_stats_track_id", true, "trackId", "");
    app.save(collection);
});

// Deliberately no destructive down migration: an adopted collection contains
// existing application data. Roll back application images without dropping it.
