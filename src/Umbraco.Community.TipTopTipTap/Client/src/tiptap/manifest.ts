import type { ManifestTiptapExtension, ManifestTiptapStatusbarExtension } from '@umbraco-cms/backoffice/tiptap';
import { localizationManifests } from './invisible-media-notice.localization.js';

const OFFICE_PASTE_ALIAS = 'Umbraco.Community.TipTopTipTap.OfficePaste';
const INVISIBLE_MEDIA_ALIAS = 'Umbraco.Community.TipTopTipTap.InvisibleMediaNotice';

export const manifests: Array<ManifestTiptapExtension | ManifestTiptapStatusbarExtension | (typeof localizationManifests)[number]> = [
    {
        type: 'tiptapExtension',
        alias: OFFICE_PASTE_ALIAS,
        name: 'Office Paste Cleanup',
        api: () => import('./office-paste.extension.js'),
        meta: {
            icon: 'icon-save',
            label: 'Office Paste Cleanup',
            group: '#tiptap_extGroup_formatting',
        },
        weight: 100,
    },
    {
        type: 'tiptapExtension',
        alias: INVISIBLE_MEDIA_ALIAS,
        name: 'Invisible Media Notice',
        api: () => import('./invisible-media-notice.api.js'),
        meta: {
            icon: 'icon-alert',
            label: 'Invisible Media Notice',
            description:
                'Warns the editor when the page contains images the editor hid or cannot show, and lets them clean them up. Also add the "Invisible Media Notice" item to the status bar.',
            group: '#tiptap_extGroup_interactive',
        },
        weight: 90,
    },
    {
        type: 'tiptapStatusbarExtension',
        alias: 'Umbraco.Community.TipTopTipTap.Statusbar.InvisibleMediaNotice',
        name: 'Invisible Media Notice Statusbar',
        element: () => import('./invisible-media-notice.statusbar.js'),
        forExtensions: [INVISIBLE_MEDIA_ALIAS],
        meta: {
            alias: 'Umbraco.Community.TipTopTipTap.Statusbar.InvisibleMediaNotice',
            icon: 'icon-alert',
            label: 'Invisible Media Notice',
        },
    },
    ...localizationManifests,
];
