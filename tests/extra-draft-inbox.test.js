const test = require("node:test");
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");
const inbox = require("../extra-draft-inbox.js");
const draft = () => ({id:randomUUID(), createdAt:new Date().toISOString(), schoolYearId:"demo-year",
  groupId:"demo-group", studentId:null, label:"Example", title:"Practice", body:"Review a sample."});
const pack = source => ({format:inbox.format, source, drafts:[draft()]});
const metadata = {id:"demo", version:"1", ownedByMe:true, shared:false, mimeType:"application/json", size:"400"};

test("author separation, retry, immutable versions and original input", () => {
  const a = pack("Original"), b = draft();
  const next = inbox.append(a,"Original",b);
  assert.equal(a.drafts.length,1);
  assert.equal(next.drafts.length,2);
  assert.equal(inbox.append(next,"Original",{...b}),next);
  assert.throws(() => inbox.append(a,"Logos",b));
  assert.throws(() => inbox.append(next,"Original",{...b, body:"edited"}));
  assert.throws(() => inbox.checkHistory(next,a));
  assert.throws(() => inbox.checkHistory(next,{...next,drafts:[a.drafts[0],{...b,title:"edit"}]}));
});

test("reject official fields, duplicate IDs, malformed labels, oversized or wrong sources", () => {
  const a = pack("Logos"), d = a.drafts[0];
  for (const patch of [{lessonNumber:1},{planId:"x"},{id:"x"},{createdAt:"tomorrow"},
      {studentId:""},{label:" "},{body:"x".repeat(32001)}]) {
    assert.throws(() => inbox.validate({...a,drafts:[{...d,...patch}]}));
  }
  assert.throws(() => inbox.validate({...a,drafts:[d,d]}));
  assert.throws(() => inbox.validate(a,"Original"));
  assert.throws(() => inbox.validate({...a, drafts:Array.from({length:40},()=>({...draft(),body:"x".repeat(30000)}))}));
});

test("no automatic creation, opt-in creates only the missing author file and verifies identity", async () => {
  let item, data, posts=0, reads=0;
  const get = async path => {
    if (path.startsWith("files/")) { reads++; return data; }
    return {files:item?[item]:[]};
  };
  await assert.rejects(inbox.read(get,"folder","Logos"), /missing/);
  const create = async (meta, value) => {
    posts++;
    assert.equal(meta.name, "Extra drafts - Logos.json");
    assert.deepEqual(meta.parents, ["folder"]);
    assert.deepEqual(value, {format:"tt-extra-drafts-1",source:"Logos",drafts:[]});
    item = metadata; data = value; return item;
  };
  const first = await inbox.read(get,"folder","Logos",create);
  assert.equal(await inbox.read(get,"folder","Logos",create,first), first);
  assert.equal(reads,1);
  item = {...metadata,version:"2"};
  data = pack("Logos");
  const second = await inbox.read(get,"folder","Logos",create,first);
  assert.equal(second.pack.drafts.length,1);
  item = undefined;
  await assert.rejects(inbox.read(get,"folder","Logos",create,second), /missing/);
  assert.equal(posts,1);
});

test("shared, duplicate, wrong-owner and changing files fail closed before display", async () => {
  for (const result of [{files:[metadata,metadata]}, {files:[{...metadata,shared:true}]},
    {files:[{...metadata,ownedByMe:false}]},{files:[],incompleteSearch:true},{files:[],nextPageToken:"x"}]) {
    await assert.rejects(inbox.folder(async()=>result),/private/);
  }
  let count=0;
  await assert.rejects(inbox.read(async path => path.startsWith("files/") ? pack("Original") :
    {files:[{...metadata,version:String(++count)}]}, "folder","Original"),/changed/);
  await assert.rejects(inbox.read(async path => path.startsWith("files/") ? pack("Logos") :
    {files:[metadata]}, "folder","Original"),/format/);
});
