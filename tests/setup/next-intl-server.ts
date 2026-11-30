import { vi } from "vitest";

// Pages call next-intl's unstable_setRequestLocale (static rendering, ClickUp P2). It only
// works under React Server Components; vitest resolves next-intl's client build, where it
// throws "not supported in Client Components". Its only effect is telling next-intl the
// locale — irrelevant when a test calls a page function directly — so it is a no-op here.
vi.mock("next-intl/server", async (importOriginal) => ({
    ...(await importOriginal<typeof import("next-intl/server")>()),
    unstable_setRequestLocale: () => {},
}));
