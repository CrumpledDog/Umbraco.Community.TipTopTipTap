# Contributing

## Formatting

```bash
# Format all C# code (REQUIRED before committing)
dotnet format

# Verify formatting (used in CI)
dotnet format --verify-no-changes
```

All PRs must pass `dotnet format --verify-no-changes` in CI or they will be rejected.

### Anti-Patterns to Avoid

- Don't commit code that fails `dotnet format`
- Don't use real credentials or organization names in examples/docs
- Don't add features without updating documentation
- Don't use tabs for indentation
- Don't ignore logger warnings

## Branching Strategy

This project uses Git Flow with version-specific branches, one pair per supported Umbraco major version.

### Main Branches

- **`develop/v1`** - Main development branch for Umbraco 17 to 19 (protected, default branch)
- **`release/v1`** - Stable release branch for production releases (protected)
- **`beta/v1`** - Beta releases (protected, created only once actually needed)

### Supporting Branches

- **`feature/v1/<feature-name>`** - New features
  - Branch from: `develop/v1`
  - Merge back into: `develop/v1`
  - Example: `feature/v1/add-thing`

- **`hotfix/v1/<fix-name>`** - Urgent production fixes
  - Branch from: `release/v1`
  - Merge back into: `release/v1` and `develop/v1`
  - Example: `hotfix/v1/fix-null-reference`

### Branching Workflow

```bash
# Create a feature branch
git checkout develop/v1
git pull origin develop/v1
git checkout -b feature/v1/my-new-feature

# Work on your feature, commit regularly
git add .
git commit -m "feat: add new feature"

# Push your branch
git push -u origin feature/v1/my-new-feature

# Create a pull request to develop/v1
```

### Umbraco branch lines (v1/v2) and git worktrees

`develop/v1` / `release/v1` supports Umbraco CMS 17, 18 and 19 from a single line - the package is a pure
`Client/` extension with no C# logic, and has been verified against Umbraco 19 (`net11.0`) with no changes.
**All feature and bugfix development happens on v1.**

A second line only becomes necessary if a future Umbraco major breaks the Client code:

- `develop/v2` / `release/v2` — would target that major, created only when needed. This line is merge-only —
  never branch a feature or hotfix directly off it; changes only arrive there via `git merge develop/v1`
  (never `git cherry-pick`, so the same change doesn't get re-flagged as a conflict on every later merge).

CI's `build-umbraco19` job builds the Client against `@umbraco-cms/backoffice` 19 and runs the DemoSite on
.NET 11 with Umbraco 19. To reproduce it locally, install the .NET 11 SDK, then:

```bash
cd src/Umbraco.Community.TipTopTipTap/Client
npm install --no-save @umbraco-cms/backoffice@19.0.0 && npm run build
cd ../../..
# global.json pins the .NET 10 SDK; move it aside (or edit it) so the .NET 11 SDK is used
dotnet build src/Umbraco.Community.TipTopTipTap.DemoSite -c Release -p:UmbracoCmsVersion=19.0.0 -p:DemoSiteTargetFramework=net11.0
```

If a v2 line exists, switching between `develop/v1` and `develop/v2` with a plain `git checkout` in one working copy leaves stale
artifacts behind: `node_modules` installed against the wrong `@umbraco-cms/backoffice` version, `bin`/`obj`
build output from the other major, and a local runtime database migrated by the wrong Umbraco major. A
[git worktree](https://git-scm.com/docs/git-worktree) avoids this entirely. Run
this from inside the `develop/v1` clone:

```bash
# <path> can be any folder that doesn't already exist - a sibling directory
# next to your existing clone is the usual convention, e.g. ../Umbraco.Community.TipTopTipTap-v2
git worktree add <path> develop/v2
```

`cd` into `<path>` to work on `develop/v2` from then on — its own `npm install`, `dotnet build`, and local
database stay completely independent of your `develop/v1` working copy.

Useful commands:
```bash
git worktree list           # see every worktree and which branch it has checked out
git worktree remove <path>  # remove one you no longer need (must be clean - commit or stash first)
```

A handful of files are intended to always diverge between the two branch lines (see `/.gitattributes`
`merge=ours` entries): `Directory.Packages.props` (the `Umbraco.Cms.*` package version pins),
`Directory.Build.props` (`<UmbracoTargetMajor>`), `.releaserc` (each branch line's own semantic-release
config), and `Client/package.json`/`package-lock.json` (the `@umbraco-cms/backoffice` version pin). Run
`git config merge.ours.driver true` once per clone/worktree for this to take effect.

**Note**: this package ships zero backend C# logic - it's a pure `Client/` backoffice UI extension (a
TipTap Rich Text Editor extension, see "Repo shape" in `.github/copilot-instructions.md`), so unlike most
Crumpled packages there is no Management API and no OpenAPI/Swashbuckle-vs-native-OpenAPI divergence to
isolate between Umbraco majors. If a merge from `develop/v1` into `develop/v2` hits a genuine
breaking-API conflict in the `@umbraco-cms/backoffice` types the Client code uses, resolve it file-by-file
rather than introducing conditional compilation.

## Commit Messages

This project uses [Conventional Commits](https://www.conventionalcommits.org/) for automated versioning and
changelog generation via semantic-release.

Format: `<type>[optional scope]: <description>`

Common types: `feat` (minor bump), `fix` (patch bump), `chore`/`refactor`/`style`/`test`/`build`/`ci`/`docs`/`perf`/`deps`
(patch bump). A `BREAKING CHANGE:` footer (or `!` after the type) triggers a major bump.
