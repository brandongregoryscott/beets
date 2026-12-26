function useIsDebug() {
    const isDebug = new URLSearchParams(window.location.search).has("debug");

    return isDebug;
}

export { useIsDebug };
