/**
 * Finds media in rich text markup that the editor is about to hide from the person editing it.
 *
 * Umbraco's image node only parses `img[src]:not([src^="data:"])`, so an `<img>` with no usable
 * `src` is silently discarded when the editor loads and never appears, not even in the source
 * view. Nothing is saved back until some other edit happens, so the stored value keeps the tag,
 * and it can still block a content transfer between environments ("dependency does not exist").
 *
 * This is pure markup analysis. It works on the markup the editor was given (not the document it
 * built from it) because that is the only place the discarded images still exist.
 */

/**
 * The relative path Umbraco serves media from. An image under this path with no `data-udi` is not
 * linked to the media library. Kept as one constant so a site that moves its media folder is a
 * one-line change.
 */
export const MEDIA_PATH_PREFIX = '/media/';

export type InvisibleMediaKind =
    /** No usable `src`, so the editor discards the image on load. */
    | 'dropped'
    /** A `src` that is empty or only a query string (the server could not resolve the media). */
    | 'noPicture'
    /** Width or height is zero, so the image cannot be seen. */
    | 'zeroSize'
    /** Points into the media folder but has no `data-udi`, so it is not linked to the media library. */
    | 'noUdi';

export interface InvisibleMediaIssue {
    kind: InvisibleMediaKind;
    /** The opening tag as it appears in the markup, for diagnostics. */
    snippet: string;
}

export interface InvisibleMediaResult {
    issues: Array<InvisibleMediaIssue>;
    counts: Record<InvisibleMediaKind, number>;
    total: number;
}

function isZero(value: string | null | undefined): boolean {
    if (value === null || value === undefined) return false;
    const text = value.trim();
    if (text === '') return false;
    const number = Number.parseFloat(text);
    // "0", "0px", "0.0", "0%" are zero; "auto", "10px", "0abc" parse differently or not at all.
    return Number.isFinite(number) && number === 0 && /^[+-]?0*\.?0*(px|%|em|rem)?$/i.test(text);
}

function hasZeroSize(img: Element): boolean {
    if (isZero(img.getAttribute('width')) || isZero(img.getAttribute('height'))) return true;
    const style = (img as HTMLElement).style;
    return isZero(style?.width) || isZero(style?.height);
}

export function classifyImage(img: Element): InvisibleMediaKind | null {
    const src = img.getAttribute('src');

    // Anything without a src (or with an inline data: image) is thrown away by the editor.
    if (src === null || /^\s*data:/i.test(src)) return 'dropped';

    const trimmed = src.trim();
    if (trimmed === '' || trimmed.startsWith('?')) return 'noPicture';

    if (hasZeroSize(img)) return 'zeroSize';

    const udi = img.getAttribute('data-udi');
    const hasUdi = udi !== null && udi.trim() !== '';
    if (!hasUdi && trimmed.toLowerCase().startsWith(MEDIA_PATH_PREFIX)) return 'noUdi';

    return null;
}

function emptyCounts(): Record<InvisibleMediaKind, number> {
    return { dropped: 0, noPicture: 0, zeroSize: 0, noUdi: 0 };
}

/**
 * Scans markup for images the editor hides, discards, or cannot show.
 * Each image is reported once, under the first rule it matches, in this order:
 * dropped, noPicture, zeroSize, noUdi.
 */
export function detectInvisibleMedia(markup: string | null | undefined): InvisibleMediaResult {
    const counts = emptyCounts();
    const issues: Array<InvisibleMediaIssue> = [];

    if (markup && /<img/i.test(markup)) {
        const doc = new DOMParser().parseFromString(markup, 'text/html');
        for (const img of Array.from(doc.querySelectorAll('img'))) {
            const kind = classifyImage(img);
            if (!kind) continue;
            counts[kind]++;
            issues.push({ kind, snippet: img.outerHTML });
        }
    }

    return { issues, counts, total: issues.length };
}
