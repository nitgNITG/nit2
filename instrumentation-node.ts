// On the live site only, start the scheduled-articles timer: every minute it asks this
// same server to publish what is due (POST /api/blog/go-live — see lib/blogGoLive.ts).
// Dev, staging and local copies on the live database never run it, or they would claim
// articles the live site should announce. Not during `next build` either.
import { isLiveSite } from "./lib/indexNow";
import { goLiveToken } from "./lib/blogGoLive";

const token = goLiveToken();
if (process.env.NEXT_PHASE !== "phase-production-build" && isLiveSite() && token) {
    // Read the port on each tick: `next start` sets PORT only once the server is listening.
    const tick = () =>
        fetch(`http://127.0.0.1:${process.env.PORT || 3000}/api/blog/go-live`, { method: "POST", headers: { "x-go-live-token": token }, signal: AbortSignal.timeout(30_000) })
            .then(async (res) => {
                const body = await res.json().catch(() => ({}));
                if (!res.ok) console.error("[blog go-live] status", res.status, body);
                else if (body.announced?.length) console.log("[blog go-live] published", body.announced.join(", "));
            })
            .catch((e) => console.error("[blog go-live]", e?.message ?? e));
    setTimeout(tick, 30_000).unref?.(); // let the server finish starting
    setInterval(tick, 60_000).unref?.();
}
