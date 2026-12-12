import type { ManifestLocalization } from '@umbraco-cms/backoffice/localization';

const plural = (count: number, one: string, many: string): string => (count === 1 ? one : many);

/**
 * English text for the invisible media notice. A single `en` set serves en-GB and en-US alike:
 * Umbraco falls back from a regional culture to its language.
 *
 * Entries that take a count are functions, so each language can handle its own plural rules.
 */
const en = {
    summary: (count: number) => `${count} ${plural(count, 'image needs', 'images need')} attention`,
    details: 'Details',
    cleanUp: 'Clean up',
    howToFix: 'Select Clean up, then save the page.',
    cleaned: 'Cleaned up. Save the page to keep the change.',
    dropped: (count: number) =>
        `${count} ${plural(count, 'image was', 'images were')} removed when this page loaded. ` +
        `${plural(count, 'It is', 'They are')} no longer visible but ${plural(count, 'is', 'are')} still stored, ` +
        `and can stop the page being transferred to another environment.`,
    noPicture: (count: number) =>
        `${count} ${plural(count, 'image points', 'images point')} at media that no longer exists ` +
        `and ${plural(count, 'shows', 'show')} as a broken picture.`,
    zeroSize: (count: number) =>
        `${count} ${plural(count, 'image has', 'images have')} a width or height of zero, so ` +
        `${plural(count, 'it cannot', 'they cannot')} be seen.`,
    noUdi: (count: number) =>
        `${count} ${plural(count, 'image is', 'images are')} in the media folder but not linked to the media library. ` +
        `Insert ${plural(count, 'it', 'them')} again with the media picker.`,
};

export type InvisibleMediaLocalizationSet = {
    [K in keyof typeof en as `tipTopTipTap_${K}`]: (typeof en)[K];
} & { $code: string; $dir: 'ltr' | 'rtl' };

export const localizationManifests: Array<ManifestLocalization> = [
    {
        type: 'localization',
        alias: 'Umbraco.Community.TipTopTipTap.Localization.En',
        name: 'TipTopTipTap English',
        meta: {
            culture: 'en',
            localizations: { tipTopTipTap: en },
        },
    },
];
