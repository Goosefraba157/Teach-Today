"use strict";

const { readFileSync } = require("node:fs");

function browserModule(path, resolve) {
  const source = readFileSync(require.resolve(path), "utf8");
  return `(function (require) { const module = { exports: {} };\n${source}\nreturn module.exports; })(${resolve})`;
}

// Loaded only by the isolated browser tests, never by a public V1 page.
const browserSource = `(() => {
  const safety = ${browserModule("../../sync-safety.js", "undefined")};
  const model = ${browserModule("../lesson-sync-center-model.cjs", "() => safety")};
  window.demoOutbox = ${browserModule("./outbox.cjs", `path => path.includes("sync-safety") ? safety : model`)};
})();`;

module.exports = { browserSource };
