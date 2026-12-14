// Second half of building the Invisible Media Notice e2e fixture - see tests/e2e/README.md.
//
// scripts/build-seed-db.mjs creates the "Media Notice RTE" data type, the "Media Notice Page"
// document type and the "Media Notice Test"/"Media Notice Clean" nodes through the real backoffice.
// This script then writes the parts that cannot be created that way, directly into the database:
//
//   1. the data type's config: the "Invisible Media Notice" extension enabled AND its status bar
//      item added to the status bar layout (Umbraco only renders status bar items listed there);
//   2. the legacy markup in "Media Notice Test": stored rich text containing images the editor
//      discards on load. It cannot be typed into the editor, because the editor would throw them
//      away, which is exactly the problem this feature reports.
//
// Run it with the DemoSite STOPPED, against the database build-seed-db.mjs just produced. It also
// flushes the write-ahead log into the main database file, so the file can be copied as the fixture.
//
// Usage: node scripts/inject-media-notice-seed.mjs   (Node 22.5 or newer, for node:sqlite)
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");
const DB_PATH =
  process.env.SEED_DB_PATH ??
  path.join(repoRoot, "src/Umbraco.Community.TipTopTipTap.DemoSite/umbraco/Data/Umbraco.sqlite.db");

const EXTENSION_ALIAS = "Umbraco.Community.TipTopTipTap.InvisibleMediaNotice";
const STATUSBAR_ALIAS = "Umbraco.Community.TipTopTipTap.Statusbar.InvisibleMediaNotice";

// A media item that does not exist: every "dead" reference below points at it.
const DEAD_UDI = "umb://media/99999999-aaaa-bbbb-cccc-000000000001";

// One paragraph per situation the notice reports, in the order the tests expect. The wording of each
// paragraph names its case so a failure points at the right one.
const LEGACY_MARKUP = [
  `<p>CASE1 no src, no udi, zero size<img style="width: 0px; height: 0px;"></p>`,
  `<p>CASE2 no src, dead udi, zero size<img data-udi="${DEAD_UDI}" style="width: 0px; height: 0px;"></p>`,
  `<p>CASE3 media src, no udi, zero size<img src="/media/abc/x.jpg" width="0" height="0"></p>`,
  `<p>CASE4 media src, no udi, normal size<img src="/media/abc/y.jpg" width="500" height="300"></p>`,
  `<p>CASE5 stripped src, dead udi<img src="?rmode=max&amp;width=500" data-udi="${DEAD_UDI}"></p>`,
  `<p>CASE6 external image<img src="https://example.com/e.jpg"></p>`,
  `<p>CASE7 empty src, dead udi<img src="" data-udi="${DEAD_UDI}"></p>`,
  `<p>CASE8 no src, dead udi, normal size<img data-udi="${DEAD_UDI}" width="500" height="300"></p>`,
].join("");

const CLEAN_MARKUP = "<p>Nothing to report on this page.</p>";

const asRichTextValue = (markup) =>
  JSON.stringify({ markup, blocks: { contentData: [], settingsData: [], expose: [], Layout: {} } });

const db = new DatabaseSync(DB_PATH);

function one(sql, ...params) {
  const row = db.prepare(sql).get(...params);
  if (!row) throw new Error(`Nothing found for: ${sql} [${params.join(", ")}]`);
  return row;
}

// 1. Data type config.
const dataTypeId = one(`select id from umbracoNode where text = 'Media Notice RTE'`).id;
const config = JSON.parse(one(`select config from umbracoDataType where nodeId = ?`, dataTypeId).config);
config.extensions = Array.from(new Set([...(config.extensions ?? []), EXTENSION_ALIAS]));
config.statusbar = [[STATUSBAR_ALIAS], ["Umb.Tiptap.Statusbar.WordCount"]];
db.prepare(`update umbracoDataType set config = ? where nodeId = ?`).run(JSON.stringify(config), dataTypeId);
console.log(`Data type 'Media Notice RTE' (node ${dataTypeId}): extension enabled, status bar item added.`);

// 2. Property data for both nodes, on every version (the draft and the published copy).
const propertyTypeId = one(
  `select pt.id from cmsPropertyType pt
   join umbracoNode n on n.id = pt.contentTypeId
   where n.text = 'Media Notice Page' and pt.Alias = 'bodyText'`,
).id;

function setBody(nodeName, markup) {
  const nodeId = one(`select id from umbracoNode where text = ?`, nodeName).id;
  const versions = db.prepare(`select id from umbracoContentVersion where nodeId = ?`).all(nodeId);
  if (!versions.length) throw new Error(`No versions for '${nodeName}'`);
  for (const { id: versionId } of versions) {
    db.prepare(`delete from umbracoPropertyData where versionId = ? and propertyTypeId = ?`).run(versionId, propertyTypeId);
    db.prepare(
      `insert into umbracoPropertyData (versionId, propertyTypeId, languageId, segment, textValue) values (?, ?, null, null, ?)`,
    ).run(versionId, propertyTypeId, asRichTextValue(markup));
  }
  console.log(`'${nodeName}' (node ${nodeId}): body written on ${versions.length} version(s).`);
}

setBody("Media Notice Test", LEGACY_MARKUP);
setBody("Media Notice Clean", CLEAN_MARKUP);

// 3. Flush the write-ahead log into the main file so it can be copied on its own.
db.exec("PRAGMA wal_checkpoint(FULL);");
db.close();
console.log("Database checkpointed. Copy it to tests/e2e/fixtures/seed.Umbraco.sqlite.db.");
