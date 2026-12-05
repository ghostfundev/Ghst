export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.INDEXER_ENABLED === "true") {
    const { startIndexerLoop } = await import("./lib/indexer");
    startIndexerLoop();
  }
}
