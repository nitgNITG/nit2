// Runs once when the Next server starts. The Node-only part (the scheduled-articles timer)
// lives in instrumentation-node.ts so it never reaches the Edge build.
export async function register() {
    if (process.env.NEXT_RUNTIME === "nodejs") {
        await import("./instrumentation-node");
    }
}
