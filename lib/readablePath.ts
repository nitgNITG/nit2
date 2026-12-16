// Page addresses on the traffic dashboard. Arabic addresses are percent-encoded (six
// characters a letter), so they are long, and one cut in the middle of a letter makes
// decodeURI throw — which took the whole page down.

/** Longest page address a page view keeps (the track endpoint caps the body at 2 KB). */
export const MAX_PAGE_PATH = 1000;

/** Cut to `max` without leaving half of a %XX escape at the end. */
export function clipPath(path: string, max: number = MAX_PAGE_PATH): string {
    return path.length <= max ? path : path.slice(0, max).replace(/%[0-9A-Fa-f]?$/, "");
}

/** The address as people read it; never throws. A cut-off one ends in "…". */
export function readablePath(path: string): string {
    let rest = path;
    // At most the unfinished escape and the three bytes of an unfinished letter come off.
    for (let i = 0; i < 5; i++) {
        try {
            const decoded = decodeURI(rest);
            return rest === path ? decoded : `${decoded}…`;
        } catch {
            rest = rest.replace(/%[0-9A-Fa-f]{0,2}$/, "");
        }
    }
    return path;
}
