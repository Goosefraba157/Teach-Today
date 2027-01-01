const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { webcrypto } = require("node:crypto");
const source = require("node:fs").readFileSync("teach-today.js", "utf8");
function section(start, end) {
  const i=source.indexOf(start), j=source.indexOf(end,i);
  assert.ok(i>=0 && j>i);
  return source.slice(i,j);
}
function device(store=new Map()) {
  const ctx=vm.createContext({
    crypto:webcrypto, Uint8Array, Blob, Date,
    ttLessonStartDateKey:()=>"2027-01-01", ttWilsonStudents:()=>["Test"],
    localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}
  });
  vm.runInContext([
    section("function ttLessonFileDeviceTag(", "function ttLessonBundleSaveStatus("),
    section("async function ttDocumentSha256Hex(", "function ttLessonPlanGroupFolderName("),
    section("async function ttSaveDriveLessonPlanPdf(", "async function ttSaveDriveChartingPdf("),
    section("async function ttBuildWilsonLessonPlanPdf(", "function ttDocumentBytesBase64("),
    section("function ttDriveQueryValue(", "const ttDriveNamedFolderRequests")
  ].join("\n"),ctx);
  return ctx;
}
test("installation tag survives reload, separates devices and leaves the official number intact",async()=>{
  const storage=new Map(),a=device(storage),b=device(),plan={id:"one",lessonNumber:17};
  const lesson={individualStudentId:"fictional",substep:"2.5"};
  const name=async(c,bytes)=>c.ttLessonPlanArchiveFileName({},lesson,plan,"Completed",await c.ttDocumentSha256Hex(new Uint8Array(bytes)));
  const first=await name(a,[1,2]);
  assert.match(first,/17i .*completed - D[A-F0-9]{10}-[a-f0-9]{24}\.pdf$/);
  assert.equal(await name(device(storage),[1,2]),first);
  assert.notEqual(await name(b,[1,2]),first);
  assert.notEqual(await name(a,[2,1]),first);
  assert.equal(storage.size,1);
  assert.deepEqual(plan,{id:"one",lessonNumber:17});
  const groupName=a.ttLessonPlanArchiveFileName({name:"A/".repeat(100)}, {},plan,"Planned","a".repeat(64));
  assert.match(groupName,/Lesson 17 .*planned - D/);
  assert.match(groupName,/^[a-z0-9 ._()-]+\.pdf$/i);
  assert.ok(groupName.length<=154);
  assert.match(a.ttTaggedLessonFile("History.html"),/\.html$/);
});
test("a storage failure keeps a session label, not an untagged filename",()=>{
  const c=device(null);
  const tag=c.ttLessonFileDeviceTag();
  assert.match(tag,/^D[0-9A-F]{10}$/);
  assert.ok(c.ttTaggedLessonFile("Lesson.pdf").includes(tag));
});
test("unchanged archived form renders consistently, changed text creates another copy",async()=>{
  const c=device();
  const lib=require("../vendor/pdf-lib.min.js");
  const template=await lib.PDFDocument.create();
  template.addPage();
  template.getForm().createTextField("Example").addToPage(template.getPage(0));
  c.window={PDFLib:lib,wilsonLessonPlanTemplateBase64:Buffer.from(await template.save()).toString("base64")};
  c.ttBase64ToUint8Array=s=>new Uint8Array(Buffer.from(s,"base64"));
  c.ttSetPdfTextField=(form,k,v)=>form.getTextField(k).setText(v);
  const build=(v,day)=>c.ttBuildWilsonLessonPlanPdf({}, {}, {}, {},new Date(day),{
    snapshotAt:"2027-01-01T12:00:00Z",fillable:true,fields:{text:{Example:v},checks:[]}
  });
  const first=await build("one","2027-01-02");
  assert.deepEqual(await build("one","2027-02-02"),first);
  assert.notDeepEqual(await build("two","2027-02-02"),first);
});
test("Drive retries verify an existing copy, never replace divergent or ambiguous files",async()=>{
  const c=device(),bytes=new Uint8Array([1,2,3]);
  let files=[],body=bytes,uploads=0;
  Object.assign(c,{
    ttEnsureDrivePermission:async()=>true,ttIndependentDriveFolderName:"Backups",
    ttDriveNamedFolder:async n=>n,ttDriveHeaders:()=>({}),
    ttDriveRequest:async query=>{assert.match(decodeURIComponent(query),/Completed.*in parents/);return {files};},
    ttDriveUploadMultipart:async(metadata,blob,id)=>{
      assert.equal(id,undefined);assert.deepEqual([...metadata.parents],["Completed"]);
      uploads++;files=[{id:"file",size:blob.size}];throw Error("connection lost");
    },
    ttDriveFetch:async()=>({ok:true,arrayBuffer:async()=>body.buffer})
  });
  const save=()=>c.ttSaveDriveLessonPlanPdf(bytes,"copy.pdf","Completed","Group");
  await assert.rejects(save(),/connection lost/);
  assert.equal((await save()).id,"file");
  body=new Uint8Array([3,2,1]);
  await assert.rejects(save(),/readback/);
  files.push({id:"dup",size:3});
  await assert.rejects(save(),/single lesson/);
  assert.equal(uploads,1);
});
test("Apple document writer preserves external changes and accepts identical retries", {
  skip:process.platform!=="darwin"
},()=>{
  const swift=require("node:fs").readFileSync("ios/TeachTodayStageProof/App/TeacherWebViewController.swift","utf8");
  const fn=swift.slice(swift.indexOf("    private static func publishLessonCopy"),swift.indexOf("    private func performDocumentSave"));
  const pattern=swift.match(/if fileName\.range\(of: (#".*?"#), options: .regularExpression/)[1];
  const script=`
    import Foundation
    private enum BackupError: Error { case lessonConflict }
    struct Fixture {
      ${fn}
      static func check() throws {
        let folder=FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at:folder,withIntermediateDirectories:false)
        defer { try? FileManager.default.removeItem(at:folder) }
        let stem="Lesson 17 - D0123456789-0123456789abcdef01234567"
        for end in [".pdf"," - item 1.pdf"," - part 2 of 3.pdf"] {
          precondition((stem + end).range(of: ${pattern},options:.regularExpression) != nil)
        }
        precondition("Charting.pdf".range(of: ${pattern},options:.regularExpression) == nil)
        let file=folder.appendingPathComponent(stem + ".pdf")
        let original=Data([1,2,3]), edited=Data([3,2,1])
        try publishLessonCopy(original,to:file)
        try publishLessonCopy(original,to:file)
        try edited.write(to:file,options:.atomic)
        do { try publishLessonCopy(original,to:file); fatalError("overwrote edit") }
        catch BackupError.lessonConflict {}
        let saved=try Data(contentsOf:file)
        let filenames=try FileManager.default.contentsOfDirectory(atPath:folder.path)
        precondition(saved==edited && filenames.count==1)
      }
    }
    try Fixture.check()
  `;
  require("node:child_process").execFileSync("swift",["-"],{input:script,timeout:60000});
});
