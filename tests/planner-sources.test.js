const test = require("node:test");
const assert = require("node:assert/strict");
const {nextNumber} = require("../planner-sources.js");
const {readFig} = require("../recommended-next.js");

test("preview never reserves a number and ignores excluded or test plans", () => {
  const group = {lessonSerial:4,history:[{lessonNumber:5},{lessons:[{lessonSequence:6}]},
    {lessonNumber:9,status:"Test"},{lessonNumber:10,excludedFromLessonSequence:true}]};
  const before = JSON.stringify(group);
  assert.equal(nextNumber(group),7);
  assert.equal(nextNumber(group),7);
  assert.equal(JSON.stringify(group),before);
  group.lessonSerial=7;
  assert.equal(nextNumber(group),8);
  group.lessonSerial="invalid";
  assert.equal(nextNumber(group),null);
});

test("check every eligible lesson number when previewing or correcting a record",()=>{
  const {lessonNumberTaken}=require("../sync-safety");
  const plan={lessonNumber:14,lessons:[{lessonSequence:14},{lessonSequence:16}]};
  const g={lessonSerial:9,history:[plan,{status:"Test",lessonNumber:24}]};
  assert.equal(nextNumber(g),17);
  assert.equal(lessonNumberTaken(g,16),true);
  assert.equal(lessonNumberTaken(g,14,plan),false);
  assert.equal(lessonNumberTaken(g,24),false);
  for(const lessonSerial of [-1,"invalid",1.25,Number.MAX_SAFE_INTEGER])assert.equal(nextNumber({...g,lessonSerial}),null);
});

test("import cannot supply a plan ID, active student or official number", () => {
  const file={format:"tt-fig-1",focus:"Practice",evidence:"match",sections:Array(9).fill("review"),
    customize:{page:2,type:"AB",half:"bottom",sentence:4,studentId:"other",lessonNumber:27,savedPlanId:"other",
      picks:{section2Current:["test"]},slots:Array(5).fill({word:"test",substep:"2.1"})}};
  const read = () => readFig(JSON.stringify(file),"match").selection;
  assert.equal(read().savedPlanId,undefined);
  assert.equal(read().studentId,undefined);
  assert.equal(read().lessonNumber,undefined);
  assert.equal(read().substep,undefined);
  file.customize.substep="3.1";
  assert.equal(read().substep,"3.1");
  file.customize.substep="../other";
  assert.throws(read,/format/);
  delete file.customize.substep;
  file.customize.picks.savedPlanId=["bad"];
  assert.throws(read,/format/);
  delete file.customize.picks.savedPlanId;
  file.customize.picks.section2Current=["<iframe>"];
  assert.throws(read,/format/);
  file.customize.picks.section2Current=["test"];
  file.customize.slots.pop();
  assert.throws(read,/format/);
});

test("student shortcuts prefer matching selections and honor an explicit source", () => {
  const {previewSource} = require("../planner-sources.js");
  assert.equal(previewSource("manual",true),"fig");
  assert.equal(previewSource("manual",false),"app");
  assert.equal(previewSource("app",true),"app");
  assert.equal(previewSource("fig",false),"fig");
});
