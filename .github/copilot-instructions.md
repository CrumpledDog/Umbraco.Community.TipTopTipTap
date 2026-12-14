# Copilot / Agent Instructions — Umbraco.Community.TipTopTipTap

Rich Text Editor (TipTap) extensions for Umbraco, each enabled per data type:

- **Office Paste Cleanup** cleans up the debris Word/Office paste leaves behind - empty
  `class=""`/`style=""` attributes and meaningless empty `span` marks - layered on top of the
  `@intevation/tiptap-extension-office-paste` npm package's own mso-style/list cleanup.
- **Invisible Media Notice** warns the editor about images the editor silently discarded or cannot show,
  and offers a Clean up. See "Invisible Media Notice" below.

See
[README.md](../README.md) for the feature overview and [CONTRIBUTING.md](../CONTRIBUTING.md) for the full
branching strategy.

## Repo shape

```
src/
  Umbraco.Community.TipTopTipTap/            - the whole package: just the embedded Client/ (Lit/TS)
                                                backoffice UI - no backend C# logic, no Management API
  Umbraco.Community.TipTopTipTap.DemoSite/   - minimal Umbraco site (17 by default, 19 via a CI-only override), CI-only fixture (no starter kit)
tests/
  Umbraco.Community.TipTopTipTap.Tests/      - no C# logic exists to unit test; kept as scaffolding
                                                only, in case backend logic is ever added
```

Single packable project, generated from Umbraco's own `umbraco-extension` dotnet template (not a
hand-rolled Core/Client split) - the Client folder lives inside the same `.csproj`, not a separate one.

**This package is 100% frontend.** The `.csproj` intentionally references only `Umbraco.Cms.Web.Common`
(the `Microsoft.NET.Sdk.Razor` RCL still needs it to ship `App_Plugins` static web assets correctly) - no
`Umbraco.Cms.Api.Common`/`Api.Management`, no `Microsoft.AspNetCore.OpenApi`, no Controllers/Composers
folders. The real logic lives entirely under `Client/src/tiptap/`:
`paste-attribute-cleanup.extension.ts` is the actual TipTap `Extension` (a ProseMirror plugin - strips
every `style` attribute, not just empty ones, plus empty `class=""` attrs, from raw pasted HTML via
`transformPastedHTML`, then strips attribute-less `span` marks from the resulting doc via
`appendTransaction`); `office-paste.extension.ts` is the
`UmbTiptapExtensionApiBase` entry point combining it with the npm `@intevation/tiptap-extension-office-paste`
package; `manifest.ts` registers it as a `tiptapExtension` (alias
`Umbraco.Community.TipTopTipTap.OfficePaste`).

## One branch line, Umbraco 17 to 19
## Invisible Media Notice

Files, all under `Client/src/tiptap/`:

- `invisible-media.detect.ts` - pure markup analysis. `detectInvisibleMedia(markup)` classifies each `<img>`
  once, in order: `dropped` (no usable `src`, or a `data:` image - the editor discards these on load, and
  they are no longer in the document), `noPicture` (empty or query-only `src`), `zeroSize`, `noUdi` (a
  `src` under `MEDIA_PATH_PREFIX`, `/media/`, with no `data-udi`). It must read the markup the editor was
  *created from* (`editor.options.content`), never the loaded document, because the discarded images only
  exist there.
- `invisible-media-notice.extension.ts` - the TipTap `Extension`. Scans in `onCreate`, keeps the result in
  extension storage, and `cleanUp()` removes `dropped`/`noPicture`/`zeroSize` images (never `noUdi`: those
  are visible and working). **TipTap copies the object returned by `addStorage`**, so storage state is
  read and written through `this`, never through a closure over the original.
- `invisible-media-notice.statusbar.ts` - the status bar element. Umbraco only renders a status bar item
  that is listed in the data type's status bar layout, so enabling the extension is not enough on its own.
- `invisible-media-notice.localization.ts` - English text as a `localization` manifest (one `en` set).
  Counts are functions so plurals stay per language.

Making the property save the clean markup when nothing in the document changed (the usual case) needs
**two separate dispatches**: TipTap does not emit `update` when a transaction leaves the document equal to
what it was, so a single "change and change back" transaction is ignored. See `forceSave`.

Unit tests are Vitest + jsdom (`npm test` in `Client/`; run from a `C:\` path on Windows). The e2e fixture
holds a `Media Notice Test` page whose stored markup contains the problem images; it is written straight
into the database by `tests/e2e/scripts/inject-media-notice-seed.mjs`, because the editor would discard
them if they were typed in.

## Two Umbraco majors, one repo

`develop/v1`/`release/v1` is where all development happens, and it supports Umbraco 17, 18 and 19.
Verified: the unchanged `net10.0` package and Client bundle build and run against Umbraco 19 (`net11.0`) -
`@umbraco-cms/backoffice` 19 still uses TipTap 3, and there is no C# logic to break. The `.csproj` references
`Umbraco.Cms.Web.Common` as a floating minimum (no upper cap), so NuGet resolves it on 19 and later.
CI's `build-umbraco19` job keeps this honest by building the Client against `@umbraco-cms/backoffice` 19 and
running the DemoSite on .NET 11 with `Umbraco.Cms` 19.

`develop/v2`/`release/v2` is reserved for if a future Umbraco major ever needs a genuine breaking change in
the Client code. It would only ever receive merges *from* v1 - never branch features directly against v2,
never cherry-pick. See CONTRIBUTING.md's "Umbraco branch lines" section for the full git worktree workflow
and which files are marked `merge=ours` in `.gitattributes`.

There is no code-level difference between majors to isolate - no Management API means no
Swashbuckle-vs-native-OpenAPI split, so no `Composers/OpenApiRegistration.UmbracoNN.cs` pair and no
`$(UmbracoTargetMajor)`-conditional compilation. The only thing that would diverge on a v2 line is the
`@umbraco-cms/backoffice` version pin in `Client/package.json`/`package-lock.json`.

## Formatting

`dotnet format --verify-no-changes` must pass in CI. Run `dotnet format` before committing.

## Frontend changes

This package has no Management API and no OpenAPI codegen step - there's nothing to regenerate a
TypeScript client against. Never use raw `fetch()` in Client code regardless; there's simply no backend
endpoint to call. If you touch the TipTap extension logic, verify it by pasting real Word/Office-formatted
HTML into a Rich Text Editor data type with the extension enabled and confirming the resulting markup has
no stray empty `class=""`/`style=""` attributes or empty `span` wrappers.

## Versioning

No hardcoded versions in the `.csproj` — semantic-release computes the version from Conventional Commits
and injects it at pack time via `/p:PackageVersion=`. Don't hand-edit version numbers anywhere.
