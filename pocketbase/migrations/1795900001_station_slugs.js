migrate((app) => {
    const stations = app.findCollectionByNameOrId("stations");
    // Optional for records created by hand; record IDs remain valid API identifiers.
    stations.fields.add(
        new TextField({
            name: "slug",
            max: 64,
            pattern: "^[a-z0-9][a-z0-9-]*$",
        })
    );
    stations.addIndex("idx_stations_slug", true, "slug", "slug != ''");
    app.save(stations);
});
