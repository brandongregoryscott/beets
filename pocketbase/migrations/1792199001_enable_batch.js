// Counter updates use the SDK's transactional batch API, including for a
// single increment. Enable it for clean and previously initialized databases.
migrate((app) => {
    const settings = app.settings();
    settings.batch.enabled = true;
    settings.batch.maxRequests = Math.max(1, settings.batch.maxRequests);
    app.save(settings);
});
