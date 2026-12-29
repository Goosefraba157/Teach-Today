const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const read = file => fs.readFileSync(require.resolve("../" + file), "utf8");
const teacher = read("teach-today.js");
const worker = read("service-worker.js");
const keys = "all am an ang ing ong ung ank ink onk unk ild ind old ost olt".split(" ");

test("Section 1 offers recorded cards only at their introduced substeps", () => {
  const app = read("app.js");
  const context = { escapeHtml: String, isAtLeastSubstep: (a, b) => Number(a) >= Number(b) };
  vm.runInNewContext([
    app.slice(app.indexOf("const knownWeldedAndExceptions ="), app.indexOf("const knownPrefixes =")),
    teacher.slice(teacher.indexOf("const ttGluedDrills ="), teacher.indexOf("function ttBindSection1Controls")),
    teacher.slice(teacher.indexOf("function ttSection1GluedCards"), teacher.indexOf("function ttChipList"))
  ].join("\n"), context);
  for (const [step, count] of [["1.3",0],["1.4",1],["1.5",3],["2.1",11],["2.3",16],["6.4",16]]) {
    const html = context.ttSoundCardHtml(context.ttSection1GluedCards(step), "glued");
    assert.deepEqual(Array.from(html.matchAll(/data-glued-drill="(\w+)"/g), match => match[1]).sort(), keys.slice(0,count).sort());
  }
  assert.doesNotMatch(context.ttSoundCardHtml([{label:"all"}], "element"), /button/);
  for (const key of keys) {
    const file = "Audio for Sounds/Glued Sounds/" + key + ".m4a";
    assert.ok(fs.statSync(require.resolve("../" + file)).size > 0);
    assert.ok(worker.includes("./" + encodeURI(file)));
  }
});

test("cached M4A requests support browser byte ranges offline", async () => {
  let fetchHandler;
  vm.runInNewContext(worker, {
    self: {location: {origin:"https://example.org"}, addEventListener(type, fn) { if (type === "fetch") fetchHandler = fn; }},
    caches: {match: async () => new Response("0123456789")}, URL, Response
  });
  for (const [range, status, body] of [["bytes=0-1",206,"01"],["bytes=6-",206,"6789"],["bytes=10-",416,""],["",200,"0123456789"]]) {
    let result;
    const request = new Request("https://example.org/Teach-Today/Audio%20for%20Sounds/Glued%20Sounds/ink.m4a", {headers:{Range:range}});
    fetchHandler({request, respondWith(p) {result=p;}});
    const response = await result;
    assert.equal(response.status,status);
    assert.equal(await response.text(),body);
  }
});
