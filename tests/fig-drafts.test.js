const assert=require("node:assert/strict");
const {test}=require("node:test");
const {version,fields,render,draftFileName}=require("../scripts/fig-drafts.cjs");
const {PDFDocument}=require("../vendor/pdf-lib.min.js");
const entry={focus:"Check the ending.",sections:Array(9).fill("Repeat."),
  customize:{type:"AB",page:3,half:"top",sentence:6,picks:{section2Review:["blue"]},
    slots:["cat","dog","fox","bat","box"].map(word=>({word}))}};
test("a notes-only or word revision changes the private revision",()=>{
  const name=e=>draftFileName(17,"Example","1.3",e);
  assert.match(name(entry),/^17i-D-[a-f0-9]{12} - Example - 1\.3 p3\.pdf$/);
  assert.notEqual(name(entry),name({...entry,focus:"Another suggestion"}));
  assert.notEqual(name({...entry,evidence:"one"}),name({...entry,evidence:"two"}));
  assert.notEqual(version(entry),version({...entry,focus:"Check the start."}));
  assert.notEqual(version(entry),version({...entry,customize:{...entry.customize,page:4}}));
});
test("draft is a fillable copy with isolated fields and no prefilled sample text",async()=>{
  global.window={};
  require("../wilson-lp-template");
  const info={rows:[],proof:{examples:[]},action:"Review",counts:"One",stats:"Two",baseline:"A",projection:"B",pace:"C"};
  const data=fields(entry,info,"Example","1.3",9,"2027-01-06",version(entry));
  const bytes=await render(Buffer.from(window.wilsonLessonPlanTemplateBase64,"base64"),data,entry.customize);
  const form=(await PDFDocument.load(bytes)).getForm();
  assert.equal(form.getTextField("Student Name/Group").getText(),"Example");
  const notes=form.getTextField("Additional Notes").getText();
  assert.match(notes,/Check the ending/);
  assert.doesNotMatch(notes,/Mr\. Fig|DRAFT|Proposed number|No lesson started/i);
  assert.ok(!notes.includes(version(entry)));
  assert.ok(!form.getTextField("10 LRF Notes").getText());
  assert.ok(form.getCheckBox("4 WR Charting Page Top Check").isChecked());
  assert.ok(!form.getCheckBox("4 WR Charting Page Bottom Check").isChecked());
});
