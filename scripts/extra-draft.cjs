// Prepare a new private snapshot for one author. Never upload or change the originals.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const {append, sources} = require("../extra-draft-inbox.js");
function prepare(source, inbox, suggestion) {
  if (!sources.includes(source)) throw Error("source");
  const dir = fs.realpathSync(path.resolve(__dirname, "../private-input"));
  function load(file) {
    const full = fs.realpathSync(file);
    if (!full.startsWith(dir + path.sep) || !full.endsWith(".json")) throw Error("private");
    return JSON.parse(fs.readFileSync(full, "utf8"));
  }
  const prior = load(inbox), draft = load(suggestion);
  const next = append(prior, source, draft);
  if (next === prior) return "Already present. No delivery needed.";
  const output = path.join(dir, source + "-extra-" + draft.id + ".json");
  fs.writeFileSync(output, JSON.stringify(next), {flag:"wx", mode:0o600});
  if (JSON.stringify(load(output)) !== JSON.stringify(next)) throw Error("readback");
  return "Prepared " + next.drafts.length + " drafts. Verify the Drive version before delivery.";
}
if (require.main === module) {
  try { console.log(prepare(...process.argv.slice(2))); }
  catch {
    console.error("No delivery. Check source, private-input paths, prior snapshot, draft format and output collision.");
    process.exitCode = 1;
  }
}
