const test = require("node:test");
const assert = require("node:assert/strict");
const src = require("node:fs").readFileSync(require.resolve("../teach-today.js"), "utf8");
const pilot = Function(src.slice(src.indexOf("function ttOfficialLessonPlans"), src.indexOf("function ttRecalculateLessonSerial"))
  + src.slice(src.indexOf("function ttDecodingPilot"), src.indexOf("function ttIndividualSuggestion"))
  + "return ttDecodingPilot")();
const index = { "2.1": { AB: { 2: {}, 4: {} } } };
const plan = { id:"p", source:"TeachToday", status:"In progress", lessons:[{id:"l",substep:"2.1",readerLevel:"AB",wordlistPageNumber:2}] };
const group = { id:"g",students:["Example"],studentIds:{Example:"s"},schoolYearId:"y",readerLevel:"AB",substep:"2.1",lessonSerial:28,history:[plan] };
const row = { studentId:"s",planId:"p",lessonId:"l",groupId:"g",schoolYearId:"y",level:"AB",substep:"2.1",wordlistPage:2,date:"2026-10-01",total:15,correct:14,automaticity:false };
test("partial lesson gives a preview without advancing counters or closing the lesson", () => {
  const before = JSON.stringify(group);
  const result = pilot(group,[row],index,plan);
  assert.equal(result.page,4);
  assert.match(result.message,/pending/);
  assert.equal(JSON.stringify(group),before);
});
test("latest decoding attempt decides, including when dictation is recorded", () => {
  const g = {...group,dictationAssessments:[{...row,assessmentStatus:"assessed",assessedCategories:["5 real words"]}]};
  const result = pilot(g,[{...row,date:"2026-10-02",correct:12},row],index);
  assert.equal(result.page,2);
  assert.match(result.message,/recorded/);
});
test("reject unrelated or incomplete evidence and shared groups", () => {
  for (const patch of [{studentId:"other"},{planId:"other"},{lessonId:"other"},{schoolYearId:"other"},{total:5},{correct:null}])
    assert.equal(pilot(group,[{...row,...patch}],index),null);
  assert.equal(pilot({...group,students:["Example","Other"]},[row],index),null);
  assert.equal(pilot(group,[row],index,{id:"other"}),null);
});
