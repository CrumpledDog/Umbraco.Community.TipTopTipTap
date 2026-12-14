# Umbraco.Community.TipTopTipTap

Small, practical improvements to Umbraco's TipTap-based Rich Text Editor. Two extensions, each enabled
per data type:

- **Office Paste Cleanup** cleans up the debris Word/Office paste leaves behind: every `style` attribute
  (not just empty ones), empty `class=""` attributes, and meaningless empty `span` marks. It's layered on
  top of the
  [`@intevation/tiptap-extension-office-paste`](https://www.npmjs.com/package/@intevation/tiptap-extension-office-paste)
  npm package's own `mso-*` style and list cleanup, so pasted content ends up genuinely clean instead of
  carrying over the source application's inline formatting and dead attributes.
- **Invisible Media Notice** tells editors when a page contains images the editor has quietly hidden or
  cannot show, and lets them clean them up. See [Invisible Media Notice](#invisible-media-notice).

<img src="https://raw.githubusercontent.com/CrumpledDog/Umbraco.Community.TipTopTipTap/release/v1/icons/icon.png" width="120" height="120" alt="">

[![Build Status](https://github.com/CrumpledDog/Umbraco.Community.TipTopTipTap/actions/workflows/ci.yml/badge.svg?branch=develop/v1)](https://github.com/CrumpledDog/Umbraco.Community.TipTopTipTap/actions/workflows/ci.yml) [![NuGet](https://img.shields.io/nuget/v/Umbraco.Community.TipTopTipTap.svg)](https://www.nuget.org/packages/Umbraco.Community.TipTopTipTap/) [![NuGet Downloads](https://img.shields.io/nuget/dt/Umbraco.Community.TipTopTipTap.svg)](https://www.nuget.org/packages/Umbraco.Community.TipTopTipTap/)

## Installation

```bash
dotnet add package Umbraco.Community.TipTopTipTap
```

No configuration is required - just install the package and enable the extensions you want per Rich Text
Editor data type (see "Enabling it on a data type" below).

## Office Paste Cleanup

The **Office Paste Cleanup** extension does two things:

1. **On paste** (`transformPastedHTML`): before Umbraco's editor parses the pasted HTML, it strips every
   `style` attribute (regardless of content) and any `class=""` attribute Word/Office left behind empty.
   Inline styles from the source application (Word, a browser, another editor, etc.) are never allowed
   through - only the site's own CSS should control how content looks.
2. **After the paste lands in the document** (`appendTransaction`): it walks the resulting document and
   removes any `span` mark that has no meaningful attributes left, so editors aren't left with invisible,
   purposeless `<span>` wrappers cluttering the saved markup.

Both steps run immediately after `@intevation/tiptap-extension-office-paste`'s own cleanup, so the two
extensions work together rather than duplicating effort.

### Enabling it on a data type

This uses Umbraco's own standard mechanism for TipTap extensions - no custom configuration screen is
needed:

1. Go to **Settings → Data Types** and open (or create) a **Rich Text Editor** data type.
2. In the **Available extensions** list, tick **Office Paste Cleanup**.
3. Save the data type. Any content using it will now have the cleanup applied automatically whenever
   content is pasted into that RTE.

<img src="https://raw.githubusercontent.com/CrumpledDog/Umbraco.Community.TipTopTipTap/release/v1/docs/images/enable-extension.png" width="600" alt="The Rich Text Editor data type's Settings screen, with Office Paste Cleanup ticked in the Text formatting capabilities list">

## Invisible Media Notice

### The problem

Older rich text can hold images the editor cannot handle: an `<img>` with no `src`, a link to media that
has since been deleted, or an image with a width and height of zero. The Rich Text Editor silently
discards an image with no usable `src` as soon as the page loads, so the editor never sees it, not even in
the source view. Nothing is saved back until some other change is made, so the stored value keeps the
image.

The first sign is often an error when the page is transferred to another environment (for example with
Umbraco Deploy): the page depends on media that does not exist, but the editor looking at the page can see
nothing wrong. Typing a space or a full stop makes the editor save its own, clean markup, and the problem
goes away, but nothing tells the editor that.

### What it does

When a page is opened, the extension looks at the markup the editor was given and reports any image that:

| Kind | Meaning | What the editor sees |
|---|---|---|
| **Removed on load** | No usable `src`, so the editor discarded it | Nothing at all |
| **Broken picture** | Its `src` is empty or only a query string, because the media no longer exists | A broken picture icon |
| **Zero size** | Its width or height is zero | Nothing at all |
| **Not linked** | Its `src` is in the media folder (`/media/`) but it has no `data-udi` | A normal image |

A notice appears in the Rich Text Editor's status bar, for example "7 images need attention". **Details**
explains each kind in plain words, and **Clean up** removes the images that are removed, broken, or
invisible. The editor then saves the page as usual, which writes the clean markup. Nothing is changed or
saved automatically.

<img src="https://raw.githubusercontent.com/CrumpledDog/Umbraco.Community.TipTopTipTap/release/v1/docs/images/invisible-media-notice.png" width="600" alt="A Rich Text Editor showing '7 images need attention' in the status bar, with the Details popover open listing each kind of problem image and a Clean up button">

Things worth knowing:

- Images that are **visible and working** are never removed. An image in the media folder with no
  `data-udi` is only reported, with the advice to insert it again using the media picker. External images
  (a full `https://` address) are never reported.
- The notice only appears for the page being edited, when it is opened. It does not scan other pages.
- It needs no server code and makes no requests, so it works for every editor whatever their permissions.
- Only the `/media/` folder is recognised for the "Not linked" kind.

### Enabling it on a data type

It takes two steps, because Umbraco only shows a status bar item that has been placed in the data type's
status bar layout:

1. Go to **Settings → Data Types** and open a **Rich Text Editor** data type.
2. In **Capabilities**, under **Interactive elements**, tick **Invisible Media Notice**.
3. In **Statusbar**, drag **Invisible Media Notice** into one of the status bar areas.
4. Save the data type.

<img src="https://raw.githubusercontent.com/CrumpledDog/Umbraco.Community.TipTopTipTap/release/v1/docs/images/invisible-media-notice-statusbar.png" width="600" alt="The Statusbar setting of a Rich Text Editor data type, with Invisible Media Notice placed in the first status bar area next to Word Count">

If the extension is ticked but the status bar item is not placed, nothing is shown.

## Requirements

- Umbraco CMS 17, 18 or 19

## Testing

Pure logic is unit tested with Vitest (`npm test` in `src/Umbraco.Community.TipTopTipTap/Client`). On
Windows, run it from a terminal whose path uses a capital drive letter (`C:\...`); Vitest fails to start
from a lower-case one.

A Playwright end-to-end suite lives at
[`tests/e2e/`](https://github.com/CrumpledDog/Umbraco.Community.TipTopTipTap/tree/release/v1/tests/e2e/) and
exercises both extensions against a real backoffice: it pastes crafted Word-style HTML into a seeded Rich
Text Editor property and asserts on the resulting markup via a real DOM parse, and it opens a page seeded
with problem images to check the notice, the details and what Clean up saves. See
[`tests/e2e/README.md`](https://github.com/CrumpledDog/Umbraco.Community.TipTopTipTap/blob/release/v1/tests/e2e/README.md)
for how to run it locally and how to regenerate its seed database fixture.

## Contributing

See [CONTRIBUTING.md](https://github.com/CrumpledDog/Umbraco.Community.TipTopTipTap/blob/release/v1/CONTRIBUTING.md)
for the branching strategy and formatting requirements.

## License

[MIT](https://github.com/CrumpledDog/Umbraco.Community.TipTopTipTap/blob/release/v1/LICENSE)
