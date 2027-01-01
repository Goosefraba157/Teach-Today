// Private suggestion envelopes only. No lesson, record, backup or grading operations.
(function (root) {
  "use strict";
  const sources = ["Original", "Logos"];
  const limit = 1024 * 1024;
  const format = "tt-extra-drafts-1";
  const filename = source => "Extra drafts - " + source + ".json";
  const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
  const string = (value, n) => typeof value === "string" && value.trim() && value.length <= n;
  function exact(value, keys) {
    return value && typeof value === "object" && !Array.isArray(value) &&
      Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
  }
  function validate(pack, expected) {
    if (!exact(pack, ["format", "source", "drafts"]) || pack.format !== format ||
        !sources.includes(pack.source) || (expected && pack.source !== expected) ||
        !Array.isArray(pack.drafts) || pack.drafts.length > 500 ||
        new TextEncoder().encode(JSON.stringify(pack)).length > limit) throw Error("format");
    const seen = new Set();
    for (const d of pack.drafts) {
      if (!exact(d, ["id", "createdAt", "schoolYearId", "groupId", "studentId", "label", "title", "body"]) ||
          typeof d.id !== "string" || !uuid.test(d.id) || seen.has(d.id) ||
          !string(d.createdAt, 24) || !Number.isFinite(Date.parse(d.createdAt)) ||
          new Date(d.createdAt).toISOString() !== d.createdAt ||
          !string(d.schoolYearId, 128) || !string(d.groupId, 256) ||
          !(d.studentId === null || string(d.studentId, 256)) ||
          !string(d.label, 100) || !string(d.title, 150) || !string(d.body, 32000)) throw Error("format");
      seen.add(d.id);
    }
    return pack;
  }

  function append(pack, source, draft) {
    validate(pack, source);
    const prior = pack.drafts.find(d => d.id === draft.id);
    if (prior) {
      validate({format, source, drafts:[draft]}, source);
      if (Object.keys(prior).some(key => prior[key] !== draft[key])) throw Error("conflict");
      return pack;
    }
    return validate({...pack, drafts:[...pack.drafts, draft]}, source);
  }

  function checkHistory(before, after) {
    const byId = new Map(after.drafts.map(d => [d.id, d]));
    for (const item of before.drafts) {
      const current = byId.get(item.id);
      if (!current || Object.keys(item).some(k => item[k] !== current[k])) throw Error("conflict");
    }
  }

  // Require exactly one unshared, teacher-owned match in the existing backup root.
  async function find(get, query) {
    const fields = "nextPageToken,incompleteSearch,files(id,mimeType,ownedByMe,shared,size,version)";
    const result = await get("files?spaces=drive&pageSize=2&fields=" + encodeURIComponent(fields) +
      "&q=" + encodeURIComponent("trashed=false and " + query));
    if (!Array.isArray(result?.files) || result.nextPageToken || result.incompleteSearch ||
        result.files.length > 1 || result.files.some(f => !f?.ownedByMe || f.shared !== false ||
        typeof f.id !== "string" || !/^[\w-]+$/.test(f.id))) throw Error("private");
    return result.files[0];
  }
  async function folder(get) {
    const dir = await find(get, "mimeType='application/vnd.google-apps.folder' and name='Teach Today Backups'");
    if (!dir) throw Error("folder");
    return dir.id;
  }
  async function read(get, parent, source, create, prior) {
    if (!sources.includes(source) || !/^[\w-]+$/.test(parent)) throw Error("private");
    const name = filename(source);
    const lookup = () => find(get, "'" + parent + "' in parents and name='" + name + "'");
    let file = await lookup();
    if (!file && create && !prior) {
      const created = await create({name, parents:[parent], mimeType:"application/json"}, {format, source, drafts:[]});
      file = await lookup();
      if (!file || !created?.id || file.id !== created.id) throw Error("private");
    }
    if (!file) throw Error("missing");
    if (file.mimeType !== "application/json" || !(Number(file.size) > 0 && Number(file.size) <= limit) ||
        !file.version) throw Error("format");
    if (prior && prior.id !== file.id) throw Error("private");
    if (prior?.version === file.version) return prior;
    const pack = validate(await get("files/" + file.id + "?alt=media"), source);
    const verified = await lookup();
    if (verified?.id !== file.id || verified.version !== file.version) throw Error("changed");
    if (prior) checkHistory(prior.pack, pack);
    return {id:file.id, version:file.version, pack};
  }

  const api = {sources, limit, format, filename, validate, append, checkHistory, folder, read};
  if (typeof module !== "undefined") module.exports = api;
  else root.TTExtraDraftInbox = api;
})(globalThis);
