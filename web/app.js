(() => {
  // discovery.js
  function genres(item) {
    return new Set(String(item.genre || "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean));
  }
  function recommendations(candidates, favorites = [], history2 = []) {
    const blocked = /* @__PURE__ */ new Set(), weights = /* @__PURE__ */ new Map();
    function add3(item, weight) {
      blocked.add(item.id);
      for (const genre of genres(item)) weights.set(genre, (weights.get(genre) || 0) + weight);
    }
    for (const item of favorites) add3(item, 3);
    history2.forEach((item, index) => add3(item, (item.finished ? 2 : 1) / (1 + index / 8)));
    const picks = [];
    for (const item of candidates) {
      if (blocked.has(item.id)) continue;
      blocked.add(item.id);
      const common = [...genres(item)].filter((g) => weights.has(g));
      if (!common.length) continue;
      const score2 = common.reduce((n, g) => n + Math.log1p(weights.get(g)), 0);
      picks.push({ item, score: score2 });
    }
    return picks.sort((a, b) => b.score - a.score).slice(0, 12).map(({ item }) => item);
  }
  function discovery(host, item, { list: list3, row: row2, active: active2 }) {
    var _a;
    const choices2 = [];
    const related = document.createElement("div");
    related.className = "discoverRows";
    const trigger = document.createElement("div");
    trigger.className = "discoverTrigger";
    const output = document.createElement("div");
    output.className = "discoverOutput";
    output.setAttribute("aria-live", "polite");
    related.append(trigger, output);
    host.append(related);
    let serial = 0;
    function button2(text2, heading, path, params) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = text2;
      b.setAttribute("aria-expanded", "false");
      choices2.push(b);
      b.onclick = async () => {
        const collapse = b.getAttribute("aria-expanded") === "true";
        const current2 = ++serial;
        for (const el of choices2) el.setAttribute("aria-expanded", "false");
        output.replaceChildren();
        if (collapse) return;
        b.setAttribute("aria-expanded", "true");
        output.textContent = "\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0430\u2026";
        try {
          const rows = await list3(path, params);
          if (current2 !== serial || !active2() || !host.isConnected) return;
          const seen = /* @__PURE__ */ new Set([item.id]);
          const selected = rows.filter((x) => {
            if (seen.has(x.id)) return false;
            seen.add(x.id);
            return true;
          });
          output.innerHTML = row2(heading, selected) || "\u0414\u0440\u0443\u0433\u0438\u0445 \u0441\u043E\u0432\u043F\u0430\u0434\u0435\u043D\u0438\u0439 \u043F\u043E\u043A\u0430 \u043D\u0435\u0442.";
        } catch {
          if (current2 !== serial || !active2()) return;
          output.textContent = "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C. \u041D\u0430\u0436\u043C\u0438 \u0435\u0449\u0451 \u0440\u0430\u0437.";
          b.setAttribute("aria-expanded", "false");
        }
      };
      return b;
    }
    for (const fact of host.querySelectorAll(".facts>div")) {
      const label = fact.querySelector("small");
      const field = { "\u0412 \u0440\u043E\u043B\u044F\u0445": "cast", "\u0420\u0435\u0436\u0438\u0441\u0441\u0451\u0440": "director" }[label == null ? void 0 : label.textContent];
      if (!field || !((_a = item[field]) == null ? void 0 : _a.length)) continue;
      const names2 = document.createElement("span");
      names2.className = "discoverPeople";
      for (const name of new Set(item[field])) {
        names2.append(button2(name, name, "/items/search", { field, q: name, page: 1 }));
      }
      fact.replaceChildren(label, names2);
    }
    trigger.append(button2("\u041F\u043E\u0445\u043E\u0436\u0438\u0435 \u0444\u0438\u043B\u044C\u043C\u044B \u0438 \u0441\u0435\u0440\u0438\u0430\u043B\u044B", "\u041F\u043E\u0445\u043E\u0436\u0438\u0435", "/items/similar", { id: item.id }));
  }

  // vault.js
  var opening;
  function db() {
    if (!opening) opening = new Promise((resolve, reject) => {
      const req = indexedDB.open("frame.offline.v1", 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore("videos", { keyPath: "key" });
        req.result.createObjectStore("parts");
      };
      req.onerror = () => reject(req.error);
      req.onsuccess = () => resolve(req.result);
    });
    return opening;
  }
  async function tx(fn, write2 = false) {
    const connection = await db();
    return new Promise((resolve, reject) => {
      const t = connection.transaction(["videos", "parts"], write2 ? "readwrite" : "readonly");
      let result;
      t.oncomplete = () => resolve(result == null ? void 0 : result.result);
      t.onabort = () => reject(t.error || new Error("stale"));
      result = fn(t.objectStore("videos"), t.objectStore("parts"), t);
    });
  }
  var range = (k) => IDBKeyRange.bound([k, 0], [k, Number.MAX_SAFE_INTEGER]);
  var list = () => tx((v) => v.getAll());
  var add = (record) => tx((v) => v.add(record), true);
  var remove = (r) => tx((v, p, t) => {
    const q = v.get(r.key);
    q.onsuccess = () => {
      var _a;
      if (((_a = q.result) == null ? void 0 : _a.created) !== r.created) return t.abort();
      v.delete(r.key);
      p.delete(range(r.key));
    };
  }, true);
  async function video(r) {
    const parts = await tx((v, p) => p.getAll(range(r.key)));
    const f = new File(parts, r.name, { type: "video/mp4", lastModified: r.created });
    if (!r.done || !r.bytes || f.size !== r.bytes) throw Error("missing");
    return f;
  }
  function storage(r) {
    return { async createWritable() {
      let buffer = [], pending2 = 0;
      async function commit(done = false) {
        if (!pending2 && !done) return;
        const blob = new Blob(buffer);
        const next = { ...r, bytes: r.bytes + pending2, done };
        await tx((v, p, t) => {
          const q = v.get(r.key);
          q.onsuccess = () => {
            const prev = q.result;
            if (!prev || prev.created !== r.created || prev.bytes !== r.bytes || prev.done) return t.abort();
            if (pending2) p.add(blob, [r.key, r.bytes]);
            v.put(next);
          };
        }, true);
        Object.assign(r, next);
        buffer = [];
        pending2 = 0;
      }
      return {
        async restore() {
          if (!r.bytes) return;
          const chunks = await tx((v, p) => p.getAll(IDBKeyRange.bound([r.key, Math.max(0, r.bytes - 65536 - 1)], [r.key, r.bytes])));
          let tail = new Blob(chunks);
          if (tail.size < Math.min(65536, r.bytes)) {
            const prior = await tx((v, p) => p.openCursor(IDBKeyRange.bound([r.key, 0], [r.key, Math.max(0, r.bytes - 65536 - 1)], false, true), "prev"));
            if (prior) tail = new Blob([prior.value, tail]);
          }
          const bytes = new Uint8Array(await tail.slice(-65536).arrayBuffer());
          if (bytes.length !== Math.min(65536, r.bytes)) throw Error("missing");
          return { bytes: r.bytes, total: r.total, tag: r.tag, tail: bytes };
        },
        async write(chunk, total, tag) {
          r.total = total;
          r.tag = tag;
          buffer.push(chunk.slice());
          pending2 += chunk.length;
          if (pending2 >= 2097152) await commit();
        },
        flush: () => commit(),
        close: () => commit(true),
        abort: async () => {
        }
      };
    } };
  }
  var addBatch = (records) => tx((v) => {
    for (const r of records) v.add(r);
  }, true);
  async function segment(r, blob, count, signature) {
    const next = { ...r, signature, count, parts: (r.parts || 0) + 1, bytes: r.bytes + blob.size };
    next.done = next.parts === count;
    await tx((v, p, t) => {
      const q = v.get(r.key);
      q.onsuccess = () => {
        const prev = q.result;
        if (!prev || prev.created !== r.created || prev.bytes !== r.bytes || prev.done) return t.abort();
        p.add(blob, [r.key, r.parts || 0]);
        v.put(next);
      };
    }, true);
    Object.assign(r, next);
  }
  var part = (r, i) => tx((v, p) => p.get([r.key, i]));
  async function partsForExport(r) {
    const parts = await tx((v, p) => p.getAll(range(r.key)));
    if (!r.done || parts.length !== r.count || parts.reduce((n, b) => n + b.size, 0) !== r.bytes) throw Error("missing");
    return parts;
  }
  async function saveCaptions(r, captions) {
    await tx((v, p, t) => {
      const q = v.get(r.key);
      q.onsuccess = () => {
        const stored = q.result;
        if (!(stored == null ? void 0 : stored.done) || stored.created !== r.created) return t.abort();
        v.put({ ...stored, captions });
      };
    }, true);
    r.captions = captions;
  }

  // trackorder.js
  async function preferTrack(file, index, count) {
    const check2 = (ok) => {
      if (!ok) throw new Error("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043E\u043F\u043E\u0441\u0442\u0430\u0432\u0438\u0442\u044C \u043E\u0437\u0432\u0443\u0447\u043A\u0438 \u0441 \u0434\u043E\u0440\u043E\u0436\u043A\u0430\u043C\u0438 MP4.");
    };
    check2(Number.isSafeInteger(file.size) && Number.isInteger(index) && Number.isInteger(count) && index >= 0 && index < count);
    let budget = 4096;
    const read5 = async (start2, end) => {
      const data = await file.slice(start2, end).arrayBuffer();
      check2(data.byteLength === end - start2);
      return new DataView(data);
    };
    const code = (v, i) => String.fromCharCode(v.getUint8(i), v.getUint8(i + 1), v.getUint8(i + 2), v.getUint8(i + 3));
    async function children({ body: body2, end }, root2 = false) {
      const boxes2 = [];
      for (let start2 = body2; start2 < end; ) {
        check2(--budget >= 0 && start2 + 8 <= end);
        const header = await read5(start2, Math.min(end, start2 + 16));
        let size3 = header.getUint32(0), length = 8;
        if (size3 === 1) {
          check2(header.byteLength === 16);
          size3 = header.getUint32(8) * 4294967296 + header.getUint32(12);
          length = 16;
        } else if (!size3) {
          check2(root2);
          size3 = end - start2;
        }
        check2(Number.isSafeInteger(size3) && size3 >= length && size3 <= end - start2);
        boxes2.push({ start: start2, body: start2 + length, end: start2 + size3, type: code(header, 4) });
        start2 += size3;
      }
      return boxes2;
    }
    function one(boxes2, type) {
      const found = boxes2.filter((b) => b.type === type);
      check2(found.length === 1);
      return found[0];
    }
    const moov = one(await children({ body: 0, end: file.size }, true), "moov");
    const boxes = await children(moov);
    const audio = [];
    for (const trak of boxes.filter((b) => b.type === "trak")) {
      const parts = await children(trak);
      const handler = one(await children(one(parts, "mdia")), "hdlr");
      check2(handler.body + 12 <= handler.end);
      if (code(await read5(handler.body + 8, handler.body + 12), 0) !== "soun") continue;
      const head = one(parts, "tkhd");
      check2(head.body + 4 <= head.end);
      const flags = await read5(head.body, head.body + 4);
      check2(flags.getUint8(0) <= 1);
      audio.push({ trak, at: head.body + 3, flags: flags.getUint8(3) });
    }
    check2(audio.length === count);
    const ordered = [audio[index], ...audio.filter((_, i) => i !== index)];
    const output = [];
    let cursor = 0;
    for (let i = 0; i < audio.length; i++) {
      const slot = audio[i].trak;
      const { trak, at, flags } = ordered[i];
      output.push(
        file.slice(cursor, slot.start),
        file.slice(trak.start, at),
        Uint8Array.of(flags & 254 | (i === 0 ? 1 : 0)),
        file.slice(at + 1, trak.end)
      );
      cursor = slot.end;
    }
    output.push(file.slice(cursor));
    const result = new File(output, file.name, { type: file.type || "video/mp4", lastModified: file.lastModified });
    check2(result.size === file.size);
    return result;
  }

  // offline-check.js
  var size = (n) => n < 1024 ** 3 ? Math.ceil(n / 1048576) + " \u041C\u0411" : (n / 1024 ** 3).toFixed(2) + " \u0413\u0411";
  var valid = (condition) => {
    if (!condition) throw Error("missing");
  };
  async function inspectSegments(parts) {
    var _a;
    valid(parts.length >= 2 && parts.every((b) => (b == null ? void 0 : b.size) > 0));
    const playlist = async (blob) => {
      valid(blob.size <= 8 * 1024 * 1024);
      const text2 = await blob.text();
      valid(text2.startsWith("#EXTM3U"));
      return text2;
    };
    const index = await playlist(parts[parts.length - 1]);
    const separate = index.includes("#EXT-X-STREAM-INF:");
    if (separate) valid(parts.length >= 5 && index.includes('URI="sound.m3u8"') && index.includes("\nvideo.m3u8\n"));
    const count = parts.length - (separate ? 3 : 1);
    const lists = separate ? await Promise.all(parts.slice(-3, -1).map(playlist)) : [index];
    const used = /* @__PURE__ */ new Set();
    for (const list3 of lists) {
      valid(list3.includes("#EXT-X-ENDLIST") && list3.includes("#EXTINF:"));
      let segments2 = 0;
      for (const line of list3.split("\n")) {
        if (!line) continue;
        let id;
        if (line.startsWith("#EXT-X-MAP:")) id = (_a = line.match(/URI="(\d+)"/)) == null ? void 0 : _a[1];
        else if (line.startsWith("#")) continue;
        else {
          segments2++;
          id = line;
        }
        valid(/^\d+$/.test(id) && Number(id) < count);
        used.add(Number(id));
      }
      valid(segments2 > 0);
    }
    valid(used.size === count);
    return count;
  }
  async function probe(file) {
    const video2 = document.createElement("video"), url = URL.createObjectURL(file);
    try {
      await new Promise((ok, fail3) => {
        const timer2 = setTimeout(fail3, 6e3);
        video2.onloadedmetadata = () => {
          clearTimeout(timer2);
          video2.duration > 0 && video2.videoWidth ? ok() : fail3();
        };
        video2.onerror = () => {
          clearTimeout(timer2);
          fail3();
        };
        video2.preload = "metadata";
        video2.muted = true;
        video2.playsInline = true;
        video2.src = url;
      });
    } finally {
      video2.removeAttribute("src");
      video2.load();
      URL.revokeObjectURL(url);
    }
  }
  async function check(r) {
    var _a;
    if (r.hls) {
      const n = await inspectSegments(await partsForExport(r));
      if (!((_a = navigator.serviceWorker) == null ? void 0 : _a.controller)) return "\u0414\u043B\u044F \u0437\u0430\u043F\u0443\u0441\u043A\u0430 HLS \u043E\u0442\u043A\u0440\u043E\u0439 Frame \u0437\u0430\u043D\u043E\u0432\u043E";
      return { label: "HLS \xB7 \u043F\u0440\u043E\u0432\u0435\u0440\u0435\u043D\u043E \u0447\u0430\u0441\u0442\u0435\u0439 \u0432\u0438\u0434\u0435\u043E \u0438 \u0437\u0432\u0443\u043A\u0430 \u2014 " + n };
    }
    const file = await video(r);
    if (r.total && r.total !== file.size) return "\u0420\u0430\u0437\u043C\u0435\u0440 MP4 \u043D\u0435 \u0441\u043E\u0432\u043F\u0430\u0434\u0430\u0435\u0442 \u0441 \u0437\u0430\u044F\u0432\u043B\u0435\u043D\u043D\u044B\u043C";
    try {
      await probe(file);
    } catch {
      return "\u0411\u0440\u0430\u0443\u0437\u0435\u0440 \u043D\u0435 \u0441\u043C\u043E\u0433 \u043E\u0442\u043A\u0440\u044B\u0442\u044C MP4. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u0432\u043E\u0441\u043F\u0440\u043E\u0438\u0437\u0432\u0435\u0434\u0435\u043D\u0438\u0435 \u0432\u0440\u0443\u0447\u043D\u0443\u044E";
    }
    if (r.audio) try {
      await preferTrack(file, r.audio.index, r.audio.count);
    } catch {
      return "\u0423\u0442\u043E\u0447\u043D\u0438 \u043E\u0437\u0432\u0443\u0447\u043A\u0443 \u0432 \u043F\u043B\u0435\u0435\u0440\u0435. \u0414\u043E\u0440\u043E\u0436\u043A\u0438 \u043E\u0442\u043B\u0438\u0447\u0430\u044E\u0442\u0441\u044F \u043E\u0442 \u043A\u0430\u0442\u0430\u043B\u043E\u0433\u0430";
    }
    return { label: "MP4 \xB7 \u0440\u0430\u0437\u043C\u0435\u0440 \u0438 \u043C\u0435\u0442\u0430\u0434\u0430\u043D\u043D\u044B\u0435 \u043F\u0440\u043E\u0432\u0435\u0440\u0435\u043D\u044B" };
  }
  function audioAndCaptions(r) {
    var _a;
    const subtitles = (r.captions || []).filter((s) => {
      var _a2;
      return (_a2 = s == null ? void 0 : s.text) == null ? void 0 : _a2.includes("-->");
    }).length;
    return [
      r.quality,
      size(r.bytes),
      ((_a = r.audio) == null ? void 0 : _a.label) ? "\u041E\u0437\u0432\u0443\u0447\u043A\u0430 \xB7 " + r.audio.label : "\u041E\u0437\u0432\u0443\u0447\u043A\u0430 \u043D\u0435 \u0443\u043A\u0430\u0437\u0430\u043D\u0430",
      subtitles ? "\u0420\u0443\u0441\u0441\u043A\u0438\u0435 \u0441\u0443\u0431\u0442\u0438\u0442\u0440\u044B \xB7 " + subtitles : "\u041E\u0442\u0434\u0435\u043B\u044C\u043D\u044B\u0435 \u0440\u0443\u0441\u0441\u043A\u0438\u0435 \u0441\u0443\u0431\u0442\u0438\u0442\u0440\u044B \u043D\u0435 \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u044B"
    ].filter(Boolean).join(" \xB7 ");
  }
  function mountCheck(host, copies2) {
    host.replaceChildren();
    host.hidden = (copies2 == null ? void 0 : copies2.length) === 0;
    if (host.hidden) return;
    host.classList.add("offlineCheck");
    const button2 = document.createElement("button"), status = document.createElement("small"), rows = document.createElement("div");
    status.setAttribute("role", "status");
    button2.textContent = "\u041F\u0440\u043E\u0432\u0435\u0440\u0438\u0442\u044C \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0438";
    host.append(button2, status, rows);
    button2.onclick = async () => {
      if (button2.disabled) return;
      rows.replaceChildren();
      button2.disabled = true;
      status.textContent = "\u041F\u0440\u043E\u0432\u0435\u0440\u044F\u0435\u043C \u043F\u0430\u043C\u044F\u0442\u044C \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0430\u2026";
      try {
        const records = await list(), done = records.filter((r) => r.done);
        let good = 0;
        for (const r of done) {
          if (!status.isConnected) return;
          status.textContent = "\u041F\u0440\u043E\u0432\u0435\u0440\u044F\u0435\u043C \xB7 " + r.name;
          let result;
          try {
            result = await check(r);
          } catch {
            result = "\u0427\u0430\u0441\u0442\u044C \u0434\u0430\u043D\u043D\u044B\u0445 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u0430. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u0437\u0430\u043F\u0438\u0441\u044C \u0432\u0440\u0443\u0447\u043D\u0443\u044E";
          }
          if (result.label) good++;
          const row2 = document.createElement("div");
          const name = document.createElement("strong"), out = document.createElement("small");
          name.textContent = r.name;
          out.textContent = (result.label || result) + " \xB7 " + audioAndCaptions(r);
          if (!result.label) out.className = "checkWarning";
          row2.append(name, out);
          rows.append(row2);
        }
        let free = "";
        try {
          const { quota, usage } = await navigator.storage.estimate();
          if (Number.isFinite(quota - usage)) free = " \xB7 \u0421\u0432\u043E\u0431\u043E\u0434\u043D\u043E \u043F\u043E \u043E\u0446\u0435\u043D\u043A\u0435 \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0430 " + size(Math.max(0, quota - usage));
        } catch {
        }
        const unfinished = records.length - done.length;
        status.textContent = (done.length ? "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0443 \u043F\u0440\u043E\u0448\u043B\u0438 " + good + " \u0438\u0437 " + done.length : "\u041D\u0435\u0442 \u0437\u0430\u0432\u0435\u0440\u0448\u0451\u043D\u043D\u044B\u0445 \u0437\u0430\u0433\u0440\u0443\u0437\u043E\u043A") + (unfinished ? " \xB7 \u041D\u0435 \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043D\u043E " + unfinished : "") + free + (done.length ? ". \u041F\u0435\u0440\u0435\u0434 \u043F\u043E\u0435\u0437\u0434\u043A\u043E\u0439 \u043F\u0440\u043E\u0432\u0435\u0440\u044C \u0437\u0432\u0443\u043A, \u0441\u0443\u0431\u0442\u0438\u0442\u0440\u044B \u0438 \u043F\u0435\u0440\u0435\u043C\u043E\u0442\u043A\u0443 \u0432 \u0430\u0432\u0438\u0430\u0440\u0435\u0436\u0438\u043C\u0435." : "");
      } catch {
        status.textContent = "\u041D\u0435\u0442 \u0434\u043E\u0441\u0442\u0443\u043F\u0430 \u043A \u043F\u0430\u043C\u044F\u0442\u0438 \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0430.";
      } finally {
        button2.disabled = false;
      }
    };
  }

  // home-layout.js
  var defaults = { resume: "\u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440", series: "\u041D\u043E\u0432\u044B\u0435 \u0441\u0435\u0440\u0438\u0438", popular: "\u0421\u0435\u0439\u0447\u0430\u0441 \u0441\u043C\u043E\u0442\u0440\u044F\u0442", fresh: "\u041D\u043E\u0432\u0438\u043D\u043A\u0438", recommendations: "\u0414\u043B\u044F \u0432\u0430\u0441" };
  var key = "frame.home.rows";
  function layout() {
    let saved2 = [];
    try {
      saved2 = JSON.parse(localStorage.getItem(key)) || [];
    } catch {
    }
    const rows = /* @__PURE__ */ new Map();
    if (Array.isArray(saved2)) {
      for (const r of saved2) if (r && Object.hasOwn(defaults, r.id)) rows.set(r.id, r.visible !== false);
    }
    for (const id of Object.keys(defaults)) if (!rows.has(id)) rows.set(id, true);
    return [...rows].map(([id, visible2]) => ({ id, visible: visible2 }));
  }
  function editLayout(host) {
    let rows = layout();
    host.innerHTML = '<details class="homeEditor"><summary>\u041B\u0435\u043D\u0442\u044B \u043D\u0430 \u0433\u043B\u0430\u0432\u043D\u043E\u0439</summary><div></div><button>\u0412\u0435\u0440\u043D\u0443\u0442\u044C \u0438\u0441\u0445\u043E\u0434\u043D\u044B\u0439 \u043F\u043E\u0440\u044F\u0434\u043E\u043A</button></details>';
    const list3 = host.querySelector("div");
    function update() {
      try {
        localStorage.setItem(key, JSON.stringify(rows));
      } catch {
        host.querySelector("summary").textContent = "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u043B\u0435\u043D\u0442\u044B";
      }
    }
    function draw2() {
      list3.replaceChildren();
      rows.forEach((row2, i) => {
        const line = document.createElement("div"), label = document.createElement("label"), check2 = document.createElement("input");
        check2.type = "checkbox";
        check2.checked = row2.visible;
        check2.onchange = () => {
          row2.visible = check2.checked;
          update();
        };
        label.append(check2, defaults[row2.id]);
        line.append(label);
        for (const step of [-1, 1]) {
          const button2 = document.createElement("button"), target = i + step;
          button2.textContent = step < 0 ? "\u2191" : "\u2193";
          button2.setAttribute("aria-label", defaults[row2.id] + (step < 0 ? " \u0432\u044B\u0448\u0435" : " \u043D\u0438\u0436\u0435"));
          button2.disabled = !rows[target];
          button2.onclick = () => {
            rows.splice(i, 1);
            rows.splice(target, 0, row2);
            update();
            draw2();
            list3.children[target].querySelector("button:enabled").focus();
          };
          line.append(button2);
        }
        list3.append(line);
      });
    }
    host.querySelector("button").onclick = () => {
      rows = Object.keys(defaults).map((id) => ({ id, visible: true }));
      update();
      draw2();
    };
    draw2();
  }

  // source-settings.js
  var SESSION = "frame.getstv.session";
  var SERVER = "frame.getstv.server";
  var DEVICE = "frame.getstv.device";
  var PREFERRED = "frame.sources.preferred";
  var GETS_DEFAULT = "https://gets.tastysender.ru";
  var expired = "\u0421\u0435\u0430\u043D\u0441 GetsTV \u0438\u0441\u0442\u0451\u043A. \u0412\u043E\u0439\u0434\u0438 \u0441\u043D\u043E\u0432\u0430 \u0432 \xAB\u041C\u043E\u0451 \u2192 \u0418\u0441\u0442\u043E\u0447\u043D\u0438\u043A\u0438\xBB.";
  function server(value) {
    const invalid = Error("\u0423\u043A\u0430\u0436\u0438 \u0430\u0434\u0440\u0435\u0441 \u0441\u0435\u0440\u0432\u0435\u0440\u0430 \u0441 https:// \u0431\u0435\u0437 \u043F\u0443\u0442\u0438, \u043F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u043E\u0432 \u0438 \u043F\u0430\u0440\u043E\u043B\u044F.");
    let url;
    try {
      url = new URL(value);
    } catch {
      throw invalid;
    }
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.protocol !== "https:" && !(local && url.protocol === "http:") || url.username || url.password || url.pathname !== "/" || url.search || url.hash) throw invalid;
    return url.origin;
  }
  function current() {
    try {
      const record = JSON.parse(sessionStorage.getItem(SESSION));
      if ((record == null ? void 0 : record.session) && record.origin === server(record.origin)) return record;
    } catch {
    }
  }
  function forget(record) {
    const saved2 = current();
    if (saved2 && saved2.origin === record.origin && saved2.session === record.session) sessionStorage.removeItem(SESSION);
  }
  var getsOwner = () => {
    var _a;
    return (_a = current()) == null ? void 0 : _a.owner;
  };
  async function ownerId(email) {
    const input = new TextEncoder().encode(device() + "|" + email.trim().toLowerCase());
    const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", input));
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  var getConnected = () => !!current();
  var priority = () => localStorage.getItem(PREFERRED) === "gets" ? "gets" : "kp";
  async function request(path, record, signal, body2) {
    const ctrl = new AbortController();
    const cancel = () => ctrl.abort();
    if (signal == null ? void 0 : signal.aborted) cancel();
    signal == null ? void 0 : signal.addEventListener("abort", cancel, { once: true });
    const timer2 = setTimeout(cancel, 2e4);
    try {
      const headers = { Accept: "application/json" };
      if (body2) headers["Content-Type"] = "application/json";
      if (record.session) headers.Authorization = "Bearer " + record.session;
      const response = await fetch(record.origin + "/api/getstv/" + path, {
        method: body2 || path === "logout" ? "POST" : "GET",
        headers,
        body: body2 ? JSON.stringify(body2) : void 0,
        signal: ctrl.signal,
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        referrerPolicy: "no-referrer"
      });
      if (response.status === 401 && record.session) forget(record);
      if (!response.ok) {
        const code = response.status;
        const message = code === 401 && record.session ? expired : body2 && [400, 401, 403].includes(code) ? "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0432\u043E\u0439\u0442\u0438. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u043F\u043E\u0447\u0442\u0443 \u0438 \u043F\u0430\u0440\u043E\u043B\u044C." : code === 429 ? "\u0421\u043B\u0438\u0448\u043A\u043E\u043C \u043C\u043D\u043E\u0433\u043E \u0437\u0430\u043F\u0440\u043E\u0441\u043E\u0432. \u041F\u043E\u0432\u0442\u043E\u0440\u0438 \u043F\u043E\u043F\u044B\u0442\u043A\u0443 \u043F\u043E\u0437\u0436\u0435." : "\u041E\u0448\u0438\u0431\u043A\u0430 \u0441\u0435\u0440\u0432\u0435\u0440\u0430 GetsTV \xB7 HTTP " + code;
        throw Object.assign(Error(message), { status: code });
      }
      if (path === "logout") return;
      return await response.json();
    } catch (e) {
      if ((signal == null ? void 0 : signal.aborted) || e.status) throw e;
      if (ctrl.signal.aborted) throw Error("\u0421\u0435\u0440\u0432\u0435\u0440 GetsTV \u043D\u0435 \u043E\u0442\u0432\u0435\u0442\u0438\u043B \u0432\u043E\u0432\u0440\u0435\u043C\u044F.");
      throw Error("\u041D\u0435\u0442 \u043E\u0442\u0432\u0435\u0442\u0430 \u043E\u0442 \u0441\u0435\u0440\u0432\u0435\u0440\u0430 GetsTV. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u0430\u0434\u0440\u0435\u0441 \u0438 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435 \u043A \u0441\u0435\u0442\u0438.");
    } finally {
      clearTimeout(timer2);
      signal == null ? void 0 : signal.removeEventListener("abort", cancel);
    }
  }
  function gets(path, signal) {
    const record = current();
    if (!record) return Promise.reject(Object.assign(Error(expired), { status: 401 }));
    if (!/^(?:movies\?[^#]*|(?:movies|media)\/[\w-]+(?:\?[^#]*)?)$/.test(path)) return Promise.reject(Error("\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 \u0437\u0430\u043F\u0440\u043E\u0441 GetsTV."));
    return request(path, record, signal);
  }
  function device() {
    let id = localStorage.getItem(DEVICE);
    if (!id) {
      id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
      localStorage.setItem(DEVICE, id);
    }
    return id;
  }
  function mountSources(host, { kpConnected, account: account2, changed = () => {
  } }) {
    host.innerHTML = `<div class="sourcePanel">
 <div class="sourceLine"><div><strong>\u041A\u0438\u043D\u043E\u043F\u0430\u0431</strong><small>${kpConnected ? "\u041F\u043E\u0434\u043A\u043B\u044E\u0447\u0451\u043D" : "\u041D\u0435\u0442 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u044F"}</small></div>
 <button id="sourceAccount">${kpConnected ? "\u0410\u043A\u043A\u0430\u0443\u043D\u0442" : "\u041F\u043E\u0434\u043A\u043B\u044E\u0447\u0438\u0442\u044C"}</button></div>
 <details class="kpRelay"></details>
 <div class="sourceLine"><div><strong>GetsTV</strong><small id="sourceState"></small></div>
 <button id="sourceConnect" aria-expanded="false">\u041F\u043E\u0434\u043A\u043B\u044E\u0447\u0438\u0442\u044C</button>
 <button id="sourceLogout" hidden>\u041E\u0442\u043A\u043B\u044E\u0447\u0438\u0442\u044C</button></div>
 <form id="sourceSetup" hidden>
 <label>\u0421\u0435\u0440\u0432\u0435\u0440 Frame<input id="sourceOrigin" type="url" autocomplete="off" placeholder="https://frame.example.org" required></label>
 <small>\u041F\u0440\u043E\u0432\u0435\u0440\u044C \u0430\u0434\u0440\u0435\u0441 \u043F\u0435\u0440\u0435\u0434 \u0432\u0445\u043E\u0434\u043E\u043C. \u0423\u043A\u0430\u0437\u044B\u0432\u0430\u0439 \u0442\u043E\u043B\u044C\u043A\u043E \u0441\u0435\u0440\u0432\u0435\u0440, \u043A\u043E\u0442\u043E\u0440\u043E\u043C\u0443 \u0434\u043E\u0432\u0435\u0440\u044F\u0435\u0448\u044C.</small>
 <button type="submit">\u0414\u0430\u043B\u0435\u0435</button>
 </form>
 <form id="sourceLogin" method="post" hidden>
 <small>\u041F\u043E\u0447\u0442\u0443 \u0438 \u043F\u0430\u0440\u043E\u043B\u044C \u043F\u043E\u043B\u0443\u0447\u0438\u0442 \u0441\u0435\u0440\u0432\u0435\u0440 <b id="sourceDestination"></b> \u0438 \u043F\u0435\u0440\u0435\u0434\u0430\u0441\u0442 \u0432 GetsTV. Frame \u043D\u0435 \u0441\u043E\u0445\u0440\u0430\u043D\u044F\u0435\u0442 \u043F\u0430\u0440\u043E\u043B\u044C. \u0421\u0435\u0430\u043D\u0441 \u0434\u0435\u0439\u0441\u0442\u0432\u0443\u0435\u0442 \u0432 \u044D\u0442\u043E\u0439 \u0432\u043A\u043B\u0430\u0434\u043A\u0435.</small>
 <label>\u041F\u043E\u0447\u0442\u0430 GetsTV<input type="email" autocomplete="username" required></label>
 <label>\u041F\u0430\u0440\u043E\u043B\u044C<input type="password" autocomplete="current-password" required></label>
 <div><button type="submit" class="primary">\u0412\u043E\u0439\u0442\u0438</button> <button type="button" id="sourceBack">\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0430\u0434\u0440\u0435\u0441</button></div>
 </form>
 <small role="status" id="sourceNotice"></small>
 <label class="sourceLine" hidden><span>\u041E\u0442\u043A\u0440\u044B\u0432\u0430\u0442\u044C \u043F\u0435\u0440\u0432\u044B\u043C<small>\u0415\u0441\u043B\u0438 \u0444\u0438\u043B\u044C\u043C \u0438\u043B\u0438 \u0441\u0435\u0440\u0438\u0430\u043B \u0435\u0441\u0442\u044C \u0432 \u043E\u0431\u043E\u0438\u0445 \u043A\u0430\u0442\u0430\u043B\u043E\u0433\u0430\u0445</small></span>
 <select id="sourcePriority"><option value="kp">\u041A\u0438\u043D\u043E\u043F\u0430\u0431</option><option value="gets">GetsTV</option></select></label>
 </div>`;
    const find = (s) => host.querySelector(s);
    mountRoute(find(".kpRelay"));
    const setup = find("#sourceSetup"), login2 = find("#sourceLogin"), address = find("#sourceOrigin"), destination = find("#sourceDestination");
    const connect = find("#sourceConnect"), logout = find("#sourceLogout"), state = find("#sourceState"), preferred2 = find("#sourcePriority"), notice2 = find("#sourceNotice");
    const email = find("[type=email]"), password = find("[type=password]");
    let origin2 = "", busy = false;
    function draw2() {
      const record2 = current();
      state.textContent = record2 ? "\u041F\u043E\u0434\u043A\u043B\u044E\u0447\u0451\u043D \xB7 " + record2.origin : "\u041D\u0435\u0442 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u044F";
      logout.hidden = !record2;
      connect.hidden = !!record2;
      preferred2.parentElement.hidden = !(record2 && kpConnected);
      preferred2.value = priority();
      connect.setAttribute("aria-expanded", "false");
      connect.textContent = "\u041F\u043E\u0434\u043A\u043B\u044E\u0447\u0438\u0442\u044C";
      login2.hidden = setup.hidden = true;
      login2.reset();
    }
    function toggleBusy(value) {
      busy = value;
      for (const el of host.querySelectorAll("form button, form input, #sourceConnect, #sourceLogout")) el.disabled = value;
    }
    find("#sourceAccount").onclick = account2;
    preferred2.onchange = () => {
      localStorage.setItem(PREFERRED, preferred2.value);
      changed();
    };
    function chooseServer(edit = false) {
      login2.reset();
      login2.hidden = true;
      setup.hidden = false;
      connect.setAttribute("aria-expanded", "true");
      connect.textContent = "\u041E\u0442\u043C\u0435\u043D\u0430";
      notice2.textContent = "";
      const target = edit ? address : setup.querySelector("button");
      target.focus();
    }
    find("#sourceBack").onclick = () => chooseServer(true);
    connect.onclick = () => {
      notice2.textContent = "";
      if (!setup.hidden || !login2.hidden) return draw2();
      address.value = localStorage.getItem(SERVER) || GETS_DEFAULT;
      chooseServer();
    };
    setup.onsubmit = (e) => {
      e.preventDefault();
      try {
        origin2 = server(address.value);
      } catch (e2) {
        notice2.textContent = e2.message;
        return;
      }
      destination.textContent = origin2;
      notice2.textContent = "";
      setup.hidden = true;
      login2.hidden = false;
      email.focus();
    };
    login2.onsubmit = async (e) => {
      e.preventDefault();
      if (busy || login2.hidden || !origin2) return;
      toggleBusy(true);
      notice2.textContent = "\u0412\u0445\u043E\u0434\u0438\u043C \u0432 GetsTV\u2026";
      try {
        const client = document.documentElement.dataset.frameClient === "tv" ? "tv" : "web";
        const pending2 = request("login", { origin: origin2 }, null, { email: email.value.trim(), password: password.value, fingerprint: device(), client });
        password.value = "";
        const data = await pending2, owner2 = await ownerId(email.value);
        if (typeof (data == null ? void 0 : data.session) !== "string" || !data.session) throw Error("\u0421\u0435\u0440\u0432\u0435\u0440 \u043D\u0435 \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u043B \u0432\u0445\u043E\u0434.");
        if (!login2.isConnected) {
          await request("logout", { origin: origin2, session: data.session }).catch(() => {
          });
          return;
        }
        localStorage.setItem(SERVER, origin2);
        sessionStorage.setItem(SESSION, JSON.stringify({ origin: origin2, session: data.session, owner: owner2 }));
        notice2.textContent = "\u0418\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0435 \u0438 \u0438\u0441\u0442\u043E\u0440\u0438\u044F GetsTV \u0445\u0440\u0430\u043D\u044F\u0442\u0441\u044F \u0432 \u044D\u0442\u043E\u043C \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0435.";
        draw2();
        changed();
      } catch (e2) {
        notice2.textContent = e2.message;
      } finally {
        password.value = "";
        toggleBusy(false);
      }
    };
    logout.onclick = async () => {
      const record2 = current();
      if (!record2) return draw2();
      toggleBusy(true);
      notice2.textContent = "\u0417\u0430\u0432\u0435\u0440\u0448\u0430\u0435\u043C \u0441\u0435\u0430\u043D\u0441\u2026";
      forget(record2);
      try {
        await request("logout", record2);
        notice2.textContent = "";
      } catch (e) {
        notice2.textContent = e.status === 401 ? "" : "\u0421\u0435\u0430\u043D\u0441 \u0443\u0434\u0430\u043B\u0451\u043D \u0438\u0437 \u0432\u043A\u043B\u0430\u0434\u043A\u0438. \u0421\u0435\u0440\u0432\u0435\u0440 \u043D\u0435 \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u043B \u0432\u044B\u0445\u043E\u0434.";
      } finally {
        toggleBusy(false);
        draw2();
        changed();
      }
    };
    draw2();
    const record = current();
    if (record) {
      state.textContent = "\u041F\u0440\u043E\u0432\u0435\u0440\u044F\u0435\u043C \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435\u2026";
      request("status", record).then((data) => {
        var _a;
        if (((_a = current()) == null ? void 0 : _a.session) !== record.session) return;
        if ((data == null ? void 0 : data.connected) === true) state.textContent = "\u041F\u043E\u0434\u043A\u043B\u044E\u0447\u0451\u043D \xB7 " + record.origin;
        else {
          forget(record);
          draw2();
          notice2.textContent = expired;
          changed();
        }
      }).catch((e) => {
        var _a;
        if (!host.isConnected) return;
        if (e.status === 401 && !getConnected()) {
          draw2();
          notice2.textContent = expired;
          changed();
        } else if (((_a = current()) == null ? void 0 : _a.session) === record.session) state.textContent = "\u0421\u0442\u0430\u0442\u0443\u0441 \u043D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u0435\u043D \xB7 " + e.message;
      });
    }
  }
  var KP_DEFAULT = "https://kp.tastysender.ru";
  var KP_RELAY = "frame.kp.relay.v1";
  function kpRoute() {
    const value = localStorage.getItem(KP_RELAY);
    return value ? server(value) : "";
  }
  function mountRoute(host) {
    host.innerHTML = `<summary>\u041F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435 \u041A\u0438\u043D\u043E\u043F\u0430\u0431\u0430</summary>
 <small id="kpRouteState"></small>
 <form><label>\u0421\u0435\u0440\u0432\u0435\u0440 \u041A\u0438\u043D\u043E\u043F\u0430\u0431\u0430<input type="url" autocomplete="off" placeholder="https://api.example.org" required></label>
 <small>\u041F\u043E\u0441\u043B\u0435 \u0432\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u044F \u0441\u0435\u0440\u0432\u0435\u0440 \u043F\u043E\u043B\u0443\u0447\u0438\u0442 \u0442\u043E\u043A\u0435\u043D\u044B \u041A\u0438\u043D\u043E\u043F\u0430\u0431\u0430 \u0438 \u0437\u0430\u043F\u0440\u043E\u0441\u044B \u043A API. \u0412\u0438\u0434\u0435\u043E \u0438 \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0438 \u0438\u0434\u0443\u0442 \u043D\u0430\u043F\u0440\u044F\u043C\u0443\u044E.</small>
 <button type="submit">\u041F\u0440\u043E\u0432\u0435\u0440\u0438\u0442\u044C \u0441\u0435\u0440\u0432\u0435\u0440</button></form>
 <small role="status"></small>
 <div><button id="kpEnable" hidden>\u0412\u043A\u043B\u044E\u0447\u0438\u0442\u044C</button> <button id="kpDirect">\u0412\u0435\u0440\u043D\u0443\u0442\u044C \u043F\u0440\u044F\u043C\u043E\u0435 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435</button></div>`;
    const form = host.querySelector("form"), input = form.querySelector("input"), check2 = form.querySelector("button");
    const state = host.querySelector("#kpRouteState"), notice2 = host.querySelector("[role=status]");
    const enable = host.querySelector("#kpEnable"), direct = host.querySelector("#kpDirect");
    let verified = "", attempt = 0;
    function clear() {
      attempt++;
      verified = "";
      enable.hidden = true;
      check2.disabled = false;
      notice2.textContent = "";
    }
    function drawRoute() {
      clear();
      const active2 = kpRoute();
      state.textContent = active2 ? "API \u0447\u0435\u0440\u0435\u0437 " + active2 + " \xB7 \u0412\u0438\u0434\u0435\u043E \u043D\u0430\u043F\u0440\u044F\u043C\u0443\u044E" : "\u041F\u0440\u044F\u043C\u043E\u0435 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435";
      direct.hidden = !active2;
      input.value = active2 || KP_DEFAULT;
    }
    input.oninput = clear;
    form.onsubmit = async (e) => {
      e.preventDefault();
      clear();
      const n = attempt;
      let address;
      try {
        address = server(input.value);
      } catch (e2) {
        notice2.textContent = e2.message;
        return;
      }
      const fromCheck = document.activeElement === check2;
      check2.disabled = true;
      notice2.textContent = "\u041F\u0440\u043E\u0432\u0435\u0440\u044F\u0435\u043C \u0441\u0435\u0440\u0432\u0435\u0440 \u0431\u0435\u0437 \u043E\u0442\u043F\u0440\u0430\u0432\u043A\u0438 \u0434\u0430\u043D\u043D\u044B\u0445 \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430\u2026";
      const ctrl = new AbortController(), timer2 = setTimeout(() => ctrl.abort(), 8e3);
      try {
        const r = await fetch(address + "/api/kinopub/status", { signal: ctrl.signal, credentials: "omit", cache: "no-store", redirect: "error", referrerPolicy: "no-referrer" });
        if (!r.ok || (await r.json()).connected !== true) throw Error();
        if (n !== attempt) return;
        verified = address;
        notice2.textContent = "\u0421\u0435\u0440\u0432\u0435\u0440 Frame \u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D. \u0420\u0430\u0437\u0440\u0435\u0448\u0438\u0442\u044C \u043F\u0435\u0440\u0435\u0434\u0430\u0447\u0443 \u0442\u043E\u043A\u0435\u043D\u043E\u0432 \u041A\u0438\u043D\u043E\u043F\u0430\u0431\u0430 \u043D\u0430 " + address + "?";
        enable.hidden = false;
      } catch {
        if (n === attempt) notice2.textContent = "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u043D\u0435 \u043F\u0440\u043E\u0448\u043B\u0430. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u0430\u0434\u0440\u0435\u0441, HTTPS \u0438 \u043D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0443 \u041A\u0438\u043D\u043E\u043F\u0430\u0431\u0430 \u043D\u0430 \u0441\u0435\u0440\u0432\u0435\u0440\u0435.";
      } finally {
        clearTimeout(timer2);
        if (n === attempt) {
          check2.disabled = false;
          if (fromCheck && host.isConnected && host.open && (document.activeElement === document.body || document.activeElement === check2))
            (enable.hidden ? check2 : enable).focus();
        }
      }
    };
    enable.onclick = () => {
      if (!verified || verified !== server(input.value)) return;
      localStorage.setItem(KP_RELAY, verified);
      drawRoute();
      direct.focus();
      notice2.textContent = "\u041D\u043E\u0432\u044B\u0435 \u0437\u0430\u043F\u0440\u043E\u0441\u044B API \u043F\u043E\u0439\u0434\u0443\u0442 \u0447\u0435\u0440\u0435\u0437 \u0441\u0435\u0440\u0432\u0435\u0440. \u041E\u0442\u043A\u0440\u043E\u0439 \u043F\u043E\u0438\u0441\u043A \u0434\u043B\u044F \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0438.";
    };
    direct.onclick = () => {
      localStorage.removeItem(KP_RELAY);
      drawRoute();
      check2.focus();
    };
    drawRoute();
  }

  // gets-library.js
  function key2(section2) {
    const owner2 = getsOwner();
    return owner2 ? "frame.gets." + owner2 + "." + section2 : null;
  }
  function localGets(section2) {
    const k = key2(section2);
    if (!k) return [];
    try {
      const rows = JSON.parse(localStorage.getItem(k));
      return Array.isArray(rows) ? rows.filter((x) => x && typeof x.title === "string" && /^[\w-]+$/.test(x.id)) : [];
    } catch {
      return [];
    }
  }
  function write(section2, rows) {
    const k = key2(section2);
    if (!k) return false;
    try {
      localStorage.setItem(k, JSON.stringify(rows));
      return true;
    } catch {
      return false;
    }
  }
  function metadata(x) {
    const { id, title, year, type, genre, kpId, imdbId } = x;
    const image = (s) => /^https:\/\//i.test(s) ? s.split(/[?#]/)[0] : "";
    return { id, title, year, type, genre, kpId, imdbId, img: image(x.img), poster: image(x.poster), at: Date.now() };
  }
  function favorite(x) {
    const rows = localGets("favorites"), rest = rows.filter((r) => r.id !== x.id);
    if (rows.length === rest.length) rest.unshift(metadata(x));
    return write("favorites", rest);
  }
  function saveGets(x, item, time2, duration) {
    if (!(time2 > 0)) return false;
    const rows = localGets("recent").filter((r) => r.id !== x.id);
    const { season, episode, voice } = item;
    rows.unshift({
      ...metadata(x),
      season,
      episode,
      voice,
      resume: item.id,
      time: time2,
      finished: !!duration && time2 >= duration - 2,
      pct: duration ? Math.min(100, time2 / duration * 100) : 0,
      info: season ? "\u0421\u0435\u0437\u043E\u043D " + season + " \xB7 \u0421\u0435\u0440\u0438\u044F " + episode : ""
    });
    return write("recent", rows.slice(0, 50));
  }

  // episode-state.js
  var markKey = "frame.episodeMarks.v1";
  function owner() {
    return localStorage.getItem("frame.history.session");
  }
  function read() {
    try {
      const data = JSON.parse(localStorage.getItem(markKey));
      if ((data == null ? void 0 : data.owner) === owner() && data.marks) return data.marks;
    } catch {
    }
    return {};
  }
  var key3 = (id, ep) => [id, ep.season ?? ep.snumber, ep.number].join("/");
  function localMarks(id) {
    const marks = read();
    return (ep) => marks[key3(id, ep)];
  }
  function clearMarks() {
    try {
      localStorage.removeItem(markKey);
    } catch {
    }
  }
  function mark(id, ep, value) {
    const marks = read(), k = key3(id, ep);
    if (value === void 0) delete marks[k];
    else marks[k] = value;
    localStorage.setItem(markKey, JSON.stringify({ owner: owner(), marks }));
  }
  function preference(id) {
    try {
      return localStorage.getItem("frame.voice." + id);
    } catch {
      return null;
    }
  }
  function favoriteTrack(tracks, pref2) {
    if (!pref2) return;
    try {
      const [lang, author, type] = JSON.parse(pref2);
      if (!author && !type && !lang) return;
      return tracks.find((a) => a.lang === lang && (author ? (a.authorId || a.authorTitle) === author : type ? (a.typeId || a.typeTitle) === type : true));
    } catch {
    }
  }
  function trackName(a) {
    return (a == null ? void 0 : a.authorTitle) || (a == null ? void 0 : a.typeTitle) || (a == null ? void 0 : a.lang) || "\u0412\u044B\u0431\u0440\u0430\u043D\u043D\u0430\u044F \u043E\u0437\u0432\u0443\u0447\u043A\u0430";
  }
  function episodeControls(host, id, update) {
    const controls2 = document.createElement("div");
    controls2.className = "episodeState";
    const button2 = document.createElement("button");
    const info = document.createElement("small");
    info.setAttribute("role", "status");
    controls2.append(button2, info);
    host.after(controls2);
    return (u, pref2, marks) => {
      const checked = marks(u) ?? u.watching.status === 1;
      button2.textContent = checked ? "\u2713 \u041F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0435\u043D\u043E" : "\u041E\u0442\u043C\u0435\u0442\u0438\u0442\u044C \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0435\u043D\u043D\u043E\u0439";
      button2.setAttribute("aria-pressed", String(checked));
      button2.title = checked ? "\u041E\u0442\u043C\u0435\u0442\u0438\u0442\u044C \u043D\u0435\u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0435\u043D\u043D\u043E\u0439" : "\u041E\u0442\u043C\u0435\u0442\u0438\u0442\u044C \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0435\u043D\u043D\u043E\u0439";
      button2.onclick = () => {
        const desired = !checked;
        try {
          mark(id, u, desired === (u.watching.status === 1) ? void 0 : desired);
        } catch {
          info.textContent = "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u043E\u0442\u043C\u0435\u0442\u043A\u0443 \u0432 \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0435.";
          return;
        }
        update();
      };
      const voice = favoriteTrack(u.audios, pref2);
      const status = voice ? "\u0415\u0441\u0442\u044C \u043E\u0437\u0432\u0443\u0447\u043A\u0430 \xB7 " + trackName(voice) : u.audios.length ? "\u0412\u044B\u0431\u0440\u0430\u043D\u043D\u043E\u0439 \u043E\u0437\u0432\u0443\u0447\u043A\u0438 \u043F\u043E\u043A\u0430 \u043D\u0435\u0442" : "\u041E\u0437\u0432\u0443\u0447\u043A\u0438 \u043F\u043E\u043A\u0430 \u043D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u044B";
      info.textContent = (pref2 ? status + " \xB7 " : "") + "\u041E\u0442\u043C\u0435\u0442\u043A\u0438 \u0441\u043E\u0445\u0440\u0430\u043D\u044F\u044E\u0442\u0441\u044F \u043D\u0430 \u044D\u0442\u043E\u043C \u0443\u0441\u0442\u0440\u043E\u0439\u0441\u0442\u0432\u0435";
    };
  }

  // calendar.js
  var key4 = "frame.calendar.v1";
  var root = "https://api.tvmaze.com";
  var idPattern = /^tt\d{7,12}$/;
  var known = /* @__PURE__ */ new Map([["tt13918446", {
    maze: 68803,
    slug: "harry-potter",
    id: 81827,
    dates: ["2026-12-25", "2026-12-25", "2027-01-03", "2027-01-10", "2027-01-17", "2027-01-24", "2027-01-31", "2027-02-07"],
    checked: Date.parse("2026-12-26T00:00:00Z")
  }]]);
  function calendarId(x) {
    if (idPattern.test(x == null ? void 0 : x.imdbId)) return x.imdbId;
    if (Number.isSafeInteger(x == null ? void 0 : x.id) && x.id > 0) return "kp:" + x.id;
  }
  function matchName(name) {
    return String(name || "").normalize("NFKC").toLowerCase().replace(/ё/g, "\u0435").replace(/[^\p{L}\p{N}]+/gu, "");
  }
  var generation = 0;
  function entries() {
    try {
      return JSON.parse(localStorage.getItem(key4) || "[]").filter((x) => calendarId(x) && Array.isArray(x.episodes));
    } catch {
      return [];
    }
  }
  function save(rows) {
    localStorage.setItem(key4, JSON.stringify(rows));
  }
  function clearCalendar() {
    generation++;
    clearMarks();
    try {
      localStorage.removeItem("frame.newSeries.v1");
    } catch {
    }
    try {
      localStorage.removeItem(key4);
    } catch {
    }
  }
  function localDate(d) {
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
  }
  function upcoming(episodes, now = /* @__PURE__ */ new Date()) {
    return episodes.map((e) => (e == null ? void 0 : e.airtime) === "" && e.airdate ? { ...e, airstamp: null } : e).filter((e) => e && e.type === "regular" && Number.isInteger(e.season) && Number.isInteger(e.number) && (Number.isFinite(Date.parse(e.airstamp)) ? Date.parse(e.airstamp) > now.getTime() : /^\d{4}-\d{2}-\d{2}$/.test(e.airdate) && e.airdate >= localDate(now) && Number.isFinite(Date.parse(e.airdate)))).map(({ season, number, airstamp, airdate, name }) => ({ season, number, name: typeof name === "string" && name !== "TBA" ? name : "", stamp: Number.isFinite(Date.parse(airstamp)) ? airstamp : airdate })).sort((a, b) => Date.parse(a.stamp) - Date.parse(b.stamp));
  }
  function recordFor({ imdbId, title, id, year, originalTitle }, maze, ended, data, source = "TVmaze", checked = Date.now()) {
    if (!Array.isArray(data)) throw Error();
    return {
      imdbId,
      title,
      id,
      year,
      originalTitle,
      maze,
      ended,
      checked,
      source,
      episodes: upcoming(data).slice(0, 40),
      recent: upcoming(data, new Date(Date.now() - 14 * 864e5)).filter((e) => originalTime(e.stamp) <= Date.now()).slice(-24)
    };
  }
  function snapshot(item) {
    const k = known.get(item.imdbId);
    if (k) return recordFor(item, k.maze, false, k.dates.map((airdate, i) => ({ airdate, type: "regular", season: 1, number: i + 1 })), "TVmaze", k.checked);
  }
  async function schedule(item, signal, timeout = 5e3, selection) {
    const { imdbId } = item;
    const keyId = calendarId(item);
    if (!keyId || (signal == null ? void 0 : signal.aborted)) throw Error();
    const saved2 = entries().find((x) => calendarId(x) === keyId);
    let name = item.originalTitle || (saved2 == null ? void 0 : saved2.originalTitle) || item.title;
    let year = Number(item.year || (saved2 == null ? void 0 : saved2.year));
    let maze = saved2 == null ? void 0 : saved2.maze;
    const previous = saved2 == null ? void 0 : saved2.episo;
    const k = known.get(imdbId);
    const controller2 = new AbortController();
    const cancel = () => controller2.abort();
    signal == null ? void 0 : signal.addEventListener("abort", cancel, { once: true });
    async function get2(url) {
      const res = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", signal: controller2.signal });
      if (!res.ok) throw Error(String(res.status));
      return res.json();
    }
    async function primary() {
      var _a, _b;
      if (!idPattern.test(imdbId)) throw Error();
      const id = (k == null ? void 0 : k.maze) || maze;
      const cached = Number.isSafeInteger(id) && id > 0;
      const show2 = await get2(root + (cached ? "/shows/" + id + "?embed=episodes" : "/lookup/shows?imdb=" + imdbId));
      if (((_a = show2.externals) == null ? void 0 : _a.imdb) !== imdbId || !Number.isSafeInteger(show2.id) || cached && show2.id !== id) throw Error("404");
      maze = show2.id;
      if (show2.name) name = show2.name;
      if (show2.premiered) year = Number(show2.premiered.slice(0, 4));
      const data = ((_b = show2._embedded) == null ? void 0 : _b.episodes) || await get2(root + "/shows/" + show2.id + "/episodes");
      return { ...recordFor(item, show2.id, show2.status === "Ended", data), originalTitle: name, year, episo: previous };
    }
    async function backup() {
      var _a;
      const api2 = "https://www.episodate.com/api/";
      let target = selection || previous || k;
      const matches = (x) => {
        var _a2;
        return matchName(x.name) === matchName(name) && Number((_a2 = x.start_date) == null ? void 0 : _a2.slice(0, 4)) === year;
      };
      if (!target) {
        if (!matchName(name) || !Number.isInteger(year) || year < 1800) throw Error();
        const query2 = name.trim();
        const page2 = await get2(api2 + "search?q=" + encodeURIComponent(query2) + "&page=1");
        const hits = page2.tv_shows.filter(matches);
        if (hits.length !== 1 || Number(page2.pages) > 1) throw Error();
        target = { id: hits[0].id, slug: hits[0].permalink };
      }
      if (!Number.isSafeInteger(target.id) || target.id <= 0 || !target.slug) throw Error();
      const { tvShow: t } = await get2(api2 + "show-details?q=" + target.id);
      if ((t == null ? void 0 : t.id) !== target.id || t.permalink !== target.slug || !((_a = t.episodes) == null ? void 0 : _a.length) || !selection && !k && !previous && !matches(t)) throw Error();
      const data = t.episodes.map((e) => ({ type: "regular", season: e.season, number: e.episode, name: e.name, airdate: e.air_date.slice(0, 10) }));
      if (!data.every((e) => Number.isInteger(e.season) && Number.isInteger(e.number) && /^\d{4}-\d{2}-\d{2}$/.test(e.airdate) && Number.isFinite(Date.parse(e.airdate)))) throw Error();
      return {
        ...recordFor(item, (k == null ? void 0 : k.maze) || maze, t.status === "Ended", data, "EpisoDate"),
        originalTitle: name,
        year,
        episo: { id: t.id, slug: t.permalink }
      };
    }
    const timer2 = setTimeout(cancel, timeout);
    let delay3;
    try {
      const deadline = new Promise((_, reject) => controller2.signal.addEventListener("abort", () => reject(Error("timeout")), { once: true }));
      if (selection) return await Promise.race([backup(), deadline]);
      let undated;
      const first = primary().then((row2) => {
        if (row2.ended || row2.episodes.length) return row2;
        undated = row2;
        throw Error("No upcoming dates");
      });
      const result = Promise.any([first, new Promise((resolve) => {
        delay3 = setTimeout(resolve, 700);
        first.catch(() => resolve());
      }).then(backup)]);
      try {
        return await Promise.race([result, deadline]);
      } catch (error2) {
        if (undated && !(signal == null ? void 0 : signal.aborted) && !visible(saved2 || { episodes: [] }).length) return undated;
        throw error2;
      }
    } finally {
      clearTimeout(timer2);
      clearTimeout(delay3);
      cancel();
      signal == null ? void 0 : signal.removeEventListener("abort", cancel);
    }
  }
  function originalTime(stamp2) {
    return Date.parse(stamp2.length === 10 ? stamp2 + "T23:59:59" : stamp2);
  }
  function recentPremieres(imdbId, now = Date.now()) {
    if (!idPattern.test(imdbId)) return [];
    const row2 = entries().find((x) => x.imdbId === imdbId);
    if (!row2) return [];
    return [...row2.recent || [], ...row2.episodes].map((e) => ({ ...e, at: originalTime(e.stamp) })).filter((e) => e.at <= now && e.at > now - 14 * 864e5);
  }
  function available(item) {
    var _a;
    if (!item.seasons) return item.available;
    const latest = item.seasons.flatMap((s) => s.episodes.filter((e) => s.number > 0 && e.number > 0 && e.id > 0).map((e) => ({ season: s.number, number: e.number, audios: e.audios }))).sort((a, b) => b.season - a.season || b.number - a.number)[0];
    if (latest) {
      const pref2 = preference(item.id), track = favoriteTrack(latest.audios, pref2);
      const voice = !pref2 ? "" : track ? "\u0415\u0441\u0442\u044C \u043E\u0437\u0432\u0443\u0447\u043A\u0430 \xB7 " + trackName(track) : ((_a = latest.audios) == null ? void 0 : _a.length) ? "\u0412\u044B\u0431\u0440\u0430\u043D\u043D\u043E\u0439 \u043E\u0437\u0432\u0443\u0447\u043A\u0438 \u043F\u043E\u043A\u0430 \u043D\u0435\u0442" : "\u041E\u0437\u0432\u0443\u0447\u043A\u0438 \u043F\u043E\u043A\u0430 \u043D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u044B";
      return { season: latest.season, number: latest.number, checked: Date.now(), voice };
    }
  }
  function rememberAvailability(item) {
    if (!calendarId(item)) return;
    const all = entries(), row2 = all.find((x) => calendarId(x) === calendarId(item));
    if (!row2) return;
    row2.available = available(item);
    try {
      save(all);
    } catch {
    }
  }
  function visible(row2) {
    return row2.episodes.filter((e) => e.stamp.length === 10 ? e.stamp >= localDate(/* @__PURE__ */ new Date()) : Date.parse(e.stamp) > Date.now());
  }
  function displayDate(stamp2) {
    const timed = stamp2.length > 10;
    const date = new Date(timed ? stamp2 : stamp2 + "T12:00:00");
    const time2 = timed ? " \xB7 " + date.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }) : "";
    return { year: date.getFullYear(), label: date.toLocaleDateString("ru-RU", { day: "numeric", month: "long" }) + time2 };
  }
  function add2(parent, tag, text2) {
    const el = document.createElement(tag);
    el.textContent = text2;
    parent.append(el);
    return el;
  }
  function draw(host, item, record, card) {
    var _a, _b;
    host.replaceChildren();
    const preview = record || snapshot(item);
    const rows = preview ? visible(preview) : [];
    if (!card) add2(host, "strong", item.title);
    const details2 = document.createElement("details");
    details2.className = "datesInfo";
    add2(details2, "summary", "\u041F\u043E\u0434\u0440\u043E\u0431\u043D\u0435\u0435");
    add2(details2, "small", "\u0414\u0430\u0442\u044B \u043E\u0440\u0438\u0433\u0438\u043D\u0430\u043B\u044C\u043D\u044B\u0445 \u043F\u0440\u0435\u043C\u044C\u0435\u0440. \u0421\u0435\u0440\u0438\u044F \u0438 \u043E\u0437\u0432\u0443\u0447\u043A\u0430 \u0432 \u041A\u0438\u043D\u043E\u043F\u0430\u0431\u0435 \u043C\u043E\u0433\u0443\u0442 \u043F\u043E\u044F\u0432\u0438\u0442\u044C\u0441\u044F \u043F\u043E\u0437\u0436\u0435.");
    const last = available(item);
    if (last) {
      const checked = new Date(last.checked).toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
      add2(details2, "span", "\u0412 \u041A\u0438\u043D\u043E\u043F\u0430\u0431\u0435 \u043D\u0430 " + checked + " \xB7 \u0441\u0435\u0437\u043E\u043D " + last.season + " \xB7 \u0441\u0435\u0440\u0438\u044F " + last.number + (last.voice ? " \xB7 " + last.voice : "")).className = "availableEpisode";
    }
    if (preview) {
      let link = function(text2, url) {
        const el = add2(by, "a", text2);
        el.href = url;
        el.rel = "noopener noreferrer";
        el.target = "_blank";
      };
      if (!rows.length) add2(host, "span", preview.ended ? "\u0421\u0435\u0440\u0438\u0430\u043B \u0437\u0430\u0432\u0435\u0440\u0448\u0451\u043D" : "\u0414\u0430\u0442\u0430 \u043F\u043E\u043A\u0430 \u043D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u0430");
      let group, extra;
      for (const [i, ep] of rows.entries()) {
        if (i === 3) {
          extra = add2(host, "details", "");
          extra.className = "moreDates";
          add2(extra, "summary", "\u0415\u0449\u0451 " + (rows.length - i));
        }
        const parent = extra || host;
        const { year, label } = displayDate(ep.stamp);
        const heading = "\u0421\u0435\u0437\u043E\u043D " + ep.season + " \xB7 " + year;
        if (heading !== group) add2(parent, "small", heading).className = "datesGroup";
        group = heading;
        const line = add2(parent, "div", "");
        line.className = "dateRow";
        add2(line, "span", "\u0421\u0435\u0440\u0438\u044F " + ep.number);
        if (ep.name) add2(line, "span", ep.name).className = "premiereName";
        add2(line, "time", label).dateTime = ep.stamp;
      }
      const by = add2(details2, "small", "\u0414\u0430\u043D\u043D\u044B\u0435 \u043D\u0430 " + new Date(preview.checked).toLocaleDateString("ru-RU") + " \xB7 ");
      if (preview.source === "EpisoDate") link("EpisoDate", "https://www.episodate.com/tv-show/" + encodeURIComponent(((_a = preview.episo) == null ? void 0 : _a.slug) || ((_b = known.get(item.imdbId)) == null ? void 0 : _b.slug) || ""));
      else {
        link("TVmaze", "https://www.tvmaze.com/shows/" + Number(preview.maze));
        link("CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/");
      }
    }
    if (!calendarId(item)) {
      add2(host, "small", "\u0420\u0430\u0441\u043F\u0438\u0441\u0430\u043D\u0438\u0435 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E \xB7 \u043D\u0435\u0442 \u0438\u0434\u0435\u043D\u0442\u0438\u0444\u0438\u043A\u0430\u0442\u043E\u0440\u0430 \u0441\u0435\u0440\u0438\u0430\u043B\u0430");
      return;
    }
    add2(details2, "small", idPattern.test(item.imdbId) ? "\u041F\u043E \u0437\u0430\u043F\u0440\u043E\u0441\u0443 TVmaze \u043F\u043E\u043B\u0443\u0447\u0438\u0442 IMDb ID. \u0415\u0441\u043B\u0438 \u043E\u0442\u0432\u0435\u0442 \u0437\u0430\u0434\u0435\u0440\u0436\u0438\u0442\u0441\u044F, EpisoDate \u043F\u043E\u043B\u0443\u0447\u0438\u0442 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0438\u043B\u0438 ID \u0441\u0435\u0440\u0438\u0430\u043B\u0430." : "\u041F\u043E \u0437\u0430\u043F\u0440\u043E\u0441\u0443 EpisoDate \u043F\u043E\u043B\u0443\u0447\u0438\u0442 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0438\u043B\u0438 ID \u0441\u0435\u0440\u0438\u0430\u043B\u0430.");
    const actions = add2(host, "footer", "");
    const button2 = add2(actions, "button", record ? "\u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C" : preview ? "\u0412 \u043A\u0430\u043B\u0435\u043D\u0434\u0430\u0440\u044C" : "\u0423\u0437\u043D\u0430\u0442\u044C \u0434\u0430\u0442\u044B");
    const note = add2(host, "small", "");
    note.setAttribute("role", "status");
    if (record) {
      add2(details2, "button", "\u0423\u0431\u0440\u0430\u0442\u044C \u0438\u0437 \u043A\u0430\u043B\u0435\u043D\u0434\u0430\u0440\u044F").onclick = () => {
        try {
          save(entries().filter((x) => calendarId(x) !== calendarId(item)));
        } catch {
          note.textContent = "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0443\u0434\u0430\u043B\u0438\u0442\u044C \u0437\u0430\u043F\u0438\u0441\u044C";
          return;
        }
        if (card) draw(host, item, null, true);
        refreshShelf();
        const other = document.querySelector(".calendarCard article");
        if (!card && (other == null ? void 0 : other.dataset.imdb) === calendarId(item)) draw(other, item, null, true);
      };
    }
    const choose = add2(actions, "button", "\u041D\u0430\u0439\u0442\u0438 \u0432 EpisoDate");
    choose.hidden = !record || record.ended || visible(record).length > 0;
    host.append(details2);
    const form = add2(host, "form", "");
    form.hidden = true;
    choose.onclick = () => {
      form.hidden = false;
      form.replaceChildren();
      const input = add2(form, "input", "");
      input.setAttribute("aria-label", "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0441\u0435\u0440\u0438\u0430\u043B\u0430 \u0432 EpisoDate");
      input.value = item.originalTitle || item.title;
      input.maxLength = 120;
      const search2 = add2(form, "button", "\u041D\u0430\u0439\u0442\u0438");
      const results = add2(form, "footer", "");
      input.focus();
      form.onsubmit = async (event) => {
        var _a2;
        event.preventDefault();
        if (search2.disabled || !input.value.trim()) return;
        search2.disabled = true;
        results.textContent = "\u041F\u043E\u0438\u0441\u043A\u2026";
        const ctrl = new AbortController();
        const timer2 = setTimeout(() => ctrl.abort(), 5e3);
        try {
          const res = await fetch("https://www.episodate.com/api/search?q=" + encodeURIComponent(input.value.trim()) + "&page=1", { credentials: "omit", referrerPolicy: "no-referrer", signal: ctrl.signal });
          if (!res.ok) throw Error();
          const { tv_shows: shows } = await res.json();
          results.textContent = shows.length ? "\u0412\u044B\u0431\u0435\u0440\u0438 \u0441\u0435\u0440\u0438\u0430\u043B" : "\u041D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E. \u041F\u043E\u043F\u0440\u043E\u0431\u0443\u0439 \u043E\u0440\u0438\u0433\u0438\u043D\u0430\u043B\u044C\u043D\u043E\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435.";
          for (const show2 of shows.slice(0, 20)) {
            const pick = add2(results, "button", [show2.name, (_a2 = show2.start_date) == null ? void 0 : _a2.slice(0, 4), show2.network, show2.country].filter(Boolean).join(" \xB7 "));
            pick.type = "button";
            pick.onclick = () => load2({ id: show2.id, slug: show2.permalink });
          }
        } catch {
          results.textContent = "\u041F\u043E\u0438\u0441\u043A \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D. \u041F\u043E\u043F\u0440\u043E\u0431\u0443\u0439 \u0435\u0449\u0451 \u0440\u0430\u0437.";
        } finally {
          clearTimeout(timer2);
          search2.disabled = false;
        }
      };
    };
    button2.onclick = () => load2();
    async function load2(selection) {
      var _a2;
      if (button2.disabled) return;
      const epoch = generation;
      button2.disabled = true;
      note.textContent = "\u041F\u0440\u043E\u0432\u0435\u0440\u044F\u0435\u043C \u0440\u0430\u0441\u043F\u0438\u0441\u0430\u043D\u0438\u0435\u2026";
      try {
        const row2 = await schedule(item, void 0, 5e3, selection);
        if (!button2.isConnected || generation !== epoch) return;
        row2.available = card ? available(item) : (_a2 = entries().find((x) => calendarId(x) === calendarId(row2))) == null ? void 0 : _a2.available;
        try {
          save([row2, ...entries().filter((x) => calendarId(x) !== calendarId(row2))]);
        } catch {
          note.textContent = "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0440\u0430\u0441\u043F\u0438\u0441\u0430\u043D\u0438\u0435";
          return;
        }
        if (card) draw(host, item, row2, true);
        refreshShelf();
      } catch (e) {
        choose.hidden = false;
        note.textContent = preview ? "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043E\u0431\u043D\u043E\u0432\u0438\u0442\u044C. \u041F\u043E\u043A\u0430\u0437\u0430\u043D\u044B \u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D\u043D\u044B\u0435 \u0434\u0430\u0442\u044B." : e.message === "404" ? "\u0421\u0435\u0440\u0438\u0430\u043B \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D \u0432 TVmaze" : e.message === "429" ? "\u041F\u043E\u0432\u0442\u043E\u0440\u0438 \u0447\u0435\u0440\u0435\u0437 \u043C\u0438\u043D\u0443\u0442\u0443" : "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u0442\u044C \u0440\u0430\u0441\u043F\u0438\u0441\u0430\u043D\u0438\u0435. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0438 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435.";
      } finally {
        button2.disabled = false;
      }
    }
  }
  function section(host) {
    host.replaceChildren();
    add2(host, "h3", "\u041A\u0430\u043B\u0435\u043D\u0434\u0430\u0440\u044C \u0441\u0435\u0440\u0438\u0439");
  }
  function calendarCard(before, item) {
    rememberAvailability(item);
    const host = document.createElement("section");
    host.className = "frameCalendar calendarCard";
    before.before(host);
    section(host);
    const panel = add2(host, "article", "");
    panel.dataset.imdb = calendarId(item) || "";
    draw(panel, item, entries().find((x) => calendarId(x) === calendarId(item)), true);
  }
  function refreshShelf() {
    const host = document.getElementById("frameCalendar");
    if (!host) return;
    section(host);
    const rows = entries().sort((a, b) => {
      var _a, _b;
      return (Date.parse((_a = visible(a)[0]) == null ? void 0 : _a.stamp) || Infinity) - (Date.parse((_b = visible(b)[0]) == null ? void 0 : _b.stamp) || Infinity);
    });
    if (!rows.length) add2(host, "small", "\u0414\u043E\u0431\u0430\u0432\u044C \u0441\u0435\u0440\u0438\u0430\u043B \u0438\u0437 \u0435\u0433\u043E \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0438.");
    else for (const row2 of rows) draw(add2(host, "article", ""), row2, row2, false);
  }
  function calendarShelf(before) {
    const host = document.createElement("section");
    host.className = "frameCalendar";
    host.id = "frameCalendar";
    before.before(host);
    refreshShelf();
  }

  // newseries.js
  var key5 = "frame.newSeries.v1";
  var fortnight = 14 * 864e5;
  function read2(owner2) {
    try {
      const cache = JSON.parse(localStorage.getItem(key5));
      if ((cache == null ? void 0 : cache.owner) === owner2 && cache.series) return cache.series;
    } catch {
    }
    return {};
  }
  var compare = (a, b) => a.season - b.season || a.number - b.number;
  var same = (a, b) => a && b && compare(a, b) === 0;
  var position = (x) => ({ season: x.season, number: x.number });
  function observe(item, previous, recent2, premieres = [], now = Date.now()) {
    var _a, _b, _c, _d;
    const units = (item.seasons || []).flatMap((s) => s.episodes.filter((e) => s.number > 0 && e.number > 0 && e.id > 0).map((e) => ({ ...e, season: s.number }))).sort(compare);
    const latest = units[units.length - 1];
    const tail = latest && (!(previous == null ? void 0 : previous.tail) || compare(latest, previous.tail) > 0) ? position(latest) : previous == null ? void 0 : previous.tail;
    const news = [], pref2 = preference(item.id);
    const last = units.slice(-24);
    const missing = pref2 ? last.filter((e) => {
      var _a2;
      return ((_a2 = e.audios) == null ? void 0 : _a2.length) && !favoriteTrack(e.audios, pref2);
    }).map(position) : [];
    const sameVoice = pref2 && (previous == null ? void 0 : previous.pref) === pref2;
    for (const e of units) {
      if (((_a = e.watching) == null ? void 0 : _a.status) === 1 || ((_b = e.watching) == null ? void 0 : _b.time) > 0) continue;
      if (recent2 && (recent2.resume === e.id || recent2.season && recent2.number && compare(e, recent2) <= 0)) continue;
      const known2 = (_c = previous == null ? void 0 : previous.news) == null ? void 0 : _c.find((x) => same(x, e));
      const premiere = premieres.find((x) => same(x, e));
      const track = favoriteTrack(e.audios, pref2);
      const added = track && sameVoice && ((_d = previous.missing) == null ? void 0 : _d.some((m) => same(m, e)));
      const since = added ? now : (known2 == null ? void 0 : known2.since) ?? ((previous == null ? void 0 : previous.tail) && compare(e, previous.tail) > 0 ? now : premiere == null ? void 0 : premiere.at);
      if (since <= now && since > now - fortnight) {
        const row2 = { ...position(e), since };
        if (track) row2.voice = trackName(track);
        news.push(row2);
      }
    }
    return { checked: now, tail, pref: pref2, missing, news: news.slice(-24) };
  }
  function paint(host, items2, series, history2, open) {
    var _a;
    const rows = [];
    for (const item of items2) {
      const seen = history2.get(item.id), marks = localMarks(item.id);
      const episodes = (((_a = series[item.id]) == null ? void 0 : _a.news) || []).filter((ep) => !marks(ep) && ep.since > Date.now() - fortnight && !((seen == null ? void 0 : seen.season) && (seen == null ? void 0 : seen.number) && compare(ep, seen) <= 0));
      if (episodes.length) {
        const voiced = series[item.id].pref === preference(item.id) && episodes.find((e) => e.voice);
        rows.push({ item, episode: voiced || episodes[0], voice: voiced == null ? void 0 : voiced.voice, count: episodes.length, at: Math.max(...episodes.map((e) => e.since)) });
      }
    }
    host.hidden = !rows.length;
    host.replaceChildren();
    if (!rows.length) return;
    const title = document.createElement("h2");
    title.textContent = "\u041D\u043E\u0432\u044B\u0435 \u0441\u0435\u0440\u0438\u0438";
    const line = document.createElement("div");
    line.className = "line";
    host.append(title, line);
    for (const { item, episode, voice, count } of rows.sort((a, b) => b.at - a.at)) {
      const card = document.createElement("button");
      card.className = "card seriesUpdate";
      const art = document.createElement("div");
      if (item.img || item.poster) {
        const image = document.createElement("img");
        image.loading = "lazy";
        image.alt = "";
        image.src = item.img || item.poster;
        art.append(image);
      }
      const badge = document.createElement("em");
      badge.className = "score";
      badge.textContent = voice ? "\u0415\u0441\u0442\u044C \u043E\u0437\u0432\u0443\u0447\u043A\u0430" : count === 1 ? "\u041D\u043E\u0432\u0430\u044F" : "+" + count;
      art.append(badge);
      const name = document.createElement("span");
      name.textContent = item.title;
      const detail2 = document.createElement("small");
      detail2.textContent = "\u0421\u0435\u0437\u043E\u043D " + episode.season + " \xB7 \u0421\u0435\u0440\u0438\u044F " + episode.number;
      card.append(art, name, detail2);
      if (voice) {
        const label = document.createElement("small");
        label.className = "voiceAvailable";
        label.textContent = voice;
        card.append(label);
      }
      card.onclick = () => open(item.id, episode.season, episode.number);
      line.append(card);
    }
  }
  async function newSeries(host, { bookmarks: bookmarks2, details: details2, history: history2, open, signal }) {
    host.hidden = true;
    host.classList.add("newSeries");
    try {
      const owner2 = localStorage.getItem("frame.history.session");
      const stale = () => (signal == null ? void 0 : signal.aborted) || !host.isConnected || owner2 !== localStorage.getItem("frame.history.session");
      const [favorites, recent2] = await Promise.all([bookmarks2(), history2(true)]);
      if (stale()) return;
      const items2 = favorites.filter((x) => ["serial", "docuserial", "tvshow"].includes(x.type));
      const progress = new Map(recent2.map((x) => [x.id, x]));
      const cache = read2(owner2);
      const series = {};
      for (const item of items2) if (cache[item.id]) series[item.id] = cache[item.id];
      paint(host, items2, series, progress, open);
      const due = items2.filter((x) => !series[x.id] || Date.now() - series[x.id].checked > 5 * 6e4).sort((a, b) => {
        var _a, _b;
        return (((_a = series[a.id]) == null ? void 0 : _a.checked) || 0) - (((_b = series[b.id]) == null ? void 0 : _b.checked) || 0);
      }).slice(0, 6);
      async function check2() {
        while (due.length && !stale()) {
          const item = due.shift();
          try {
            const data = await details2(item.id, signal);
            if (stale() || data.id !== item.id) continue;
            const imdbId = data.imdbId || item.imdbId;
            const record = observe(data, series[item.id], progress.get(item.id), recentPremieres(imdbId));
            series[item.id] = record;
            rememberAvailability({ ...data, imdbId });
          } catch {
            if (!stale()) series[item.id] = { ...series[item.id], checked: Date.now() };
          }
        }
      }
      await Promise.all([check2(), check2()]);
      if (stale()) return;
      paint(host, items2, series, progress, open);
      localStorage.setItem(key5, JSON.stringify({ owner: owner2, series }));
    } catch {
    }
  }

  // search-tools.js
  var historyKey = "frame.search.recent.v1";
  var norm = (value) => value.trim().toLowerCase().replace(/ё/g, "\u0435").replace(/\s+/g, " ");
  var latin = "`qwertyuiop[]asdfghjkl;'zxcvbnm,.";
  var russian = "\u0451\u0439\u0446\u0443\u043A\u0435\u043D\u0433\u0448\u0449\u0437\u0445\u044A\u0444\u044B\u0432\u0430\u043F\u0440\u043E\u043B\u0434\u0436\u044D\u044F\u0447\u0441\u043C\u0438\u0442\u044C\u0431\u044E";
  function swapLayout(value) {
    const en = /[a-z]/i.test(value), ru2 = /[а-яё]/i.test(value);
    if (ru2 === en) return "";
    const from = en ? latin : russian, to = en ? russian : latin;
    return Array.from(value, (c) => {
      const i = from.indexOf(c.toLowerCase());
      return i === -1 ? c : c === c.toLowerCase() ? to[i] : to[i].toUpperCase();
    }).join("");
  }
  function distance(a, b, limit) {
    if (Math.abs(a.length - b.length) > limit) return Infinity;
    let older, prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const row2 = [i];
      for (let j = 1; j <= b.length; j++) {
        row2[j] = Math.min(row2[j - 1] + 1, prev[j] + 1, prev[j - 1] + Number(a[i - 1] !== b[j - 1]));
        if (i > 1 && j > 1 && a[i - 2] === b[j - 1] && a[i - 1] === b[j - 2]) row2[j] = Math.min(row2[j], older[j - 2] + 1);
      }
      older = prev;
      prev = row2;
    }
    return prev[b.length];
  }
  function suggestion(value, known2, empty) {
    const q = norm(value);
    if (q.length < 3 || q.length > 70) return "";
    const other = swapLayout(value);
    const choices2 = new Map(known2.map((t) => [norm(t), t]));
    if (choices2.has(q)) return "";
    if (other && choices2.has(norm(other))) return choices2.get(norm(other));
    let score2 = q.length < 8 ? 1 : 2, found = "";
    for (const [key8, title] of choices2) {
      const n = distance(q, key8, score2);
      if (n <= score2) {
        found = title;
        score2 = n - 1;
      }
    }
    if (found) return found;
    return empty && other && /[аеиоуыэюяёaeiouy]/i.test(other) ? other : "";
  }
  function recent() {
    try {
      return JSON.parse(localStorage.getItem(historyKey) || "[]").filter((v) => typeof v === "string" && v.length <= 120 && v.trim()).slice(0, 10);
    } catch {
      return [];
    }
  }
  function save2(rows) {
    try {
      if (rows.length) localStorage.setItem(historyKey, JSON.stringify(rows.slice(0, 10)));
      else localStorage.removeItem(historyKey);
    } catch {
    }
  }
  function remember(value) {
    const q = value.trim().replace(/\s+/g, " ");
    if (q && q.length <= 120) save2([q, ...recent().filter((t) => norm(t) !== norm(q))]);
  }
  function searchTools(input, results, { titles: titles2 = [] } = {}) {
    const area = document.createElement("div");
    area.className = "searchTools";
    results.before(area);
    const known2 = new Set(titles2);
    const pick = (value) => {
      input.value = value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.focus();
    };
    function button2(label, click, name) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      if (name) b.setAttribute("aria-label", name);
      b.onclick = click;
      return b;
    }
    function paint2() {
      area.replaceChildren();
      const rows = recent(), value = input.value.trim();
      if (!value) {
        if (!rows.length) return;
        const head = document.createElement("div");
        head.className = "searchHead";
        head.textContent = "\u041D\u0435\u0434\u0430\u0432\u043D\u0438\u0435 \u0437\u0430\u043F\u0440\u043E\u0441\u044B";
        head.append(button2("\u041E\u0447\u0438\u0441\u0442\u0438\u0442\u044C", () => {
          save2([]);
          paint2();
          input.focus();
        }, "\u041E\u0447\u0438\u0441\u0442\u0438\u0442\u044C \u0438\u0441\u0442\u043E\u0440\u0438\u044E \u043F\u043E\u0438\u0441\u043A\u0430"));
        area.append(head);
        rows.forEach((v, i) => {
          const chip = document.createElement("span");
          chip.append(button2(v, () => pick(v)), button2("\xD7", () => {
            save2(rows.filter((_, j) => i !== j));
            paint2();
            input.focus();
          }, "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \xAB" + v + "\xBB"));
          area.append(chip);
        });
        return;
      }
      const empty = !results.querySelector(".card") && /ничего не найдено|Для поиска в Кинопабе/i.test(results.textContent);
      const hint = suggestion(value, [...known2, ...rows], empty);
      if (hint) area.append(button2("\u0412\u043E\u0437\u043C\u043E\u0436\u043D\u043E, \xAB" + hint + "\xBB?", () => pick(hint)));
    }
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing) {
        remember(input.value);
        input.blur();
      }
    });
    input.addEventListener("input", paint2);
    results.addEventListener("click", (e) => {
      if (e.target.closest(".card")) remember(input.value);
    }, true);
    new MutationObserver(() => {
      if (!input.isConnected) return;
      for (const name of results.querySelectorAll(".card>span")) {
        if (known2.size >= 300) break;
        known2.add(name.textContent);
      }
      paint2();
    }).observe(results, { childList: true, subtree: true });
    paint2();
  }

  // resume.js
  var storageKey = "frame.hiddenResume.v1";
  function read3() {
    try {
      return new Map(JSON.parse(localStorage.getItem(storageKey) || "[]"));
    } catch {
      return /* @__PURE__ */ new Map();
    }
  }
  function resumeList(kpOwner, getsOwner2) {
    const key8 = (source, x) => JSON.stringify([source, source === "kp" ? kpOwner : getsOwner2, x.id]);
    let hidden = read3();
    function visible2(source, x) {
      const at = hidden.get(key8(source, x));
      return at === void 0 || x.at > at;
    }
    function change(entries2, remove2) {
      const next = read3();
      for (const [source, x] of entries2) {
        const id = key8(source, x);
        next.delete(id);
        if (remove2) next.set(id, Math.max(Date.now(), x.at || 0));
      }
      localStorage.setItem(storageKey, JSON.stringify([...next].slice(-500)));
      hidden = next;
    }
    function mount(host, resolve, refresh) {
      if (!host) return;
      const line = host.querySelector(".line");
      if (!line) return;
      const notice2 = document.createElement("div");
      notice2.className = "resumeNotice";
      notice2.setAttribute("role", "status");
      notice2.hidden = true;
      host.append(notice2);
      let timer2;
      function notify(text2, undo) {
        clearTimeout(timer2);
        notice2.textContent = text2;
        notice2.hidden = false;
        if (undo) {
          const button2 = document.createElement("button");
          button2.textContent = "\u041E\u0442\u043C\u0435\u043D\u0438\u0442\u044C";
          button2.onclick = undo;
          notice2.append(button2);
        }
        timer2 = setTimeout(() => {
          notice2.hidden = true;
        }, 7e3);
      }
      for (const card of line.querySelectorAll(".card")) {
        const pair = resolve(card.dataset);
        const entries2 = Object.entries(pair).filter(([source, x]) => x && (source === "kp" || source === "gets"));
        const wrap = document.createElement("div");
        wrap.className = "resumeTile";
        const remove2 = document.createElement("button");
        remove2.className = "resumeRemove";
        remove2.title = "\u0423\u0431\u0440\u0430\u0442\u044C \u0438\u0437 \xAB\u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\xBB";
        remove2.setAttribute("aria-label", remove2.title + " \u2014 " + card.querySelector("span").textContent);
        card.replaceWith(wrap);
        wrap.append(card, remove2);
        remove2.onclick = () => {
          try {
            change(entries2, true);
          } catch {
            return notify("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043A\u0440\u044B\u0442\u044C");
          }
          wrap.hidden = true;
          const next = line.querySelector(".resumeTile:not([hidden])");
          line.parentElement.hidden = !next;
          refresh();
          notify("\u0423\u0431\u0440\u0430\u043D\u043E \u0438\u0437 \u043B\u0435\u043D\u0442\u044B", () => {
            try {
              change(entries2, false);
            } catch {
              return notify("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0432\u0435\u0440\u043D\u0443\u0442\u044C");
            }
            notice2.hidden = true;
            line.parentElement.hidden = wrap.hidden = false;
            refresh();
            card.focus({ preventScroll: true });
          });
          const neighbor = wrap.nextElementSibling && !wrap.nextElementSibling.hidden ? wrap.nextElementSibling : next;
          ((neighbor == null ? void 0 : neighbor.querySelector(".card")) || notice2.querySelector("button")).focus({ preventScroll: true });
        };
      }
    }
    return { visible: visible2, mount };
  }

  // providers.js
  function terms(q) {
    const plain = q.replace(/ё/g, "\u0435").replace(/Ё/g, "\u0415");
    const variants = /* @__PURE__ */ new Set([q, plain]);
    if (q === plain && q.length >= 4) for (const m of plain.matchAll(/[еЕ](?=[бвгджзйклмнпрстфхцчшщ])/gi)) {
      variants.add(plain.slice(0, m.index) + (m[0] === "\u0415" ? "\u0401" : "\u0451") + plain.slice(m.index + 1));
      if (variants.size === 3) break;
    }
    return [...variants];
  }
  function button(host, label, click) {
    const b = document.createElement("button");
    b.textContent = label;
    b.onclick = click;
    host.append(b);
    return b;
  }
  function lookup(host, q) {
    if (!q) return;
    const b = button(host, "\u0423\u0442\u043E\u0447\u043D\u0438\u0442\u044C \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0441\u0435\u0440\u0438\u0430\u043B\u0430 \u0432 TVmaze", async () => {
      var _a, _b, _c;
      b.disabled = true;
      const ac = new AbortController(), timer2 = setTimeout(() => ac.abort(), 1e4);
      try {
        const res = await fetch("https://api.tvmaze.com/search/shows?q=" + encodeURIComponent(q), { credentials: "omit", referrerPolicy: "no-referrer", signal: ac.signal });
        if (!res.ok) throw Error();
        const rows = (await res.json()).filter(({ show: s }) => (s == null ? void 0 : s.name) && Number.isSafeInteger(s.id)).slice(0, 5);
        host.replaceChildren();
        const h = document.createElement("h2");
        h.textContent = rows.length ? "TVmaze \xB7 \u0441\u043F\u0440\u0430\u0432\u043A\u0430 \u0431\u0435\u0437 \u0432\u0438\u0434\u0435\u043E" : "TVmaze \xB7 \u0441\u043E\u0432\u043F\u0430\u0434\u0435\u043D\u0438\u0439 \u043D\u0435\u0442";
        host.append(h);
        for (const { show: s } of rows) {
          const line = document.createElement("p");
          line.textContent = [s.name, (_a = s.premiered) == null ? void 0 : _a.slice(0, 4), ((_b = s.network) == null ? void 0 : _b.name) || ((_c = s.webChannel) == null ? void 0 : _c.name)].filter(Boolean).join(" \xB7 ");
          host.append(line);
          if (s.name !== q) button(line, "\u0418\u0441\u043A\u0430\u0442\u044C \u0432 Frame", () => {
            const input = document.querySelector("main input[type=search]");
            input.value = s.name;
            input.dispatchEvent(new Event("input"));
          });
        }
      } catch {
        b.disabled = false;
        b.textContent = "TVmaze \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D \xB7 \u043F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u044C";
      } finally {
        clearTimeout(timer2);
      }
    });
  }

  // gets-catalog.js
  var array = (x) => Array.isArray(x) ? x.filter(Boolean) : [];
  var text = (x) => typeof x === "string" ? x.trim() : "";
  var localized = (x) => text(x) || text(x == null ? void 0 : x.ru) || text(x == null ? void 0 : x.en) || text(x == null ? void 0 : x.original) || text(x == null ? void 0 : x.name) || text(x == null ? void 0 : x.title);
  var normalized = (s) => text(s).normalize("NFC").toLowerCase().replace(/ё/g, "\u0435").replace(/\s+/g, " ");
  function yearOf(value) {
    if (typeof value !== "string" && typeof value !== "number") return;
    const m = String(value).trim().match(/^(\d{4})(?:\s*[-–—]\s*(?:\d{4})?|-\d\d-\d\d(?:T\S+)?)?$/);
    if (m && +m[1] >= 1800 && +m[1] <= (/* @__PURE__ */ new Date()).getFullYear() + 10) return +m[1];
  }
  function releaseYear(x) {
    for (const field of [x.year, x.releaseYear, x.release_year, x.startYear, x.yearStart, x.releaseDate, x.release_date]) {
      const y = yearOf(field);
      if (y) return y;
    }
  }
  var years = /* @__PURE__ */ new Map();
  function rememberYear(id, year) {
    if (years.size >= 300 && !years.has(id)) years.delete(years.keys().next().value);
    years.set(id, year);
  }
  var validId = (x) => /^[\w-]{1,128}$/.test(String(x ?? "")) ? String(x) : "";
  var itemId = (x) => validId(x._id || x.id || x.movieId || x.gtv_id);
  var unwrap = (x) => (x == null ? void 0 : x.data) ?? x;
  function https(s) {
    if (!/^https:\/\//i.test(text(s))) return "";
    try {
      const url = new URL(s);
      if (!url.username && !url.password) return url.href;
    } catch {
    }
    return "";
  }
  function kind(x) {
    const key8 = normalized(x.type || x.contentType || x.content_type);
    if (["serial", "series", "tvseries", "tvshow", "show", "docuserial", "\u0441\u0435\u0440\u0438\u0430\u043B"].includes(key8) || array(x.seasons).length || x.isSerial === true) return "serial";
    if (["movie", "film", "documovie", "\u0444\u0438\u043B\u044C\u043C"].includes(key8)) return "movie";
    return "";
  }
  function external(x) {
    const imdb = String(x.imdbId || x.imdb_id || x.imdb || "").replace(/^tt/i, "");
    const kp = String(x.kpId || x.kinopoiskId || x.kinopoisk_id || x.kinopoisk || "");
    return {
      imdbId: /^\d{1,12}$/.test(imdb) && +imdb ? "tt" + imdb.padStart(7, "0") : "",
      kpId: /^\d{1,12}$/.test(kp) && +kp ? String(+kp) : ""
    };
  }
  function summary(x) {
    var _a, _b, _c;
    const poster = x.poster || x.posterId;
    const cover = https(poster) || https(poster == null ? void 0 : poster.url) || (validId(poster) ? "https://img.getstv.com/poster/cover/345x518/" + poster + ".jpg" : "");
    return {
      id: itemId(x),
      title: localized(x.title) || localized(x.titleRu || x.title_ru || x.name || x.originalTitle),
      originalTitle: localized(x.originalTitle || ((_a = x.title) == null ? void 0 : _a.original) || ((_b = x.title) == null ? void 0 : _b.en)),
      type: kind(x),
      year: releaseYear(x),
      ...external(x),
      img: https(x.bgPoster) || https((_c = x.bgPoster) == null ? void 0 : _c.url) || cover,
      poster: cover,
      genre: array(x.genres).map(localized).filter(Boolean).join(", ") || localized(x.genre || x.genres),
      plot: localized(x.plot || x.description || x.overview)
    };
  }
  async function searchGets(query2, signal) {
    const q = text(query2);
    if (!q) return [];
    for (const title of terms(q)) {
      const data = unwrap(await gets("movies?searchText=" + encodeURIComponent(title), signal));
      const list3 = (data == null ? void 0 : data.movies) || (data == null ? void 0 : data.items) || (data == null ? void 0 : data.results) || (data == null ? void 0 : data.rows) || (data == null ? void 0 : data.list) || data;
      if (!Array.isArray(list3)) throw Error("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0447\u0438\u0442\u0430\u0442\u044C \u0440\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442\u044B \u043F\u043E\u0438\u0441\u043A\u0430 GetsTV.");
      const items2 = array(list3).map(summary).filter((x) => x.id && x.title);
      if (items2.length) {
        for (const x of [...localGets("favorites"), ...localGets("recent")]) {
          const year = yearOf(x.year);
          if (year && !years.get(String(x.id))) rememberYear(String(x.id), year);
        }
        for (const x of items2) {
          if (x.year) rememberYear(x.id, x.year);
          else x.year = years.get(x.id);
        }
        return unique(items2);
      }
    }
    return [];
  }
  function route(key8, id) {
    if (!validId(id)) throw Error("\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 \u0438\u0434\u0435\u043D\u0442\u0438\u0444\u0438\u043A\u0430\u0442\u043E\u0440 GetsTV.");
    return key8 + "/" + id;
  }
  async function movieGets(id, signal) {
    const data = unwrap(await gets(route("movies", id), signal)) || {};
    if (!itemId(data) || itemId(data) === String(id)) {
      const year = releaseYear(data);
      if (year || !years.has(String(id))) rememberYear(String(id), year);
    }
    return data;
  }
  var nextYearBatch = 0;
  async function fillGetsYears(items2, signal, update) {
    const queue = items2.filter((x) => !x.year);
    let failed = false, dirty = false;
    for (let i = 0; i < queue.length && !signal.aborted && !failed; i += 2) {
      const batch = queue.slice(i, i + 2);
      if (batch.some((x) => !years.has(x.id))) {
        const delay3 = nextYearBatch - Date.now();
        if (delay3 > 0) await new Promise((resolve) => setTimeout(resolve, delay3));
        if (signal.aborted) return;
        nextYearBatch = Date.now() + 900;
      }
      await Promise.all(batch.map(async (x) => {
        try {
          if (!years.has(x.id)) await movieGets(x.id, signal);
          if (signal.aborted || !years.get(x.id)) return;
          x.year = years.get(x.id);
          dirty = true;
        } catch (e) {
          if (e.status !== 404) failed = true;
        }
      }));
      if (dirty && (i % 6 === 0 || i + 2 >= queue.length || failed) && !signal.aborted) {
        dirty = false;
        update();
      }
    }
  }
  async function detailGets(id, signal) {
    var _a, _b;
    const data = await movieGets(id, signal);
    const item = summary(data), episodes = [];
    function track(t, season, episode, title, thumbnail) {
      const key8 = validId(t._id || t.id || t.mediaId || t.media_id);
      if (!key8) return;
      const voice = localized(t.trName || t.tr_name || t.translation || t.translator);
      episodes.push({ id: key8, season, episode, title, voice, thumbnail });
    }
    for (const [si, s] of array(data.seasons).entries()) {
      for (const [ei, e] of array(s.episodes).entries()) {
        const season = Number(s.seasonNum ?? s.season) || si + 1;
        const episode = Number(e.episodeNum ?? e.episode) || ei + 1;
        for (const t of array(e.trs)) track(t, season, episode, localized(e.title || e.name), https(((_a = e.thumbnail) == null ? void 0 : _a.url) || e.thumbnail || ((_b = e.still) == null ? void 0 : _b.url) || e.still));
      }
    }
    if (!episodes.length) for (const m of array(data.media)) {
      track(m, Number(m.season || m.s) || 0, Number(m.episode || m.e) || 0, localized(m.title) || item.title);
    }
    if (!episodes.length) throw Error("\u0412 GetsTV \u0434\u043B\u044F \u044D\u0442\u043E\u0433\u043E \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u044F \u043D\u0435\u0442 \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u044B\u0445 \u0432\u0438\u0434\u0435\u043E.");
    return { ...item, id: String(id), type: item.type || (episodes[0].season ? "serial" : "movie"), episodes: unique(episodes) };
  }
  function streamHeight(label) {
    const size3 = label.match(/^\d+\s*[xх×]\s*(\d+)/i);
    if (size3) return Number(size3[1]);
    if (/^(?:4[kк]|uhd)\b/i.test(label)) return 2160;
    return parseInt(label, 10) || 0;
  }
  async function streamsGets(id, signal) {
    const data = unwrap(await gets(route("media", id), signal)) || {};
    const raw = data.resolutions || data.streams || data.urls || data.video || [];
    const list3 = Array.isArray(raw) ? raw : Object.entries(raw).map(([type, url]) => ({ type, url }));
    const options = [];
    for (const r of array(list3)) {
      const hls = https(r.url || r.src || r.href || r);
      if (!hls) continue;
      const label = String(r.type || r.quality || r.resolution || "HLS").trim().replace(/^(\d+)$/, "$1p");
      options.push({ label, hls });
    }
    if (!options.length) throw Error("\u0412 GetsTV \u043D\u0435\u0442 \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u044B\u0445 HTTPS-\u043F\u043E\u0442\u043E\u043A\u043E\u0432.");
    return options.sort((a, b) => streamHeight(b.label) - streamHeight(a.label));
  }
  function unique(items2) {
    const seen = /* @__PURE__ */ new Set();
    return items2.filter((x) => {
      const id = String(x.id);
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  }
  function metadata2(x) {
    return { ...external(x), title: normalized(x.title).split(" / ")[0], year: yearOf(x.year), kind: kind(x) };
  }
  function score(a, b) {
    let linked = false;
    for (const key8 of ["imdbId", "kpId"]) {
      if (!a[key8] || !b[key8]) continue;
      if (a[key8] !== b[key8]) return 0;
      linked = true;
    }
    if (linked) return 2;
    return a.kind && a.kind === b.kind && a.year && a.year === b.year && a.title && a.title === b.title ? 1 : 0;
  }
  function mergeResults(kpItems, getsItems) {
    const rows = unique(kpItems).map((kp) => ({ kp }));
    const others = unique(getsItems);
    const keys = rows.map(({ kp }) => metadata2(kp)), right = others.map(metadata2);
    const matched = /* @__PURE__ */ new Set();
    for (const strength of [2, 1]) {
      const choices2 = /* @__PURE__ */ new Map(), count = /* @__PURE__ */ new Map();
      right.forEach((g, j) => {
        if (matched.has(j)) return;
        const candidates = [];
        keys.forEach((k, i) => {
          if (!rows[i].gets && score(k, g) === strength) {
            candidates.push(i);
            count.set(i, (count.get(i) || 0) + 1);
          }
        });
        if (candidates.length === 1) choices2.set(j, candidates[0]);
      });
      for (const [j, i] of choices2) if (count.get(i) === 1) {
        rows[i].gets = others[j];
        matched.add(j);
      }
    }
    others.forEach((gets2, j) => {
      if (!matched.has(j)) rows.push({ gets: gets2 });
    });
    return rows;
  }

  // chapters.js
  function chapters(seasonChoices, serial = true) {
    return `<section class="chapters"><div class="seasonBar"><strong>${seasonChoices.length ? "\u0421\u0435\u0437\u043E\u043D" : serial ? "\u0421\u0435\u0440\u0438\u0438" : "\u0427\u0430\u0441\u0442\u0438"}</strong><div class="seasons">${seasonChoices.map((s) => `<button data-season="${s}" aria-label="\u0421\u0435\u0437\u043E\u043D ${s}">${s}</button>`).join("")}</div><button data-step="-1" aria-label="\u041F\u0440\u0435\u0434\u044B\u0434\u0443\u0449\u0438\u0435 \u0441\u0435\u0440\u0438\u0438">\u2039</button><button data-step="1" aria-label="\u0421\u043B\u0435\u0434\u0443\u044E\u0449\u0438\u0435 \u0441\u0435\u0440\u0438\u0438">\u203A</button></div><div class="episodes"></div></section>`;
  }
  function episodeTile({ i, number, pic, duration, done, pct, name, title }, esc2) {
    return `<button class="episode" data-unit="${i}"><span class="still"><em>${String(number).padStart(2, "0")}</em>${pic ? '<img loading="lazy" alt="" src="' + esc2(pic) + '">' : ""}<i><span class="playMark"></span></i>${duration ? "<small>" + Math.ceil(duration / 60) + " \u043C\u0438\u043D</small>" : ""}${pct ? '<b style="width:' + pct + '%"></b>' : ""}</span><strong>${done ? "\u2713 " : ""}${name}</strong>${title ? "<span>" + esc2(title) + "</span>" : ""}</button>`;
  }
  function bindRail(rail) {
    function syncArrows() {
      const limit = rail.scrollWidth - rail.clientWidth;
      for (const arrow of rail.parentElement.querySelectorAll("[data-step]")) {
        arrow.hidden = limit <= 1;
        arrow.disabled = +arrow.dataset.step < 0 ? rail.scrollLeft <= 1 : rail.scrollLeft >= limit - 1;
      }
    }
    const observer = new ResizeObserver(syncArrows);
    observer.observe(rail);
    rail.onscroll = syncArrows;
    for (const arrow of rail.parentElement.querySelectorAll("[data-step]")) arrow.onclick = () => rail.scrollBy({ left: +arrow.dataset.step * (rail.firstElementChild.offsetWidth + 14), behavior: "smooth" });
    rail.onkeydown = (e) => {
      if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
      e.preventDefault();
      const card = e.key === "ArrowRight" ? e.target.nextElementSibling : e.target.previousElementSibling;
      card == null ? void 0 : card.focus();
    };
    return { syncArrows, dispose: () => observer.disconnect() };
  }

  // source-picker.js
  function preferred(pair) {
    return pair.gets && (!pair.kp || priority() === "gets") ? "gets" : "kp";
  }
  function attachPicker(host, pair, active2, open) {
    if (!(pair == null ? void 0 : pair.gets) || !pair.kp) return;
    const group = document.createElement("div");
    group.className = "providerPicker";
    group.role = "group";
    group.setAttribute("aria-label", "\u0418\u0441\u0442\u043E\u0447\u043D\u0438\u043A \u0432\u0438\u0434\u0435\u043E");
    for (const [key8, name] of [["kp", "\u041A\u0438\u043D\u043E\u043F\u0430\u0431"], ["gets", "GetsTV"]]) {
      const button2 = document.createElement("button");
      button2.textContent = name;
      button2.setAttribute("aria-pressed", String(key8 === active2));
      button2.onclick = () => {
        if (key8 !== active2) open(pair, key8);
      };
      group.append(button2);
    }
    host.prepend(group);
  }
  async function getsCard(pair, { body: body2, trackId, signal, esc: esc2, open, play, changed, transition }) {
    var _a, _b, _c, _d, _e;
    const x = await detailGets(pair.gets.id, signal);
    if (signal.aborted) return;
    const img = ((_a = [x, pair.gets].find((r) => r.img && r.img !== r.poster)) == null ? void 0 : _a.img) || ((_b = pair.kp) == null ? void 0 : _b.img) || x.img || pair.gets.img;
    const title = x.title || pair.gets.title;
    const rows = x.episodes;
    const positionKey = (t) => t.season + "-" + t.episode;
    const byEpisode = /* @__PURE__ */ new Map();
    for (const row2 of rows) if ((row2.season || row2.episode) && !byEpisode.has(positionKey(row2))) byEpisode.set(positionKey(row2), row2);
    const episodes = [...byEpisode.values()].sort((a, b) => a.season - b.season || a.episode - b.episode);
    const seasons = [...new Set(episodes.map((t) => t.season))];
    const picker = episodes.length ? chapters(seasons.length > 1 ? seasons : []) : "";
    const year = x.year || pair.gets.year || ((_c = pair.kp) == null ? void 0 : _c.year);
    const info = ["GetsTV", year, x.genre || pair.gets.genre || ((_d = pair.kp) == null ? void 0 : _d.genre)].filter(Boolean).join(" \xB7 ");
    const plot = x.plot || pair.gets.plot || ((_e = pair.kp) == null ? void 0 : _e.plot);
    body2.innerHTML = (img ? '<img class="cover" alt="" src="' + esc2(img) + '">' : "") + '<div class="box description"><h2>' + esc2(title) + "</h2><small>" + esc2(info) + '</small><div class="actions"><button class="primary" data-act="go"></button><button id="voices" hidden aria-controls="voiceList" aria-expanded="false"></button></div><div id="voiceList" hidden></div><p role="status"></p>' + picker + (plot ? "<h3>\u0421\u044E\u0436\u0435\u0442</h3><p>" + esc2(plot) + "</p>" : "") + "</div>";
    const host = body2.querySelector(".description");
    attachPicker(host, pair, "gets", open);
    const watch = host.querySelector(".primary"), status = host.querySelector("[role=status]");
    const entry = { ...pair.gets, ...x, id: pair.gets.id, title, year, img, poster: x.poster || pair.gets.poster };
    const save3 = document.createElement("button");
    save3.className = "round";
    const reflect = () => {
      const marked = localGets("favorites").some((r) => r.id === entry.id);
      save3.textContent = marked ? "\u2713" : "+";
      save3.setAttribute("aria-label", marked ? "\u0423\u0431\u0440\u0430\u0442\u044C \u0438\u0437 \u041C\u043E\u0435\u0433\u043E" : "\u0412 \u041C\u043E\u0451");
    };
    reflect();
    save3.onclick = () => {
      if (favorite(entry)) {
        reflect();
        changed();
      } else status.textContent = "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C. \u0412\u043E\u0439\u0434\u0438 \u0432 GetsTV \u0437\u0430\u043D\u043E\u0432\u043E \u0438\u043B\u0438 \u043F\u0440\u043E\u0432\u0435\u0440\u044C \u043F\u0430\u043C\u044F\u0442\u044C \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0430.";
    };
    host.querySelector(".actions").append(save3);
    const recent2 = () => localGets("recent").find((r) => r.id === entry.id);
    const previous = recent2();
    let selected = rows.find((t) => t.id === trackId) || rows.find((t) => t.id === (previous == null ? void 0 : previous.resume)) || episodes[0] || rows[0];
    const positions = /* @__PURE__ */ new Map();
    if (previous && !previous.finished) positions.set(positionKey(previous), previous.time);
    const resume = (item) => {
      if (positions.has(positionKey(item))) return positions.get(positionKey(item));
      const last = recent2();
      return last && !last.finished && item.season === last.season && item.episode === last.episode ? last.time : 0;
    };
    let preferredVoice = selected.voice;
    const voices = host.querySelector("#voices"), list3 = host.querySelector("#voiceList");
    const rail = host.querySelector(".episodes");
    const indexOf = (t) => episodes.findIndex((e) => positionKey(e) === positionKey(t));
    function toggleVoices(on) {
      var _a2;
      list3.hidden = !on;
      voices.setAttribute("aria-expanded", String(on));
      if (on) (_a2 = list3.querySelector("[aria-pressed=true]")) == null ? void 0 : _a2.focus();
    }
    voices.onclick = () => toggleVoices(list3.hidden);
    list3.onkeydown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        toggleVoices(false);
        voices.focus();
      }
    };
    function update() {
      status.textContent = "";
      toggleVoices(false);
      const part2 = (selected.season ? "\u0421\u0435\u0437\u043E\u043D " + selected.season + " \xB7 " : "") + "\u0421\u0435\u0440\u0438\u044F " + selected.episode;
      watch.innerHTML = '<span><i class="playMark"></i> ' + (resume(selected) ? "\u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C" : "\u0421\u043C\u043E\u0442\u0440\u0435\u0442\u044C") + "</span>" + (rail ? "<small>" + esc2(part2) + "</small>" : "");
      const tracks = rows.filter((t) => positionKey(t) === positionKey(selected));
      voices.hidden = tracks.length < 2;
      if (!voices.hidden) {
        const label = (track, i) => track.voice || "\u0414\u043E\u0440\u043E\u0436\u043A\u0430 " + (i + 1);
        voices.innerHTML = "<span>\u041E\u0437\u0432\u0443\u0447\u043A\u0438 \xB7 " + tracks.length + "</span><small>" + esc2(label(selected, tracks.indexOf(selected))) + "</small>";
        list3.replaceChildren(...tracks.map((t, i) => {
          const button2 = document.createElement("button");
          button2.textContent = label(t, i);
          button2.setAttribute("aria-pressed", String(t === selected));
          button2.onclick = () => {
            selected = t;
            preferredVoice = t.voice;
            update();
            voices.focus({ preventScroll: true });
          };
          return button2;
        }));
      }
      if (rail) {
        const active2 = indexOf(selected);
        for (const card of rail.children) card.setAttribute("aria-pressed", String(+card.dataset.unit === active2));
      }
    }
    function choose(t) {
      selected = rows.find((r) => positionKey(r) === positionKey(t) && r.voice === preferredVoice) || t;
    }
    if (rail) {
      let fill = function() {
        for (const b of buttons) b.setAttribute("aria-pressed", String(+b.dataset.season === selected.season));
        rail.innerHTML = episodes.map((e, i) => {
          if (e.season !== selected.season) return "";
          const last = previous && positionKey(e) === positionKey(previous) ? previous : null;
          const name = "\u0421\u0435\u0440\u0438\u044F " + e.episode;
          return episodeTile({
            i,
            number: e.episode,
            name,
            title: e.title === name || e.title === title ? "" : e.title,
            pic: e.thumbnail,
            done: last == null ? void 0 : last.finished,
            pct: Math.min(100, Number(last == null ? void 0 : last.pct) || 0)
          }, esc2);
        }).join("");
        for (const pic of rail.querySelectorAll("img")) {
          pic.onerror = () => pic.remove();
          if (pic.complete && !pic.naturalWidth) pic.remove();
        }
        update();
        rail.scrollLeft = rail.querySelector("[aria-pressed=true]").offsetLeft - 8;
        binding.syncArrows();
      };
      const binding = bindRail(rail);
      signal.addEventListener("abort", binding.dispose, { once: true });
      const buttons = host.querySelectorAll("[data-season]");
      for (const button2 of buttons) button2.onclick = () => {
        if (selected.season === +button2.dataset.season) return;
        choose(episodes.find((e) => e.season === +button2.dataset.season));
        fill();
      };
      rail.onclick = (e) => {
        const card = e.target.closest("[data-unit]");
        if (!card) return;
        if (+card.dataset.unit === indexOf(selected)) return watch.click();
        choose(episodes[+card.dataset.unit]);
        update();
        card.scrollIntoView({ block: "nearest", inline: "nearest" });
      };
      fill();
    } else update();
    function launch(item, options) {
      const sub = [item.season ? "\u0421\u0435\u0437\u043E\u043D " + item.season + " \xB7 \u0421\u0435\u0440\u0438\u044F " + item.episode : "", item.voice].filter(Boolean).join(" \xB7 ");
      const episodeIndex = indexOf(item);
      const selectEpisode = (i) => {
        const e = episodes[i];
        if (!e) return;
        const target = rows.find((t) => t.season === e.season && t.episode === e.episode && t.voice === item.voice) || e;
        transition(async (signal2) => {
          const options2 = await streamsGets(target.id, signal2);
          if (!signal2.aborted) launch(target, options2);
        });
      };
      play(options, resume(item), (time2, duration) => {
        positions.set(positionKey(item), duration && time2 >= duration - 2 ? 0 : time2);
        if (saveGets(entry, item, time2, duration)) changed();
      }, null, {
        title,
        sub,
        episodes,
        episodeIndex,
        selectEpisode,
        returnToCard: () => open(pair, "gets", false, item.id),
        refreshStreams: () => streamsGets(item.id),
        next: episodes[episodeIndex + 1] ? () => selectEpisode(episodeIndex + 1) : null
      });
    }
    watch.onclick = async () => {
      const item = selected;
      toggleVoices(false);
      for (const el of host.querySelectorAll(".episode,[data-season],.primary,#voices,#voiceList button")) el.disabled = true;
      status.textContent = "\u041F\u043E\u043B\u0443\u0447\u0430\u0435\u043C \u0432\u0438\u0434\u0435\u043E\u2026";
      try {
        const options = await streamsGets(item.id, signal);
        if (signal.aborted) return;
        launch(item, options);
      } catch {
        status.textContent = "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u043E\u043B\u0443\u0447\u0438\u0442\u044C \u0432\u0438\u0434\u0435\u043E GetsTV. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435 \u0432 \xAB\u041C\u043E\u0451 \u2192 \u0418\u0441\u0442\u043E\u0447\u043D\u0438\u043A\u0438\xBB \u0438\u043B\u0438 \u043F\u043E\u0432\u0442\u043E\u0440\u0438 \u043F\u043E\u043F\u044B\u0442\u043A\u0443.";
        for (const el of host.querySelectorAll(".episode,[data-season],.primary,#voices,#voiceList button")) el.disabled = false;
      }
    };
    watch.focus({ preventScroll: true });
  }

  // search-rank.js
  var clean = (s) => String(s || "").normalize("NFC").toLowerCase().replace(/ё/g, "\u0435").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  function match(value, q) {
    const title = clean(value);
    if (!q || !title) return 0;
    if (title === q) return 5;
    if (title.startsWith(q + " ")) return 4;
    if ((" " + title + " ").includes(" " + q + " ")) return 3;
    if (title.startsWith(q)) return 2;
    return title.includes(q) ? 1 : 0;
  }
  function rankSearch(pairs, query2, newest2 = false) {
    const q = clean(query2);
    const ranked = pairs.map((pair) => {
      const { kp, gets: gets2 } = pair;
      const relevance = Math.max(match(kp == null ? void 0 : kp.title, q), match(kp == null ? void 0 : kp.originalTitle, q), match(gets2 == null ? void 0 : gets2.title, q), match(gets2 == null ? void 0 : gets2.originalTitle, q));
      const year = (kp == null ? void 0 : kp.year) || (gets2 == null ? void 0 : gets2.year) || 0;
      const rating2 = (kp == null ? void 0 : kp.kpRating) || (kp == null ? void 0 : kp.imdbRating) || 0;
      return { pair, relevance, year, rating: rating2 };
    });
    ranked.sort((a, b) => {
      const byYear = b.year - a.year, byTitle = b.relevance - a.relevance;
      return (newest2 ? byYear || byTitle : byTitle || byYear) || b.rating - a.rating;
    });
    return ranked.map((r) => r.pair);
  }

  // player-tools.js
  function recovery(stage, v, info) {
    const notice2 = document.createElement("div");
    notice2.className = "recoverVideo";
    notice2.hidden = true;
    notice2.innerHTML = '<span role="status"></span><button>\u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u044C</button>';
    stage.append(notice2);
    const message = notice2.querySelector("span"), retry = notice2.querySelector("button");
    let generation2 = 0, attempt = 0, timer2, watchdog, refreshing = false, blocked = false, offline = false;
    let position2 = 0, initial = true, restartedAt, stopped = false, decodeFailure = false;
    const delays = [2e3, 4e3, 9e3];
    function hide() {
      clearTimeout(timer2);
      clearTimeout(watchdog);
      watchdog = null;
      notice2.hidden = true;
      blocked = false;
    }
    function show2(text2) {
      stage.classList.remove("loading");
      notice2.hidden = false;
      retry.disabled = refreshing || offline;
      message.textContent = text2;
    }
    function begin(pos, reconnect) {
      generation2++;
      position2 = pos;
      initial = true;
      restartedAt = null;
      refreshing = false;
      if (!reconnect) {
        attempt = 0;
        decodeFailure = false;
      }
      hide();
      arm();
    }
    function remember2() {
      if (!initial && v.currentTime > 0) position2 = v.currentTime;
    }
    function arm() {
      clearTimeout(watchdog);
      watchdog = null;
      if (stopped || blocked || refreshing || !info.onlineVideo) return;
      const sample = v.currentTime;
      watchdog = setTimeout(() => {
        watchdog = null;
        if (initial) return fail3();
        if (v.paused || v.ended) return;
        if (v.currentTime === sample) return fail3();
        remember2();
        arm();
      }, initial ? 15e3 : 12e3);
    }
    function fail3(network = true) {
      if (stopped || blocked || refreshing) return;
      clearTimeout(watchdog);
      watchdog = null;
      remember2();
      blocked = true;
      offline = !navigator.onLine;
      if (offline) return show2("\u041D\u0435\u0442 \u0441\u0435\u0442\u0438. \u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u043C \u043F\u043E\u0441\u043B\u0435 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u044F.");
      if (!network) {
        if (!info.links) return show2("\u0412\u0438\u0434\u0435\u043E \u043D\u0435 \u0432\u043E\u0441\u043F\u0440\u043E\u0438\u0437\u0432\u043E\u0434\u0438\u0442\u0441\u044F. \u041F\u043E\u043F\u0440\u043E\u0431\u0443\u0439 \u0434\u0440\u0443\u0433\u043E\u0435 \u043A\u0430\u0447\u0435\u0441\u0442\u0432\u043E.");
        decodeFailure = true;
      }
      if (attempt >= delays.length) return show2("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0432\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C \u0432\u043E\u0441\u043F\u0440\u043E\u0438\u0437\u0432\u0435\u0434\u0435\u043D\u0438\u0435.");
      show2("\u0421\u0432\u044F\u0437\u044C \u043F\u0440\u0435\u0440\u0432\u0430\u043B\u0430\u0441\u044C. \u041F\u043E\u0432\u0442\u043E\u0440 " + (attempt + 1) + " \u0438\u0437 " + delays.length + " \u0447\u0435\u0440\u0435\u0437 " + delays[attempt] / 1e3 + " \u0441.");
      timer2 = setTimeout(restart, delays[attempt]);
    }
    async function restart() {
      var _a;
      if (stopped || refreshing || !blocked) return;
      clearTimeout(timer2);
      if (!navigator.onLine) return disconnected();
      const n = ++generation2;
      refreshing = true;
      attempt++;
      show2("\u0412\u043E\u0441\u0441\u0442\u0430\u043D\u0430\u0432\u043B\u0438\u0432\u0430\u0435\u043C \u0432\u043E\u0441\u043F\u0440\u043E\u0438\u0437\u0432\u0435\u0434\u0435\u043D\u0438\u0435\u2026");
      try {
        const fresh = await ((_a = info.refreshStreams) == null ? void 0 : _a.call(info));
        if (n === generation2 && !stopped) info.reload(position2, fresh, decodeFailure || attempt >= 2);
      } catch {
        if (n !== generation2 || stopped) return;
        refreshing = false;
        blocked = false;
        fail3();
      }
    }
    function resume() {
      if (stopped || v.error || initial || v.paused || v.readyState < 3) return;
      if (refreshing) {
        generation2++;
        refreshing = false;
      }
      hide();
      remember2();
      arm();
      if (restartedAt == null) restartedAt = v.currentTime;
      if (v.currentTime - restartedAt >= 8) {
        attempt = 0;
        decodeFailure = false;
      }
    }
    function progress() {
      if (!v.seeking && v.readyState >= 3 && !v.paused && v.currentTime !== position2) resume();
    }
    function disconnected() {
      offline = true;
      if (blocked) {
        clearTimeout(timer2);
        if (refreshing) {
          generation2++;
          refreshing = false;
        }
        show2("\u041D\u0435\u0442 \u0441\u0435\u0442\u0438. \u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u043C \u043F\u043E\u0441\u043B\u0435 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u044F.");
      } else if (initial || !v.paused && v.readyState < 3) fail3();
    }
    function connected() {
      offline = false;
      if (blocked) restart();
    }
    function waiting() {
      if (!navigator.onLine && (!v.paused || initial)) fail3();
      else if (!initial && !watchdog) arm();
    }
    function paused() {
      if (!v.error && !initial && !v.ended) {
        generation2++;
        refreshing = false;
        hide();
      }
    }
    retry.onclick = () => {
      attempt = 0;
      restart();
    };
    const events = { playing: resume, play: arm, waiting, seeking: waiting, timeupdate: progress, pause: paused, ended: hide };
    if (info.onlineVideo) {
      window.addEventListener("offline", disconnected);
      window.addEventListener("online", connected);
      for (const [name, fn] of Object.entries(events)) v.addEventListener(name, fn);
    }
    return {
      begin,
      fail: fail3,
      ready() {
        initial = false;
        if (v.readyState >= 3) resume();
        else arm();
      },
      dispose() {
        generation2++;
        stopped = true;
        hide();
        window.removeEventListener("offline", disconnected);
        window.removeEventListener("online", connected);
        for (const [name, fn] of Object.entries(events)) v.removeEventListener(name, fn);
      }
    };
  }
  function seekPreview(stage, v, seek, info) {
    const box2 = document.createElement("div");
    box2.className = "seekPreview";
    box2.hidden = true;
    box2.setAttribute("aria-hidden", "true");
    box2.innerHTML = '<canvas width="192" height="108" hidden></canvas><span></span>';
    stage.append(box2);
    const canvas = box2.querySelector("canvas"), text2 = box2.querySelector("span");
    let timer2, expire, decoder, hls, drag = false, requested = -1;
    function release() {
      clearTimeout(timer2);
      clearTimeout(expire);
      if (decoder) decoder.onseeked = decoder.onloadedmetadata = decoder.onerror = null;
      const active2 = hls;
      hls = null;
      active2 == null ? void 0 : active2.destroy();
      if (decoder) {
        decoder.removeAttribute("src");
        decoder.load();
        decoder = null;
      }
    }
    function hide() {
      release();
      box2.hidden = true;
      canvas.hidden = true;
      requested = -1;
    }
    function frame(video2, pos) {
      if (video2.readyState < 2 || Math.abs(video2.currentTime - pos) > 1.5 || box2.hidden || !video2.videoWidth) return false;
      try {
        const ctx = canvas.getContext("2d");
        const scale = Math.min(canvas.width / video2.videoWidth, canvas.height / video2.videoHeight);
        const w = video2.videoWidth * scale, h = video2.videoHeight * scale;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(video2, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
        canvas.hidden = false;
        return true;
      } catch {
        return false;
      }
    }
    function decode(pos) {
      var _a;
      if (box2.hidden || requested !== pos) return;
      if (!drag && stage.classList.contains("idle")) return;
      const { url, hls: playlist } = info.previewSource();
      if (!url) return;
      expire = setTimeout(release, 7e3);
      const d = decoder = document.createElement("video");
      d.playsInline = true;
      d.muted = true;
      d.preload = "metadata";
      d.onerror = release;
      d.onloadedmetadata = () => {
        if (d === decoder) d.currentTime = pos;
      };
      d.onseeked = () => {
        if (d === decoder && frame(d, pos)) release();
      };
      if (playlist && ((_a = window.Hls) == null ? void 0 : _a.isSupported())) {
        hls = new Hls({ maxBufferLength: 1, maxMaxBufferLength: 2, backBufferLength: 0, startLevel: 0, startPosition: pos, enableWorker: false });
        hls.on(Hls.Events.ERROR, (_, data) => {
          if (data.fatal && d === decoder) release();
        });
        hls.loadSource(url);
        hls.attachMedia(d);
      } else d.src = url;
    }
    function show2(fraction) {
      var _a;
      if (!Number.isFinite(v.duration) || v.duration <= 0) return;
      fraction = Math.max(0, Math.min(1, fraction));
      const track = seek.getBoundingClientRect(), bounds = stage.getBoundingClientRect();
      const pos = Math.floor(v.duration * fraction);
      box2.hidden = false;
      box2.style.setProperty("--pointer", track.left - bounds.left + fraction * track.width + "px");
      box2.style.bottom = bounds.bottom - track.top + 5 + "px";
      text2.textContent = info.stamp(pos);
      if (requested === pos) return;
      release();
      requested = pos;
      canvas.hidden = true;
      if (frame(v, pos) || info.onlineVideo && (!navigator.onLine || ((_a = navigator.connection) == null ? void 0 : _a.saveData))) return;
      timer2 = setTimeout(() => decode(pos), info.onlineVideo ? 420 : 140);
    }
    function move(e) {
      const r = seek.getBoundingClientRect();
      show2((e.clientX - r.left) / r.width);
    }
    seek.onpointerdown = (e) => {
      drag = true;
      move(e);
    };
    seek.onpointermove = move;
    seek.onpointerleave = () => {
      if (!drag) hide();
    };
    seek.onpointercancel = () => {
      drag = false;
      hide();
    };
    seek.oninput = () => {
      if (!Number.isFinite(v.duration)) return;
      const pos = +seek.value;
      seek.style.setProperty("--pos", 100 * pos / v.duration + "%");
      if (drag) show2(pos / v.duration);
      else v.currentTime = pos;
    };
    function up() {
      if (!drag) return;
      drag = false;
      if (Number.isFinite(v.duration)) v.currentTime = +seek.value;
      hide();
    }
    window.addEventListener("pointerup", up);
    return {
      get dragging() {
        return drag;
      },
      reset() {
        drag = false;
        hide();
      },
      dispose() {
        hide();
        window.removeEventListener("pointerup", up);
      }
    };
  }

  // playback.js
  var pref = (key8, initial) => localStorage.getItem("frame.player." + key8) ?? initial;
  var set = (key8, value) => localStorage.setItem("frame.player." + key8, value);
  function markers(o) {
    var _a, _b;
    const out = [];
    for (const key8 of ["intro", "credits"]) {
      const start2 = ((_a = o[key8]) == null ? void 0 : _a.start) ?? o[key8 + "_start"], end = ((_b = o[key8]) == null ? void 0 : _b.end) ?? o[key8 + "_end"];
      if (Number.isFinite(start2) && start2 >= 0 && Number.isFinite(end) && end > start2) out.push({ key: key8, start: start2, end });
    }
    return out;
  }
  function nextEpisode(list3, u) {
    if (!(u == null ? void 0 : u.snumber)) return;
    return list3.find((x) => x.snumber === u.snumber && x.number === u.number + 1) || !list3.some((x) => x.snumber === u.snumber && x.number > u.number) && list3.find((x) => x.snumber === u.snumber + 1 && x.number === 1);
  }
  function playback(stage, v, gear, info, loadSubtitle) {
    const panel = document.createElement("div");
    panel.className = "viewerSettings";
    panel.innerHTML = '<strong>\u0421\u0443\u0431\u0442\u0438\u0442\u0440\u044B</strong><div class="fontSizes"></div><button class="shade">\u0422\u0451\u043C\u043D\u044B\u0439 \u0444\u043E\u043D</button><button class="attach">\u041E\u0442\u043A\u0440\u044B\u0442\u044C SRT / VTT</button><input type="file" accept=".srt,.vtt" hidden><div class="extras"></div>';
    gear.prepend(panel);
    const picker = episodePicker(stage, gear, info);
    if (info.reload) {
      info.recovery = recovery(stage, v, info);
      info.preview = seekPreview(stage, v, stage.querySelector(".timeline input"), info);
    }
    const disposeStats = diagnostics(panel, v, info);
    const action = (parent, text2, fn) => {
      const b = document.createElement("button");
      b.textContent = text2;
      b.onclick = fn;
      parent.append(b);
      return b;
    };
    function paint2() {
      const size3 = pref("size", "100"), dark = pref("shade", "1") === "1";
      stage.style.setProperty("--caption-scale", Number(size3) / 100);
      stage.style.setProperty("--caption-bg", dark ? "#000b" : "transparent");
      panel.querySelector(".shade").setAttribute("aria-pressed", String(dark));
      for (const b of panel.querySelectorAll(".fontSizes button")) b.setAttribute("aria-pressed", String(b.value === size3));
    }
    for (const n of [80, 100, 125, 150]) {
      const b = action(panel.querySelector(".fontSizes"), n + "%", () => {
        set("size", n);
        paint2();
      });
      b.value = n;
    }
    panel.querySelector(".shade").onclick = () => {
      set("shade", pref("shade", "1") === "1" ? "0" : "1");
      paint2();
    };
    const input = panel.querySelector("input");
    panel.querySelector(".attach").onclick = () => input.click();
    input.onchange = () => {
      if (input.files[0]) loadSubtitle(input.files[0]);
      input.value = "";
    };
    paint2();
    const extras = panel.querySelector(".extras");
    if (document.pictureInPictureEnabled && v.requestPictureInPicture) action(extras, "\u041A\u0430\u0440\u0442\u0438\u043D\u043A\u0430 \u0432 \u043A\u0430\u0440\u0442\u0438\u043D\u043A\u0435", async () => {
      try {
        if (document.pictureInPictureElement) await document.exitPictureInPicture();
        else await v.requestPictureInPicture();
        gear.hidden = true;
      } catch {
        stage.querySelector("#error").textContent = "\u041C\u0438\u043D\u0438-\u043F\u043B\u0435\u0435\u0440 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D \u0434\u043B\u044F \u044D\u0442\u043E\u0433\u043E \u0432\u0438\u0434\u0435\u043E.";
      }
    });
    if (v.webkitShowPlaybackTargetPicker) action(extras, "AirPlay", () => v.webkitShowPlaybackTargetPicker());
    const strip = document.createElement("div");
    strip.className = "playPrompt";
    stage.append(strip);
    const skip = action(strip, "", () => {
      if (current2) v.currentTime = current2.end;
    });
    skip.hidden = true;
    let current2 = null, timer2, stopped = false;
    function check2() {
      var _a;
      const t = v.currentTime;
      current2 = (_a = info.markers) == null ? void 0 : _a.find((m) => m.start <= t && t < m.end && m.end <= v.duration);
      if (!current2) for (const track of Array.from(v.textTracks || [])) {
        if (track.kind !== "chapters") continue;
        if (track.mode === "disabled") track.mode = "hidden";
        const cue = Array.from(track.cues || []).find((c) => {
          var _a2;
          return c.startTime <= t && t < c.endTime && c.endTime <= v.duration && /^(intro|opening|credits|end credits|заставка|титры)$/i.test((_a2 = c.text) == null ? void 0 : _a2.trim());
        });
        if (cue) current2 = { key: /титры|credits/i.test(cue.text) ? "credits" : "intro", end: cue.endTime };
      }
      skip.hidden = !current2;
      if (current2) skip.textContent = current2.key === "intro" ? "\u041F\u0440\u043E\u043F\u0443\u0441\u0442\u0438\u0442\u044C \u0437\u0430\u0441\u0442\u0430\u0432\u043A\u0443" : "\u041F\u0440\u043E\u043F\u0443\u0441\u0442\u0438\u0442\u044C \u0442\u0438\u0442\u0440\u044B";
    }
    v.addEventListener("timeupdate", check2);
    const clear = () => {
      clearInterval(timer2);
      strip.classList.remove("finished");
    };
    if (info.next) {
      let toggleAuto = function() {
        const on = pref("auto", "1") === "1";
        auto.textContent = "\u0421\u043B\u0435\u0434\u0443\u044E\u0449\u0430\u044F \u0441\u0435\u0440\u0438\u044F \xB7 " + (on ? "\u0410\u0432\u0442\u043E" : "\u0412\u0440\u0443\u0447\u043D\u0443\u044E");
        auto.setAttribute("aria-pressed", String(on));
        if (!on) cancel.click();
      };
      const auto = action(extras, "", () => {
        set("auto", pref("auto", "1") === "1" ? "0" : "1");
        toggleAuto();
      });
      const go = action(strip, "\u0421\u043B\u0435\u0434\u0443\u044E\u0449\u0430\u044F \u0441\u0435\u0440\u0438\u044F", () => {
        if (stopped) return;
        stopped = true;
        clear();
        info.next();
      });
      go.className = "nextEpisode";
      const cancel = action(strip, "\u041E\u0442\u043C\u0435\u043D\u0430", () => {
        clear();
        go.textContent = "\u0421\u043B\u0435\u0434\u0443\u044E\u0449\u0430\u044F \u0441\u0435\u0440\u0438\u044F";
        cancel.hidden = true;
      });
      cancel.hidden = true;
      toggleAuto();
      v.addEventListener("play", () => cancel.click());
      v.addEventListener("ended", () => {
        if (stopped) return;
        clear();
        let left = 8;
        const tick = () => {
          go.textContent = "\u0421\u043B\u0435\u0434\u0443\u044E\u0449\u0430\u044F \u0441\u0435\u0440\u0438\u044F \xB7 " + left + " \u0441";
        };
        if (pref("auto", "1") !== "1") return;
        strip.classList.add("finished");
        cancel.hidden = false;
        tick();
        timer2 = setInterval(() => {
          if (document.hidden || !gear.hidden || picker && !picker.popup.hidden) return;
          if (--left === 0) go.click();
          else tick();
        }, 1e3);
      });
    }
    return () => {
      var _a, _b;
      stopped = true;
      clear();
      picker == null ? void 0 : picker.dispose();
      (_a = info.preview) == null ? void 0 : _a.dispose();
      (_b = info.recovery) == null ? void 0 : _b.dispose();
      disposeStats();
      v.removeEventListener("timeupdate", check2);
    };
  }
  function episodePicker(stage, gear, info) {
    const episodes = info.episodes, active2 = info.episodeIndex;
    if (!(episodes == null ? void 0 : episodes[active2]) || episodes.length < 2 || typeof info.selectEpisode !== "function") return null;
    const film = stage.querySelector(".film");
    const back = film.querySelector("#toCard");
    if (back) back.textContent = "\u2039 \u041A\u0430\u0440\u0442\u043E\u0447\u043A\u0430";
    const button2 = document.createElement("button");
    button2.id = "p-episodes";
    button2.textContent = "\u0421\u0435\u0440\u0438\u0438";
    button2.setAttribute("aria-controls", "episodePicker");
    button2.setAttribute("aria-expanded", "false");
    film.querySelector("strong").before(button2);
    const popup = document.createElement("div");
    popup.id = "episodePicker";
    popup.setAttribute("role", "group");
    popup.setAttribute("aria-label", "\u0412\u044B\u0431\u043E\u0440 \u0441\u0435\u0440\u0438\u0438");
    popup.hidden = true;
    const list3 = document.createElement("div");
    list3.className = "episodeChoices";
    const seasons = [...new Set(episodes.map((e) => e.season))];
    const select = document.createElement("select");
    if (seasons.length > 1) {
      select.setAttribute("aria-label", "\u0421\u0435\u0437\u043E\u043D");
      seasons.forEach((s, i) => select.add(new Option("\u0421\u0435\u0437\u043E\u043D " + s, String(i))));
      select.onchange = () => render2(false);
      popup.append(select);
    }
    popup.append(list3);
    function hide(restore) {
      button2.setAttribute("aria-expanded", "false");
      popup.hidden = true;
      if (restore) button2.focus({ preventScroll: true });
    }
    function render2(focus) {
      const season = seasons.length > 1 ? seasons[select.selectedIndex] : seasons[0];
      list3.replaceChildren();
      episodes.forEach((item, index) => {
        if (item.season !== season) return;
        const choice = document.createElement("button");
        choice.dataset.episodeIndex = index;
        const label = "\u0421\u0435\u0440\u0438\u044F " + item.episode;
        choice.textContent = label;
        if (item.title && item.title !== label) {
          const name = document.createElement("small");
          name.textContent = item.title;
          choice.append(name);
        }
        if (index === active2) choice.setAttribute("aria-current", "true");
        choice.onclick = () => {
          hide(true);
          if (index !== active2) info.selectEpisode(index);
        };
        list3.append(choice);
      });
      const chosen = list3.querySelector("[aria-current]") || list3.firstElementChild;
      if (focus) chosen.focus({ preventScroll: true });
      list3.scrollTop = chosen.offsetTop - (list3.clientHeight - chosen.offsetHeight) / 2;
    }
    button2.onclick = () => {
      if (!popup.hidden) return hide(true);
      gear.hidden = true;
      popup.hidden = false;
      button2.setAttribute("aria-expanded", "true");
      select.selectedIndex = seasons.indexOf(episodes[active2].season);
      render2(true);
    };
    popup.onkeydown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        hide(true);
        return;
      }
      if (e.target === select) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.stopPropagation();
        return;
      }
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
      e.preventDefault();
      const b = e.target;
      if (e.key === "Home") list3.firstElementChild.focus();
      if (e.key === "End") list3.lastElementChild.focus();
      if (e.key === "ArrowDown") (b.nextElementSibling || list3.firstElementChild).focus();
      if (e.key === "ArrowUp") (b.previousElementSibling || (select.isConnected ? select : list3.lastElementChild)).focus();
    };
    film.after(popup);
    function dismiss(e) {
      if (!popup.hidden && !popup.contains(e.target) && !button2.contains(e.target)) hide(false);
    }
    for (const type of ["pointerdown", "focusin"]) stage.addEventListener(type, dismiss);
    return {
      popup,
      dispose() {
        for (const type of ["pointerdown", "focusin"]) stage.removeEventListener(type, dismiss);
      }
    };
  }
  function diagnostics(panel, v, info) {
    const details2 = document.createElement("details");
    details2.className = "streamInfo";
    details2.innerHTML = "<summary>\u041F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u044B \u0432\u0438\u0434\u0435\u043E</summary><dl></dl>";
    panel.append(details2);
    const table = details2.querySelector("dl");
    const mbps = (bps) => bps > 0 ? (bps / 1e6).toLocaleString("ru-RU", { maximumFractionDigits: 2 }) + " \u041C\u0431\u0438\u0442/\u0441" : "";
    let last = "";
    function refresh() {
      var _a, _b, _c, _d, _e, _f;
      if (!details2.open || panel.closest("[hidden]")) return;
      const stream2 = (_a = info.stream) == null ? void 0 : _a.call(info);
      const level = (_b = stream2 == null ? void 0 : stream2.levels) == null ? void 0 : _b[stream2.currentLevel];
      const codec = (level == null ? void 0 : level.videoCodec) || ((_c = level == null ? void 0 : level.attrs) == null ? void 0 : _c.CODECS);
      const bitrate = (level == null ? void 0 : level.averageBitrate) || (level == null ? void 0 : level.bitrate);
      const estimate = stream2 == null ? void 0 : stream2.bandwidthEstimate;
      const range2 = (_d = level == null ? void 0 : level.attrs) == null ? void 0 : _d["VIDEO-RANGE"];
      const rows = [
        ["\u0420\u0430\u0437\u0440\u0435\u0448\u0435\u043D\u0438\u0435", v.videoWidth && v.videoHeight ? v.videoWidth + " \xD7 " + v.videoHeight : "\u041D\u0435\u0442 \u0434\u0430\u043D\u043D\u044B\u0445"],
        ["\u041A\u043E\u0434\u0435\u043A", codec],
        ["\u0414\u0438\u0430\u043F\u0430\u0437\u043E\u043D", range2],
        ["\u0411\u0438\u0442\u0440\u0435\u0439\u0442 \u043F\u043E \u043F\u043B\u0435\u0439\u043B\u0438\u0441\u0442\u0443", mbps(bitrate)],
        ["\u041E\u0446\u0435\u043D\u043A\u0430 \u0441\u043A\u043E\u0440\u043E\u0441\u0442\u0438 \u0441\u0435\u0442\u0438", level && estimate !== ((_e = stream2.config) == null ? void 0 : _e.abrEwmaDefaultEstimate) ? mbps(estimate) : ""]
      ];
      const quality = (_f = v.getVideoPlaybackQuality) == null ? void 0 : _f.call(v);
      if ((quality == null ? void 0 : quality.totalVideoFrames) > 0) rows.push(["\u041F\u0440\u043E\u043F\u0443\u0449\u0435\u043D\u043E \u043A\u0430\u0434\u0440\u043E\u0432", quality.droppedVideoFrames + " \u0438\u0437 " + quality.totalVideoFrames]);
      const data = JSON.stringify(rows);
      if (data === last) return;
      last = data;
      table.replaceChildren();
      for (const [label, value] of rows) {
        if (!value) continue;
        const key8 = document.createElement("dt"), item = document.createElement("dd");
        key8.textContent = label;
        item.textContent = value;
        table.append(key8, item);
      }
    }
    details2.ontoggle = refresh;
    for (const event of ["resize", "loadedmetadata", "timeupdate", "emptied"]) v.addEventListener(event, refresh);
    return () => {
      for (const event of ["resize", "loadedmetadata", "timeupdate", "emptied"]) v.removeEventListener(event, refresh);
    };
  }

  // parse.ts
  function isObj(x) {
    return typeof x === "object" && x !== null && !Array.isArray(x);
  }
  function obj(x) {
    return isObj(x) ? x : {};
  }
  function objs(x) {
    return Array.isArray(x) ? x.filter(isObj) : [];
  }
  function num(x, def = 0) {
    if (typeof x === "number") return Number.isFinite(x) ? x : def;
    if (typeof x === "string" && x.trim() !== "") {
      const n = Number(x);
      return Number.isFinite(n) ? n : def;
    }
    return def;
  }
  function optNum(x) {
    const n = num(x, Number.NaN);
    return Number.isNaN(n) ? void 0 : n;
  }
  function str(x, def = "") {
    if (typeof x === "string") return x;
    if (typeof x === "number" && Number.isFinite(x)) return String(x);
    return def;
  }
  function optStr(x) {
    const s = str(x);
    return s.trim() === "" ? void 0 : s;
  }
  function bool01(x) {
    if (typeof x === "boolean") return x ? 1 : 0;
    if (typeof x === "string" && /^\s*true\s*$/i.test(x)) return 1;
    return num(x) !== 0 ? 1 : 0;
  }
  var bool = (x) => bool01(x) === 1;
  function put(o, k, v) {
    if (v !== void 0) o[k] = v;
  }
  function watchStatus(x) {
    const n = num(x, Number.NaN);
    return n === 1 || n === 0 || n === -1 ? n : void 0;
  }
  var ITEM_TYPES = ["movie", "serial", "3D", "concert", "documovie", "docuserial", "tvshow"];
  var isItemType = (x) => typeof x === "string" && ITEM_TYPES.includes(x);
  var itemType = (x, def) => x === "3d" ? "3D" : isItemType(x) ? x : def;
  function refs(x) {
    return objs(x).map((g) => ({ id: num(g.id), title: str(g.title) })).filter((g) => g.title !== "");
  }
  function parsePosters(x) {
    const p = obj(x);
    const small = str(p.small);
    const medium = str(p.medium);
    const big = str(p.big);
    const out = { small: small || medium || big, medium: medium || big || small, big: big || medium || small };
    put(out, "wide", optStr(p.wide));
    return out;
  }
  function parseItemSummary(x) {
    const o = obj(x);
    const out = {
      id: num(o.id),
      type: itemType(o.type, "movie"),
      subtype: str(o.subtype),
      title: str(o.title),
      genres: refs(o.genres),
      countries: (Array.isArray(o.countries) ? o.countries : []).map((c) => isObj(c) ? str(c.title) : str(c)).filter((c) => c !== ""),
      quality: num(o.quality),
      posters: parsePosters(o.posters)
    };
    const year = optNum(o.year);
    if (year !== void 0 && year > 0) out.year = year;
    put(out, "imdbRating", optNum(o.imdb_rating));
    const imdb = String(o.imdb ?? "").trim().replace(/^tt/i, "");
    if (/^\d{1,12}$/.test(imdb) && Number(imdb) > 0) out.imdbId = "tt" + imdb.padStart(7, "0");
    put(out, "kpRating", optNum(o.kinopoisk_rating));
    put(out, "durationAvg", isObj(o.duration) ? optNum(o.duration.average) : optNum(o.duration));
    put(out, "plot", optStr(o.plot));
    return out;
  }
  function parseListItem(x) {
    const it = parseItemSummary(x);
    return it.id > 0 ? it : void 0;
  }
  function parseAudio(x, pos = 0) {
    const o = obj(x);
    const out = { id: num(o.id), index: num(o.index, pos + 1), codec: str(o.codec), channels: num(o.channels), lang: str(o.lang) };
    if (isObj(o.type)) {
      put(out, "typeId", optNum(o.type.id));
      put(out, "typeTitle", optStr(o.type.title));
    } else {
      put(out, "typeTitle", optStr(o.type));
    }
    if (isObj(o.author)) {
      put(out, "authorId", optNum(o.author.id));
      put(out, "authorTitle", optStr(o.author.title));
    }
    return out;
  }
  var STREAM_KINDS = ["http", "hls", "hls2", "hls4"];
  function parseFile(x) {
    const o = obj(x);
    const urls = {};
    for (const src of [obj(o.url), obj(o.urls)]) {
      for (const k of STREAM_KINDS) {
        const v = str(src[k]).trim();
        if (v !== "") urls[k] = v;
      }
    }
    return {
      codec: str(o.codec),
      w: num(o.w),
      h: num(o.h),
      quality: str(o.quality),
      qualityId: num(o.quality_id, num(o.qualityId)),
      file: str(o.file),
      urls
    };
  }
  function parseSubtitle(x) {
    const o = obj(x);
    return { lang: str(o.lang), shift: num(o.shift), embed: bool(o.embed), forced: bool(o.forced), url: str(o.url) };
  }
  function parseWatchState(x) {
    const o = obj(x);
    const w = obj(o.watching);
    const time2 = Math.max(0, num(w.time, num(o.time)));
    const status = watchStatus(w.status) ?? watchStatus(o.status) ?? (bool(o.watched) ? 1 : time2 > 0 ? 0 : -1);
    return { status, time: time2 };
  }
  function parseMediaUnit(x, pos = 0, season = 0) {
    const o = obj(x);
    const out = {
      id: num(o.id),
      number: num(o.number, pos + 1),
      snumber: num(o.snumber, season),
      title: str(o.title),
      duration: num(o.duration),
      audios: objs(o.audios).map((a, i) => parseAudio(a, i)),
      files: objs(o.files).map((f) => parseFile(f)),
      subtitles: objs(o.subtitles).map((s) => parseSubtitle(s)),
      watching: parseWatchState(o)
    };
    put(out, "thumbnail", optStr(o.thumbnail));
    return out;
  }
  function parseSeason(x, pos) {
    const number = num(x.number, pos + 1);
    return { id: num(x.id), number, title: str(x.title), episodes: objs(x.episodes).map((e, i) => parseMediaUnit(e, i, number)) };
  }
  function parseItemDetail(x) {
    const o = isObj(x) && isObj(x.item) ? x.item : obj(x);
    const seasons = objs(o.seasons).map((s, i) => parseSeason(s, i));
    const base = parseItemSummary(o);
    if (o.type !== "3d" && !isItemType(o.type) && seasons.some((s) => s.episodes.length > 0)) base.type = "serial";
    const bookmarks2 = (Array.isArray(o.bookmarks) ? o.bookmarks : []).map((b) => num(isObj(b) ? b.id : b)).filter((id) => id > 0);
    const out = { ...base, videos: objs(o.videos).map((v, i) => parseMediaUnit(v, i, 0)), seasons, bookmarks: bookmarks2 };
    put(out, "voice", optStr(o.voice));
    if (o.finished !== void 0 && o.finished !== null) out.finished = bool(o.finished);
    const wl = o.in_watchlist ?? o.subscribed;
    if (wl !== void 0 && wl !== null) out.watchlist = bool(wl);
    put(out, "director", names(o.director, 3));
    put(out, "cast", names(o.cast, 8));
    const t = o.trailer;
    if (isObj(t) && (optStr(t.url) ?? optStr(t.id)) !== void 0) {
      const url = mediaUrl(t.url);
      out.trailer = url === void 0 ? {} : { url };
    }
    return out;
  }
  function names(x, max) {
    const a = str(x).split(",").map((s) => s.trim()).filter((s) => s !== "").slice(0, max);
    return a.length > 0 ? a : void 0;
  }
  function mediaUrl(x) {
    const s = str(x).trim();
    return /^https?:\/\//.test(s) && !/youtu/i.test(s) ? s : void 0;
  }
  function parseMediaLinks(x, mid) {
    const o = obj(x);
    return {
      mid: mid ?? num(o.id),
      files: objs(o.files).map((f) => parseFile(f)),
      subtitles: objs(o.subtitles).map((s) => parseSubtitle(s)).filter((s) => s.url !== "")
    };
  }
  function parsePagination(x, count) {
    const p = obj(x);
    const out = { total: Math.max(0, num(p.total, 1)), current: Math.max(1, num(p.current, 1)), perpage: num(p.perpage, count) };
    put(out, "totalItems", optNum(p.total_items) ?? optNum(p.totalItems) ?? (out.total <= 1 ? count : void 0));
    return out;
  }
  function parsePage(x, item) {
    const o = obj(x);
    const raw = Array.isArray(o.items) ? o.items : [];
    const items2 = [];
    for (const v of raw) {
      const it = item(v);
      if (it !== void 0) items2.push(it);
    }
    return { items: items2, pagination: parsePagination(o.pagination, raw.length) };
  }
  function parseHistory(x) {
    const list3 = Array.isArray(x) ? x : obj(x).history;
    const out = [];
    for (const e of objs(list3)) {
      const item = parseListItem(e.item);
      if (!item) continue;
      const m = obj(e.media);
      out.push({
        item,
        media: { id: num(m.id), number: num(m.number), snumber: num(m.snumber), title: str(m.title), duration: num(m.duration) },
        time: num(e.time),
        lastSeen: num(e.last_seen)
      });
    }
    return out;
  }
  function watchingUnit(x, pos, season) {
    const w = parseWatchState(x);
    return { number: num(x.number, pos + 1), season, status: w.status, time: w.time, duration: num(x.duration) };
  }
  function parseWatching(x) {
    const root2 = obj(x);
    const it = isObj(root2.item) ? root2.item : root2;
    const out = objs(it.videos).map((v, i) => watchingUnit(v, i, 0));
    objs(it.seasons).forEach((s, si) => {
      const n = num(s.number, si + 1);
      objs(s.episodes).forEach((e, i) => out.push(watchingUnit(e, i, n)));
    });
    return out;
  }
  var SETTING_KEYS = ["supportSsl", "supportHevc", "supportHdr", "support4k", "mixedPlaylist"];
  function parseDeviceInfo(x) {
    var _a;
    const root2 = obj(x);
    const d = isObj(root2.device) ? root2.device : root2;
    const s = obj(d.settings);
    const settings2 = {};
    for (const k of SETTING_KEYS) {
      const v = s[k];
      settings2[k] = bool01(isObj(v) ? v.value : v);
    }
    const out = { id: num(d.id), title: str(d.title), hardware: str(d.hardware), software: str(d.software), settings: settings2 };
    const sel = (k) => objs(obj(s[k]).value).find((x2) => num(x2.selected) === 1);
    const loc = sel("serverLocation");
    if (loc !== void 0) out.location = { id: num(loc.id), label: str(loc.label) };
    put(out, "streaming", optNum((_a = sel("streamingType")) == null ? void 0 : _a.id));
    return out;
  }
  function parseBookmarkFolder(x) {
    const o = obj(x);
    return { id: num(o.id), title: str(o.title), count: num(o.count) };
  }
  function parseGenre(x) {
    const o = obj(x);
    return { id: num(o.id), title: str(o.title) };
  }
  function parseServerLocation(x) {
    const o = obj(x);
    return { id: num(o.id), location: str(o.location), name: str(o.name) };
  }
  function parseItems(x, parse) {
    return objs(obj(x).items).map((v) => parse(v)).filter((v) => v.id > 0);
  }

  // segments.js
  function fail(reason) {
    throw { reason };
  }
  function secure(path, base) {
    let url;
    try {
      url = new URL(path, base);
    } catch {
    }
    if (!url || url.protocol !== "https:" || url.username || url.password) fail("\u0412 \u043F\u043B\u0435\u0439\u043B\u0438\u0441\u0442\u0435 \u043D\u0435\u0442 \u0431\u0435\u0437\u043E\u043F\u0430\u0441\u043D\u043E\u0439 \u0441\u0441\u044B\u043B\u043A\u0438.");
    return url.href;
  }
  function hlsUrl(f) {
    return [f.urls.hls, f.urls.hls4, f.urls.hls2].find((x) => /^https:\/\//i.test(x));
  }
  var attrs = (line) => Object.fromEntries(Array.from(line.matchAll(/([A-Z0-9-]+)=("[^"]*"|[^,]*)/g), (m) => [m[1], m[2].replace(/^"|"$/g, "")]));
  async function get(item, signal, playlist = false) {
    const c = new AbortController(), abort = () => c.abort();
    signal.throwIfAborted();
    signal.addEventListener("abort", abort, { once: true });
    const timeout = setTimeout(abort, playlist ? 18e3 : 45e3);
    try {
      const { url, range: range2 } = item;
      const headers = range2 ? { Range: "bytes=" + range2[0] + "-" + range2[1] } : {};
      const r = await fetch(url, { headers, signal: c.signal, credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer" });
      secure(r.url);
      if (r.status !== (range2 ? 206 : 200)) throw { http: r.status };
      if (playlist) {
        const text2 = await r.text();
        if (!text2.trimStart().startsWith("#EXTM3U")) throw Error();
        return { base: r.url, lines: text2.split(/\r?\n/).map((x) => x.trim()).filter(Boolean) };
      }
      const cr = r.headers.get("content-range");
      if (range2 && cr && !cr.startsWith("bytes " + range2.join("-") + "/")) throw Error();
      const b = await r.blob();
      if (!b.size || range2 && b.size !== range2[1] - range2[0] + 1 || /html|json|mpegurl/i.test(b.type)) throw Error();
      const head = new Uint8Array(await b.slice(0, 512).arrayBuffer());
      const box2 = String.fromCharCode(...head.slice(4, 8));
      const mp4 = /^(ftyp|styp|moof|sidx|emsg|free|mdat|prft)$/.test(box2);
      const ts = head[0] === 71 && head[188] === 71;
      const aac = head[0] === 255 || String.fromCharCode(...head.slice(0, 3)) === "ID3";
      if (!mp4 && !ts && !aac) throw Error();
      return b.slice(0, b.size, mp4 ? "video/mp4" : ts ? "video/mp2t" : "audio/aac");
    } finally {
      clearTimeout(timeout);
      signal.removeEventListener("abort", abort);
    }
  }
  async function plan(url, r, signal) {
    const direct = /master-v1a\d+\.m3u8/.test(url);
    if (r.track && direct) url = url.replace(/master-v1a\d+\.m3u8/, "master-v1a" + r.track + ".m3u8");
    const read5 = (url2) => get({ url: url2 }, signal, true);
    const top = await read5(url);
    const audio = [], variants = [];
    top.lines.forEach((s, i) => {
      if (s.startsWith("#EXT-X-MEDIA:") && attrs(s).TYPE === "AUDIO") audio.push(attrs(s));
      if (s.startsWith("#EXT-X-STREAM-INF:")) variants.push({ ...attrs(s), url: secure(top.lines[i + 1], top.base) });
    });
    let video2 = top, sound, master = "", identity = "";
    if (variants.length) {
      const height = r.h || parseInt(r.quality);
      const v = variants.find((v2) => {
        var _a;
        return Number((_a = v2.RESOLUTION) == null ? void 0 : _a.split("x")[1]) === height;
      }) || (variants.length === 1 ? variants[0] : null);
      if (!v) fail("\u0412 HLS \u043D\u0435\u0442 \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u043E\u0433\u043E \u043A\u0430\u0447\u0435\u0441\u0442\u0432\u0430.");
      const group = audio.filter((a2) => a2["GROUP-ID"] === v.AUDIO);
      const a = group.length === 1 ? group[0] : r.audio ? group[r.audio.index] : group.find((a2) => a2.DEFAULT === "YES") || group[0];
      if (group.length && !a) fail("\u0412 HLS \u043D\u0435\u0442 \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u043E\u0439 \u043E\u0437\u0432\u0443\u0447\u043A\u0438.");
      identity = [v.RESOLUTION, v.CODECS, a == null ? void 0 : a.NAME, a == null ? void 0 : a.LANGUAGE].join("|");
      video2 = await read5(v.url);
      if (a == null ? void 0 : a.URI) {
        sound = await read5(secure(a.URI, top.base));
        master = '#EXTM3U\n#EXT-X-VERSION:7\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="Audio",DEFAULT=YES,AUTOSELECT=YES,URI="sound.m3u8"\n#EXT-X-STREAM-INF:BANDWIDTH=' + (Number(v.BANDWIDTH) || 4e6) + ',AUDIO="audio"\nvideo.m3u8\n';
      }
    }
    const items2 = [], lists = [];
    function media({ lines: lines2, base }) {
      if (!lines2.includes("#EXT-X-ENDLIST")) fail("\u0414\u043B\u044F \u0441\u043A\u0430\u0447\u0438\u0432\u0430\u043D\u0438\u044F \u043D\u0443\u0436\u0435\u043D \u0437\u0430\u0432\u0435\u0440\u0448\u0451\u043D\u043D\u044B\u0439 HLS-\u043F\u043B\u0435\u0439\u043B\u0438\u0441\u0442.");
      const out = ["#EXTM3U"];
      let pending2, last, segments2 = 0;
      function add3(path, spec) {
        var _a;
        const url2 = secure(path, base);
        let range2;
        if (spec) {
          const [len, start2] = spec.split("@").map(Number);
          const from = start2 ?? ((last == null ? void 0 : last.url) === url2 ? ((_a = last.range) == null ? void 0 : _a[1]) + 1 : NaN);
          if (!Number.isSafeInteger(from) || from < 0 || !Number.isSafeInteger(len) || len <= 0) fail("\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 \u0434\u0438\u0430\u043F\u0430\u0437\u043E\u043D HLS.");
          range2 = [from, from + len - 1];
        }
        last = { url: url2, range: range2 };
        return String(items2.push(last) - 1);
      }
      for (const s of lines2) {
        if (s.startsWith("#EXT-X-KEY:") && attrs(s).METHOD !== "NONE") fail("\u0417\u0430\u0448\u0438\u0444\u0440\u043E\u0432\u0430\u043D\u043D\u044B\u0439 HLS \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D \u0434\u043B\u044F \u043E\u0444\u043B\u0430\u0439\u043D-\u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0430.");
        if (s === "#EXT-X-GAP") fail("\u0412 \u043F\u043B\u0435\u0439\u043B\u0438\u0441\u0442\u0435 \u043F\u0440\u043E\u043F\u0443\u0449\u0435\u043D \u0441\u0435\u0433\u043C\u0435\u043D\u0442.");
        if (s.startsWith("#EXT-X-BYTERANGE:")) pending2 = s.split(":")[1];
        else if (s.startsWith("#EXT-X-MAP:")) {
          const a = attrs(s);
          out.push('#EXT-X-MAP:URI="' + add3(a.URI, a.BYTERANGE) + '"');
        } else if (!s.startsWith("#")) {
          out.push(add3(s, pending2));
          pending2 = null;
          segments2++;
        } else if (/^#EXTINF:/.test(s)) out.push(s.split(",")[0] + ",");
        else if (/^#EXT-X-(VERSION|TARGETDURATION|MEDIA-SEQUENCE|DISCONTINUITY-SEQUENCE):\d+$|^#EXT-X-(ENDLIST|DISCONTINUITY|INDEPENDENT-SEGMENTS)$/.test(s)) out.push(s);
      }
      if (!segments2) fail("\u0412 HLS \u043D\u0435\u0442 \u0441\u0435\u0433\u043C\u0435\u043D\u0442\u043E\u0432.");
      lists.push(out.join("\n") + "\n");
    }
    media(video2);
    if (sound) media(sound);
    const shape = JSON.stringify([identity, lists, items2.map((i) => i.range)]);
    const signature = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(shape)))).join(".");
    if (r.signature && r.signature !== signature) fail("\u041F\u043B\u0435\u0439\u043B\u0438\u0441\u0442 HLS \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0441\u044F. \u0414\u043E\u043A\u0430\u0447\u043A\u0430 \u043E\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u0430.");
    const manifests = sound ? [...lists, master] : lists;
    return { items: items2, signature, manifests };
  }
  async function segments(j, progress, refresh, report) {
    const { record: r, control: c, ac: { signal } } = j;
    c.engine = "HLS";
    let failures = 0;
    while (true) {
      signal.throwIfAborted();
      const ctrl = new AbortController();
      const abort = () => ctrl.abort();
      c.reconnect = abort;
      signal.addEventListener("abort", abort, { once: true });
      const stage = (p) => {
        c.phase = p;
        c.phaseSince = Date.now();
      };
      try {
        if (c.hold) throw Error();
        if (c.restart || failures) {
          c.restart = false;
          stage("refresh");
          j.url = await j.refresh();
          if (!j.url) fail("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043E\u0431\u043D\u043E\u0432\u0438\u0442\u044C HLS.");
        }
        stage("headers");
        const { items: items2, signature, manifests } = await plan(j.url, r, ctrl.signal);
        report("HLS \xB7 " + items2.length + " \u0447\u0430\u0441\u0442\u0435\u0439 \xB7 \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u043E " + (r.parts || 0));
        const total = items2.length + manifests.length;
        if (r.parts) {
          const n = Math.min(r.parts, items2.length) - 1;
          const saved2 = await part(r, n);
          const check2 = await get(items2[n], ctrl.signal);
          const a = new Uint8Array(await saved2.arrayBuffer()), b = new Uint8Array(await check2.arrayBuffer());
          if (a.length !== b.length || a.some((v, i) => v !== b[i])) fail("\u0421\u0435\u0433\u043C\u0435\u043D\u0442 \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0441\u044F. \u0414\u043E\u043A\u0430\u0447\u043A\u0430 \u043E\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u0430.");
        }
        const queue = [];
        for (let i = r.parts || 0; i < total; i++) {
          ctrl.signal.throwIfAborted();
          let blob;
          if (i < items2.length) {
            stage("read");
            while (queue.length < 3 && i + queue.length < items2.length)
              queue.push(get(items2[i + queue.length], ctrl.signal).then((blob2) => ({ blob: blob2 }), (error2) => ({ error: error2 })));
            c.lanes = queue.length;
            const result = await queue.shift();
            if (result.error) throw result.error;
            blob = result.blob;
            c.lastData = Date.now();
          } else blob = new Blob([manifests[i - items2.length]], { type: "application/vnd.apple.mpegurl" });
          ctrl.signal.throwIfAborted();
          stage("disk");
          await segment(r, blob, total, signature);
          failures = 0;
          progress(r.bytes, 0, "HLS \xB7 " + Math.min(items2.length, r.parts) + " \u0438\u0437 " + items2.length + " \u0447\u0430\u0441\u0442\u0435\u0439");
        }
        return;
      } catch (e) {
        abort();
        signal.throwIfAborted();
        if (c.hold) {
          c.hold = false;
          await c.pause("");
          c.restart = true;
        } else if (!c.restart) {
          if (c.phase === "disk" || e.reason) throw e;
          report("HLS \xB7 \u0447\u0430\u0441\u0442\u044C " + ((r.parts || 0) + 1) + (e.http ? " \xB7 HTTP " + e.http : " \xB7 \u043E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0434\u0430\u043D\u043D\u044B\u0445"));
          if (++failures >= 3) fail("HLS \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u0441\u0435\u0442\u044C \u0438 \u043D\u0430\u0436\u043C\u0438 \xAB\u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C\xBB.");
          stage("retry");
          await new Promise((resolve) => setTimeout(resolve, failures * 800));
        }
      } finally {
        abort();
        signal.removeEventListener("abort", abort);
        c.reconnect = null;
      }
    }
  }

  // captions.js
  var ru = (s) => /(?:^|[^a-z])(?:ru|rus|russian)(?:$|[^a-z])|русск/i.test(s);
  var seconds = (s) => s.replace(",", ".").split(":").reduce((n, x) => n * 60 + Number(x), 0);
  function stamp(t) {
    const ms = Math.round(t * 1e3);
    const pad = (n) => String(n).padStart(2, "0");
    return pad(Math.floor(ms / 36e5)) + ":" + pad(Math.floor(ms / 6e4) % 60) + ":" + pad(Math.floor(ms / 1e3) % 60) + "." + String(ms % 1e3).padStart(3, "0");
  }
  function cues(text2, offset = 0) {
    const result = [];
    for (const block of text2.replace(/\r/g, "").split(/\n[ \t]*\n/)) {
      const m = block.match(/^(?:[^\n]*\n)?((?:\d+:)?\d\d:\d\d[.,]\d{3})\s*-->\s*((?:\d+:)?\d\d:\d\d[.,]\d{3})[^\n]*\n([\s\S]+)/);
      if (!m) continue;
      const start2 = Math.max(0, seconds(m[1]) + offset), end = seconds(m[2]) + offset;
      const body2 = m[3].replace(/<[^>]*>/g, "").trim();
      if (end > start2 && body2) result.push(stamp(start2) + " --> " + stamp(end) + "\n" + body2);
    }
    return result;
  }
  async function read4(url, signal) {
    if (!/^https:\/\//i.test(url)) throw Error();
    const res = await fetch(url, { signal, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" });
    if (!res.ok || !res.url.startsWith("https:") || Number(res.headers.get("content-length")) > 4194304) throw Error();
    const text2 = (await res.text()).trim();
    if (text2.length > 4194304) throw Error();
    return { text: text2, base: res.url };
  }
  async function load(url, signal) {
    var _a, _b, _c;
    const { text: text2, base } = await read4(url, signal);
    if (!text2.startsWith("#EXTM3U")) return cues(text2);
    if (!text2.includes("#EXT-X-ENDLIST") || /#EXT-X-(KEY|BYTERANGE|DISCONTINUITY)/.test(text2)) throw Error();
    const parts = text2.split(/\r?\n/).filter((s) => s && !s.startsWith("#"));
    if (parts.length > 1500) throw Error();
    const out = [];
    let anchor;
    for (const part2 of parts) {
      const piece = await read4(new URL(part2, base).href, signal);
      const map = (_a = piece.text.match(/X-TIMESTAMP-MAP=([^\r\n]+)/)) == null ? void 0 : _a[1];
      let offset = 0;
      if (map) {
        const pts = Number((_b = map.match(/MPEGTS:(\d+)/)) == null ? void 0 : _b[1]) / 9e4;
        const local = seconds(((_c = map.match(/LOCAL:([\d:.]+)/)) == null ? void 0 : _c[1]) || "0");
        if (!Number.isFinite(pts - local)) throw Error();
        anchor ??= pts;
        offset = pts - anchor - local;
      }
      out.push(...cues(piece.text, offset));
    }
    return [...new Set(out)];
  }
  async function fetchCaptions(api2, r) {
    var _a, _b;
    const ac = new AbortController(), signal = ac.signal;
    const timeout = setTimeout(() => ac.abort(), 3e4);
    try {
      const media = parseMediaLinks(await api2.get("/items/media-links", { mid: r.mid }, { signal }));
      let choices2 = media.subtitles.filter((s) => ru(s.lang));
      if (!choices2.length && ((_a = r.sync) == null ? void 0 : _a.x.id)) {
        const d = parseItemDetail(await api2.get("/items/" + r.sync.x.id, {}, { signal }));
        const u = [...d.videos, ...d.seasons.flatMap((s) => s.episodes)].find((u2) => u2.id === r.mid);
        choices2 = ((u == null ? void 0 : u.subtitles) || []).filter((s) => ru(s.lang) && s.url);
      }
      if (!choices2.length) {
        const url = hlsUrl(media.files.find((f) => f.quality === r.quality && f.codec === r.codec) || { urls: {} });
        if (url) {
          const { base, text: text2 } = await read4(url, signal);
          for (const line of text2.split(/\r?\n/)) {
            if (!line.startsWith("#EXT-X-MEDIA:") || !line.includes("TYPE=SUBTITLES")) continue;
            const path = (_b = line.match(/URI="([^"]+)"/)) == null ? void 0 : _b[1];
            if (path && ru(line.replace(/URI="[^"]+"/, ""))) choices2.push({ url: new URL(path, base).href, forced: line.includes("FORCED=YES") });
          }
        }
      }
      const captions = [];
      for (const s of choices2.sort((a, b) => Number(a.forced) - Number(b.forced))) {
        if (signal.aborted) break;
        try {
          const rows = await load(s.url, signal);
          if (!rows.length) continue;
          const text2 = "WEBVTT\n\n" + rows.join("\n\n") + "\n\n";
          if (!captions.some((t) => t.text === text2)) captions.push({ lang: "rus", forced: !!s.forced, text: text2 });
        } catch {
        }
      }
      if (captions.length) await saveCaptions(r, captions);
      else if (choices2.length) throw Error();
      return captions.length;
    } finally {
      clearTimeout(timeout);
    }
  }
  function sidecar(r, host) {
    for (const [i, t] of (r.captions || []).entries()) {
      const b = document.createElement("button");
      b.textContent = (t.forced ? "\u0424\u043E\u0440\u0441\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u044B\u0435" : "\u0420\u0443\u0441\u0441\u043A\u0438\u0435") + " \xB7 SRT" + (i ? " " + (i + 1) : "");
      b.onclick = () => {
        const text2 = t.text.trim().split("\n\n").slice(1).map((block, n) => n + 1 + "\n" + block.replace(/(\d\d:\d\d:\d\d)\.(\d{3})/g, "$1,$2")).join("\n\n");
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob(["\uFEFF", text2], { type: "application/x-subrip" }));
        a.download = r.name.replace(/( · HLS|\.mp4)$/, "") + (i ? "." + (i + 1) : "") + ".srt";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
      };
      host.append(b);
    }
  }

  // update.js
  var version = "1.8.12";
  var newer = (v) => {
    const current2 = version.split(".").map(Number);
    const diff = v.split(".").map((n, i) => Number(n) - current2[i]).find((n) => n !== 0);
    return diff > 0;
  };
  function afterUpdate() {
    const url = new URL(location.href);
    const requested = url.searchParams.get("frameUpdate");
    if (!requested) return false;
    url.searchParams.delete("frameUpdate");
    window.history.replaceState(window.history.state, "", url);
    return requested;
  }
  function updates(host, blocked, requested) {
    host.innerHTML = "<div><strong>Frame \xB7 " + version + '</strong><small role="status"></small></div><button>\u041F\u0440\u043E\u0432\u0435\u0440\u0438\u0442\u044C \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u044F</button>';
    const status = host.querySelector("small"), button2 = host.querySelector("button");
    if (requested) status.textContent = newer(requested) ? "\u041E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435 \u043D\u0435 \u043F\u0440\u0438\u043C\u0435\u043D\u0438\u043B\u043E\u0441\u044C. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u0435\u0449\u0451 \u0440\u0430\u0437." : "Frame \u043E\u0431\u043D\u043E\u0432\u043B\u0451\u043D";
    if (!/^https?:$/.test(location.protocol) || location.hostname === "appassets.androidplatform.net") {
      status.textContent = "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0439 \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u0430 \u0432 \u0432\u0435\u0431-\u0432\u0435\u0440\u0441\u0438\u0438";
      button2.hidden = true;
      return;
    }
    let next = "";
    button2.onclick = async () => {
      var _a, _b;
      if (!navigator.onLine) {
        status.textContent = "\u041D\u0435\u0442 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u044F \u043A \u0438\u043D\u0442\u0435\u0440\u043D\u0435\u0442\u0443";
        return;
      }
      if (next) {
        const reason = blocked();
        if (reason) {
          status.textContent = reason;
          return;
        }
        const target = new URL(location.href);
        target.searchParams.set("frameUpdate", next);
        location.replace(target.href);
        return;
      }
      button2.disabled = true;
      status.textContent = "\u041F\u0440\u043E\u0432\u0435\u0440\u044F\u0435\u043C\u2026";
      const ac = new AbortController(), timer2 = setTimeout(() => ac.abort(), 1e4);
      try {
        const res = await fetch("./index.html?check=" + Date.now(), { cache: "no-store", signal: ac.signal, redirect: "error", credentials: "omit" });
        if (!res.ok) throw Error();
        const doc = new DOMParser().parseFromString(await res.text(), "text/html");
        const src = (_a = doc.querySelector('script[src^="app.js?v="]')) == null ? void 0 : _a.getAttribute("src");
        const found = (_b = src == null ? void 0 : src.match(/^app\.js\?v=(\d+\.\d+\.\d+)$/)) == null ? void 0 : _b[1];
        if (!found || !doc.querySelector('link[href="style.css?v=' + found + '"]')) throw Error();
        if (found === version) status.textContent = "\u0423\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u0430 \u043F\u043E\u0441\u043B\u0435\u0434\u043D\u044F\u044F \u0432\u0435\u0440\u0441\u0438\u044F";
        else if (newer(found)) {
          next = found;
          status.textContent = "\u0414\u043E\u0441\u0442\u0443\u043F\u043D\u0430 \u0432\u0435\u0440\u0441\u0438\u044F " + next + " \xB7 \u0421\u0442\u0440\u0430\u043D\u0438\u0446\u0430 \u043F\u0435\u0440\u0435\u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u0441\u044F";
          button2.textContent = "\u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C Frame";
        } else status.textContent = "\u0421\u0435\u0440\u0432\u0435\u0440 \u043F\u043E\u043A\u0430 \u043E\u0442\u0434\u0430\u0451\u0442 \u043F\u0440\u0435\u0434\u044B\u0434\u0443\u0449\u0443\u044E \u0432\u0435\u0440\u0441\u0438\u044E. \u041F\u043E\u0432\u0442\u043E\u0440\u0438 \u043F\u043E\u0437\u0436\u0435.";
      } catch {
        status.textContent = "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0432\u0435\u0440\u0438\u0442\u044C \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u044F. \u041F\u043E\u043F\u0440\u043E\u0431\u0443\u0439 \u0435\u0449\u0451 \u0440\u0430\u0437.";
      } finally {
        clearTimeout(timer2);
        button2.disabled = false;
      }
    };
  }

  // export.js
  var active = /* @__PURE__ */ new Map();
  function exportAction(r, row2, del) {
    const button2 = document.createElement("button");
    const info = document.createElement("small");
    info.setAttribute("role", "status");
    del.before(button2);
    row2.append(info);
    const name = r.name.replace(/ · HLS$/, "") + ".mp4";
    function draw2() {
      const job = active.get(r.key);
      button2.textContent = job ? "\u041E\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C \u0441\u0431\u043E\u0440\u043A\u0443" : "\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C MP4";
      del.disabled = !!job;
      info.hidden = !job;
      if (job) {
        job.info = info;
        job.draw = draw2;
        info.textContent = "\u0421\u0431\u043E\u0440\u043A\u0430 MP4 \xB7 " + job.percent + "%";
      }
    }
    draw2();
    button2.onclick = async () => {
      const existing = active.get(r.key);
      if (existing) {
        existing.worker.postMessage({ cancel: true });
        return;
      }
      button2.disabled = del.disabled = true;
      let worker, handle;
      function end(msg) {
        worker == null ? void 0 : worker.terminate();
        const current2 = active.get(r.key);
        const status = (current2 == null ? void 0 : current2.info) || info;
        active.delete(r.key);
        if (current2) current2.draw();
        else draw2();
        status.hidden = false;
        status.textContent = msg;
        return status;
      }
      try {
        if (window.showSaveFilePicker) handle = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: "\u0412\u0438\u0434\u0435\u043E MP4", accept: { "video/mp4": [".mp4"] } }] });
        if (active.has(r.key)) {
          draw2();
          return;
        }
        worker = new Worker("./export-worker.js?v=" + version);
        const job = { worker, percent: 0, draw: draw2 };
        active.set(r.key, job);
        draw2();
        worker.onerror = () => end("\u041C\u043E\u0434\u0443\u043B\u044C \u0441\u0431\u043E\u0440\u043A\u0438 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D. \u041E\u0431\u043D\u043E\u0432\u0438 Frame \u043F\u0440\u0438 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0438 \u043A \u0441\u0435\u0442\u0438.");
        worker.onmessage = ({ data }) => {
          if (data.error) return end(data.error);
          if (!data.done) {
            job.percent = data.percent;
            job.draw();
            return;
          }
          if (!data.blob) return end("MP4 \u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D \u043D\u0430 \u0443\u0441\u0442\u0440\u043E\u0439\u0441\u0442\u0432\u0435");
          const status = end("MP4 \u0433\u043E\u0442\u043E\u0432. \u0415\u0441\u043B\u0438 \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0430 \u043D\u0435 \u043D\u0430\u0447\u0430\u043B\u0430\u0441\u044C, ");
          const link = document.createElement("a");
          const url = URL.createObjectURL(data.blob);
          link.href = url;
          link.download = name;
          link.textContent = "\u0441\u043A\u0430\u0447\u0430\u0439 \u0444\u0430\u0439\u043B";
          status.append(link);
          link.click();
          setTimeout(() => {
            URL.revokeObjectURL(url);
            if (link.isConnected) status.hidden = true;
          }, 3e5);
        };
        worker.postMessage({ r, handle });
      } catch (e) {
        end(e.name === "AbortError" ? "\u0412\u044B\u0431\u043E\u0440 \u0444\u0430\u0439\u043B\u0430 \u043E\u0442\u043C\u0435\u043D\u0451\u043D" : "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043D\u0430\u0447\u0430\u0442\u044C \u0437\u0430\u043F\u0438\u0441\u044C MP4.");
      } finally {
        button2.disabled = false;
      }
    };
  }
  var exporting = () => active.size > 0;

  // download.js
  async function mp4Size(url, signal) {
    signal.throwIfAborted();
    const c = new AbortController(), cancel = () => c.abort();
    const t = setTimeout(cancel, 7e3);
    signal.addEventListener("abort", cancel, { once: true });
    try {
      const r = await fetch(url, { method: "HEAD", credentials: "omit", cache: "no-store", signal: c.signal, referrerPolicy: "no-referrer" });
      const length = Number(r.headers.get("content-length"));
      if (r.status === 200 && r.url.startsWith("https:") && Number.isSafeInteger(length) && length > 0 && !/text|json/i.test(r.headers.get("content-type") || "")) return length;
    } catch {
    } finally {
      clearTimeout(t);
      signal.removeEventListener("abort", cancel);
    }
  }
  function mp4Files(files) {
    return files.filter((f) => {
      try {
        const url = new URL(f.urls.http);
        return url.protocol === "https:" && !url.username && !url.password && !/\.(m3u8|mpd)(?:$|[?#])/i.test(url.href) && /\.mp4$/i.test(f.file || url.pathname);
      } catch {
        return false;
      }
    }).sort((a, b) => b.h - a.h);
  }
  function filename(title, u, f) {
    const clean2 = (s) => String(s).replace(/[^\p{L}\p{N} ._()-]/gu, " ").trim().slice(0, 55);
    const part2 = u.snumber ? "S" + u.snumber + "E" + u.number : "\u0427\u0430\u0441\u0442\u044C " + u.number;
    return [clean2(title) || "Frame", part2, clean2(f.quality || f.h + "p"), clean2(f.codec || "")].filter(Boolean).join(" - ") + ".mp4";
  }
  function fail2(message, retry = false) {
    throw Object.assign(new Error(message), { reason: message, retry });
  }
  function delay(ms, signal) {
    return new Promise((resolve, reject) => {
      const abort = () => {
        clearTimeout(timer2);
        reject(signal.reason);
      };
      const timer2 = setTimeout(() => {
        signal.removeEventListener("abort", abort);
        resolve();
      }, ms);
      if (signal.aborted) abort();
      else signal.addEventListener("abort", abort, { once: true });
    });
  }
  async function writeMP4(url, handle, signal, progress, refresh, wait = delay, blockSize = 16 * 1024 * 1024, control = {}) {
    var _a, _b, _c, _d;
    function stage(phase) {
      control.phase = phase;
      control.phaseSince = Date.now();
    }
    stage("disk");
    control.lastData = control.phaseSince;
    control.headerMs = null;
    const file = await handle.createWritable();
    let bytes = 0, total = 0, tag = "", tail = new Uint8Array(), attempts = 0, verified = false;
    const header = new Uint8Array(12), windowSize = 65536;
    function remember2(chunk) {
      if (chunk.length >= windowSize) tail = chunk.slice(-windowSize);
      else {
        const next = new Uint8Array(Math.min(windowSize, tail.length + chunk.length));
        next.set(tail.subarray(Math.max(0, tail.length + chunk.length - windowSize)));
        next.set(chunk, next.length - chunk.length);
        tail = next;
      }
    }
    let span = blockSize;
    const adaptive = blockSize === 16 * 1024 * 1024;
    const maxSpan = 32 * 1024 * 1024;
    const ahead = [];
    let bounded = true, lanes = adaptive ? 3 : 2, stalls = 0, healthy = 0, breaks = 0;
    async function reconnect() {
      discard();
      control.restart = false;
      attempts = stalls = healthy = breaks = 0;
      if (adaptive) {
        lanes = 1;
        span = 4 * 1024 * 1024;
      }
      if (refresh) {
        stage("refresh");
        progress(bytes, total, "\u041F\u0435\u0440\u0435\u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0430\u0435\u043C\u0441\u044F \xB7 \u043E\u0431\u043D\u043E\u0432\u043B\u044F\u0435\u043C \u0441\u0441\u044B\u043B\u043A\u0443");
        try {
          url = await refresh() || url;
        } catch {
        }
        signal.throwIfAborted();
      }
    }
    function bufferRange(body2, signal2) {
      const source = body2.getReader();
      return new ReadableStream({
        start(controller2) {
          signal2.addEventListener("abort", () => {
            source.cancel().catch(() => {
            });
            controller2.error(signal2.reason);
          }, { once: true });
        },
        async pull(controller2) {
          const { value, done } = await source.read();
          if (done) controller2.close();
          else controller2.enqueue(value);
        },
        cancel() {
          return source.cancel();
        }
      }, { highWaterMark: 8 * 1024 * 1024, size: (chunk) => chunk.byteLength });
    }
    function request3(offset, end, background = false) {
      const connection = new AbortController();
      const abort = () => connection.abort();
      const headers = end !== null || offset ? { Range: "bytes=" + offset + "-" + (end ?? "") } : {};
      const sent = Date.now();
      const result = fetch(url, { headers, signal: connection.signal, credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer" }).then((response) => {
        const stream2 = background && adaptive && response.status === 206 && response.body && !connection.signal.aborted ? bufferRange(response.body, connection.signal) : response.body;
        return { response, stream: stream2, headerMs: Date.now() - sent };
      }).catch((error2) => ({ error: error2 }));
      return { offset, end, abort, result, sent };
    }
    function discard() {
      for (const r of ahead.splice(0)) r.abort();
      control.lanes = 0;
    }
    async function receive() {
      var _a2, _b2, _c2, _d2, _e;
      signal.throwIfAborted();
      const offset = bytes - tail.length;
      if (ahead.length && ahead[0].offset !== offset) discard();
      const back = adaptive && bounded && total && bytes > 8 * 1048576 && !ahead.length && (stalls === 1 || stalls === 2) ? (stalls === 1 ? 2 : 8) * 1048576 : 0;
      const end = back ? Math.min(total, bytes + 1048576) - 1 : ((_a2 = ahead[0]) == null ? void 0 : _a2.end) ?? (bounded && total && stalls !== 2 ? Math.min(total, bytes + Math.ceil(span / 2 ** Math.min(3, attempts))) - 1 : null);
      const replay = control.replay && bytes > 0;
      control.replay = false;
      if (replay) discard();
      const current2 = replay ? request3(0, null) : ahead.shift() || request3(back ? bytes - back : offset, end);
      if (back) (_b2 = control.report) == null ? void 0 : _b2.call(control, "\u041F\u0440\u043E\u0432\u0435\u0440\u044F\u0435\u043C \u0443\u0447\u0430\u0441\u0442\u043E\u043A \u0441 " + ((bytes - back) / 1048576).toFixed(1) + " \u041C\u0411 \xB7 \u043F\u0435\u0440\u0435\u043A\u0440\u044B\u0442\u0438\u0435 " + back / 1048576 + " \u041C\u0411");
      control.lanes = 1 + ahead.length;
      const abort = () => {
        current2.abort();
        discard();
      };
      control.reconnect = abort;
      signal.addEventListener("abort", abort, { once: true });
      const replayTarget = bytes;
      let replayCursor;
      let reader, timer2, phase = "network";
      let timedOut = false;
      const arm = () => {
        clearTimeout(timer2);
        const headers = control.phase === "headers";
        const budget = stalls === 1 ? 35e3 : 18e3;
        const ms = headers ? Math.max(3e3, budget - (Date.now() - current2.sent)) : budget;
        timer2 = setTimeout(() => {
          timedOut = true;
          abort();
        }, ms);
      };
      try {
        let prefetch = function() {
          if (!partial || attempts || !verified || control.hold || signal.aborted || expected !== end + 1) return;
          let start3 = ahead.length ? ahead[ahead.length - 1].end + 1 : expected;
          while (ahead.length < lanes - 1 && start3 < total) {
            const next = adaptive ? Math.min(maxSpan, span * 2 ** (ahead.length + 1)) : span;
            const stop2 = Math.min(total, start3 + next);
            ahead.push(request3(Math.max(0, start3 - windowSize), stop2 - 1, true));
            start3 = stop2;
          }
          control.lanes = 1 + ahead.length;
        };
        stage("headers");
        arm();
        control.headerMs = null;
        const { response: r, stream: stream2, error: error2, headerMs } = await current2.result;
        control.headerMs = headerMs ?? null;
        if (error2) throw error2;
        signal.throwIfAborted();
        clearTimeout(timer2);
        if (current2.end !== null && [400, 416].includes(r.status)) {
          bounded = false;
          fail2("\u0421\u0435\u0440\u0432\u0435\u0440 \u043E\u0442\u043A\u043B\u043E\u043D\u0438\u043B \u0434\u0438\u0430\u043F\u0430\u0437\u043E\u043D.", true);
        }
        if (![200, 206].includes(r.status)) fail2("\u0421\u0435\u0440\u0432\u0435\u0440 \u0432\u0438\u0434\u0435\u043E \u0432\u0435\u0440\u043D\u0443\u043B HTTP " + r.status + ".", [401, 403, 408, 410, 429].includes(r.status) || r.status >= 500);
        if (current2.offset > 0 && bytes > 8 * 1048576 && r.status === 200) fail2("\u0421\u0435\u0440\u0432\u0435\u0440 \u043F\u0440\u043E\u0438\u0433\u043D\u043E\u0440\u0438\u0440\u043E\u0432\u0430\u043B \u0434\u0438\u0430\u043F\u0430\u0437\u043E\u043D. \u041F\u043E\u0432\u0442\u043E\u0440 \u0432\u0441\u0435\u0433\u043E \u0444\u0430\u0439\u043B\u0430 \u043F\u0440\u043E\u043F\u0443\u0449\u0435\u043D.", true);
        if (!r.body || !r.url.startsWith("https:")) fail2("\u041D\u0435 \u043F\u043E\u043B\u0443\u0447\u0435\u043D \u0437\u0430\u0449\u0438\u0449\u0451\u043D\u043D\u044B\u0439 \u0432\u0438\u0434\u0435\u043E\u043F\u043E\u0442\u043E\u043A.");
        if (/text\/html|json|mpegurl/i.test(r.headers.get("content-type") || "")) fail2("\u0412\u043C\u0435\u0441\u0442\u043E MP4 \u0441\u0435\u0440\u0432\u0435\u0440 \u0432\u0435\u0440\u043D\u0443\u043B \u0434\u0440\u0443\u0433\u043E\u0439 \u0444\u043E\u0440\u043C\u0430\u0442.");
        const node = (_c2 = new URL(r.url).hostname.match(/\.(ams|msk)-static-\d+\.cdntogo\.net$/i)) == null ? void 0 : _c2[1];
        (_d2 = control.report) == null ? void 0 : _d2.call(control, "HTTP " + r.status + " \xB7 " + headerMs + " \u043C\u0441 \u0434\u043E \u043E\u0442\u0432\u0435\u0442\u0430" + (node ? " \xB7 \u0443\u0437\u0435\u043B " + node.toUpperCase() : ""));
        const range2 = r.headers.get("content-range");
        const parsed = range2 == null ? void 0 : range2.match(/^bytes (\d+)-(\d+)\/(\d+)$/i);
        const len = Number(r.headers.get("content-length")) || 0;
        const start2 = r.status === 206 ? current2.offset : 0;
        if (r.status === 206 && range2 && (!parsed || +parsed[1] !== start2 || +parsed[2] < start2 || +parsed[2] >= +parsed[3] || len && +parsed[2] + 1 - start2 !== len)) fail2("\u0421\u0435\u0440\u0432\u0435\u0440 \u043F\u0440\u0438\u0441\u043B\u0430\u043B \u043D\u0435\u0432\u0435\u0440\u043D\u044B\u0439 \u0434\u0438\u0430\u043F\u0430\u0437\u043E\u043D \u0444\u0430\u0439\u043B\u0430.");
        const partial = r.status === 206 && current2.end !== null;
        const size3 = parsed ? +parsed[3] : partial ? total : len ? len + start2 : 0;
        if (partial && len && len > total - start2) fail2("\u0421\u0435\u0440\u0432\u0435\u0440 \u043F\u0440\u0438\u0441\u043B\u0430\u043B \u043B\u0438\u0448\u043D\u0438\u0435 \u0434\u0430\u043D\u043D\u044B\u0435.");
        const expected = parsed ? +parsed[2] + 1 : partial ? end + 1 : size3;
        const etag = r.headers.get("etag");
        if (total && size3 && size3 !== total || etag && tag && etag !== tag) fail2("\u0412\u0435\u0440\u0441\u0438\u044F \u0444\u0430\u0439\u043B\u0430 \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0430\u0441\u044C. \u0412\u044B\u0431\u0435\u0440\u0438 \u043A\u0430\u0447\u0435\u0441\u0442\u0432\u043E \u0437\u0430\u043D\u043E\u0432\u043E.");
        total = total || size3;
        tag = tag || etag;
        if (bytes && !total) fail2("\u0421\u0435\u0440\u0432\u0435\u0440 \u043D\u0435 \u0441\u043E\u043E\u0431\u0449\u0438\u043B \u0440\u0430\u0437\u043C\u0435\u0440 \u0444\u0430\u0439\u043B\u0430 \u0434\u043B\u044F \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0438 \u0434\u043E\u043A\u0430\u0447\u043A\u0438.");
        let cursor = start2;
        const resume = bytes;
        let reportAt = 0;
        if (resume && start2 === 0) progress(bytes, total, "\u0421\u0432\u0435\u0440\u044F\u0435\u043C \u0443\u0436\u0435 \u0437\u0430\u0433\u0440\u0443\u0436\u0435\u043D\u043D\u0443\u044E \u0447\u0430\u0441\u0442\u044C\u2026");
        if (partial) progress(bytes, total, "\u0421\u0435\u0440\u0432\u0435\u0440 \u043F\u0440\u0438\u043D\u044F\u043B \u0434\u0438\u0430\u043F\u0430\u0437\u043E\u043D \xB7 HTTP 206");
        if (resume && start2 > 0) progress(bytes, total, "\u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0430\u0435\u043C \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0443");
        reader = stream2.getReader();
        if (adaptive) prefetch();
        for (; ; ) {
          stage("read");
          arm();
          const { done, value } = await reader.read();
          clearTimeout(timer2);
          signal.throwIfAborted();
          if (done) break;
          if (value.length) control.lastData = Date.now();
          let pos = 0;
          if (cursor < resume) {
            pos = Math.min(value.length, resume - cursor);
            if (start2 === 0 && Date.now() >= reportAt) {
              reportAt = Date.now() + 500;
              progress(bytes, total, "\u041F\u043E\u0432\u0442\u043E\u0440\u043D\u043E \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u043E " + ((cursor + pos) / 1048576).toFixed(1) + " \u0438\u0437 " + (resume / 1048576).toFixed(1) + " \u041C\u0411");
            }
            for (let i = Math.max(0, offset - cursor); i < pos; i++) {
              if (value[i] !== tail[cursor + i - offset]) fail2("\u0427\u0430\u0441\u0442\u0438 \u0432\u0438\u0434\u0435\u043E \u043D\u0435 \u0441\u043E\u0432\u043F\u0430\u043B\u0438. \u0417\u0430\u043F\u0438\u0441\u044C \u043E\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u0430.");
            }
          }
          cursor += value.length;
          if (replay) replayCursor = cursor;
          if (pos === value.length) continue;
          const chunk = value.subarray(pos);
          if (!verified) {
            header.set(chunk.subarray(0, 12 - bytes), bytes);
            if (bytes + chunk.length >= 12) {
              if (String.fromCharCode(...header.slice(4, 8)) !== "ftyp") fail2("\u041E\u0442\u0432\u0435\u0442 \u0441\u0435\u0440\u0432\u0435\u0440\u0430 \u043D\u0435 \u043F\u043E\u0445\u043E\u0436 \u043D\u0430 MP4.");
              verified = true;
            }
          }
          if (partial && cursor > end + 1) fail2("\u0421\u0435\u0440\u0432\u0435\u0440 \u043F\u0440\u0435\u0432\u044B\u0441\u0438\u043B \u0437\u0430\u043F\u0440\u043E\u0448\u0435\u043D\u043D\u044B\u0439 \u0434\u0438\u0430\u043F\u0430\u0437\u043E\u043D.");
          if (total && bytes + chunk.length > total) fail2("\u0420\u0430\u0437\u043C\u0435\u0440 \u0444\u0430\u0439\u043B\u0430 \u043E\u0442\u043B\u0438\u0447\u0430\u0435\u0442\u0441\u044F \u043E\u0442 \u043E\u0436\u0438\u0434\u0430\u0435\u043C\u043E\u0433\u043E.");
          if (adaptive) prefetch();
          phase = "disk";
          stage("disk");
          await file.write(chunk, total, tag);
          remember2(chunk);
          bytes += chunk.length;
          signal.throwIfAborted();
          if (control.hold && (!total || bytes < total)) fail2("\u041F\u0430\u0443\u0437\u0430", true);
          if (!adaptive) prefetch();
          progress(bytes, total, "");
          phase = "network";
        }
        if (!verified || bytes === resume || expected && bytes < expected) fail2("\u0421\u0435\u0440\u0432\u0435\u0440 \u043F\u0440\u0435\u0440\u0432\u0430\u043B \u043F\u0435\u0440\u0435\u0434\u0430\u0447\u0443.", true);
      } catch (e) {
        discard();
        if (replay && typeof replayCursor === "number" && bytes === replayTarget && !signal.aborted && !control.hold && !control.restart)
          (_e = control.report) == null ? void 0 : _e.call(control, "\u041F\u043E\u0432\u0442\u043E\u0440\u043D\u043E \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u043E " + (replayCursor / 1048576).toFixed(1) + " \u0438\u0437 " + (replayTarget / 1048576).toFixed(1) + " \u041C\u0411");
        if (signal.aborted || e.reason || phase === "disk") throw e;
        if (total && bytes === total && verified) return;
        if (timedOut) fail2("\u0421\u0435\u0440\u0432\u0435\u0440 \u0432\u0438\u0434\u0435\u043E \u043D\u0435 \u043F\u0440\u0438\u0441\u043B\u0430\u043B \u0434\u0430\u043D\u043D\u044B\u0435.", true);
        fail2(bytes ? "\u0421\u043E\u0435\u0434\u0438\u043D\u0435\u043D\u0438\u0435 \u0441 \u0432\u0438\u0434\u0435\u043E\u0441\u0435\u0440\u0432\u0435\u0440\u043E\u043C \u043F\u0440\u0435\u0440\u0432\u0430\u043B\u043E\u0441\u044C." : "\u0411\u0440\u0430\u0443\u0437\u0435\u0440 \u043D\u0435 \u043F\u043E\u043B\u0443\u0447\u0438\u043B \u0444\u0430\u0439\u043B. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u0441\u0435\u0442\u044C \u0438\u043B\u0438 \u043E\u0442\u043A\u0440\u043E\u0439 \u043F\u0440\u044F\u043C\u0443\u044E \u0441\u0441\u044B\u043B\u043A\u0443.", true);
      } finally {
        control.reconnect = null;
        clearTimeout(timer2);
        signal.removeEventListener("abort", abort);
        current2.abort();
        reader == null ? void 0 : reader.cancel().catch(() => {
        });
      }
    }
    try {
      signal.throwIfAborted();
      const checkpoint = await ((_a = file.restore) == null ? void 0 : _a.call(file));
      if (checkpoint) {
        ;
        ({ bytes, total, tail, tag } = checkpoint);
        verified = bytes >= 12;
        if (!verified) header.set(tail);
      }
      stage("size");
      progress(bytes, total, "\u041F\u0440\u043E\u0432\u0435\u0440\u044F\u0435\u043C \u0440\u0430\u0437\u043C\u0435\u0440 \u0444\u0430\u0439\u043B\u0430");
      const measured = await mp4Size(url, signal);
      signal.throwIfAborted();
      if (total && measured && total !== measured) fail2("\u0420\u0430\u0437\u043C\u0435\u0440 \u0444\u0430\u0439\u043B\u0430 \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0441\u044F. \u0423\u0434\u0430\u043B\u0438 \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0443 \u0438 \u043D\u0430\u0447\u043D\u0438 \u0437\u0430\u043D\u043E\u0432\u043E.");
      total = total || measured || 0;
      while (!verified || bytes !== total) {
        signal.throwIfAborted();
        if (control.hold) {
          discard();
          control.hold = false;
          stage("disk");
          await ((_b = file.flush) == null ? void 0 : _b.call(file));
          signal.throwIfAborted();
          stage("paused");
          await control.pause("");
          signal.throwIfAborted();
          control.restart = true;
        }
        if (control.restart) await reconnect();
        if (control.hold) continue;
        const before = bytes;
        try {
          await receive();
          if (!total || bytes === total) break;
          stalls = breaks = 0;
          if (adaptive && lanes < 3 && ++healthy >= 2) {
            lanes++;
            healthy = 0;
          }
          if (adaptive && !attempts && bytes > before) span = Math.min(maxSpan, span * 2);
          attempts = 0;
          progress(bytes, total, "\u0417\u0430\u043F\u0440\u0430\u0448\u0438\u0432\u0430\u0435\u043C \u0441\u043B\u0435\u0434\u0443\u044E\u0449\u0443\u044E \u0447\u0430\u0441\u0442\u044C");
        } catch (e) {
          if (signal.aborted || !e.retry) throw e;
          if (control.hold && (!total || bytes < total)) continue;
          if (control.restart) continue;
          (_c = control.report) == null ? void 0 : _c.call(control, e.reason + " \xB7 " + (control.phase === "headers" ? "\u043E\u0436\u0438\u0434\u0430\u043D\u0438\u0435 \u043E\u0442\u0432\u0435\u0442\u0430" : "\u043F\u0440\u0438\u0451\u043C \u0434\u0430\u043D\u043D\u044B\u0445"));
          breaks++;
          healthy = 0;
          stalls = bytes === before ? stalls + 1 : 0;
          if (adaptive) {
            lanes = Math.max(1, lanes - 1);
            span = Math.max(2 ** 21, span / 2);
          }
          if (bytes - before >= 1048576) attempts = 0;
          if (++attempts > 5 || stalls >= 3 && bytes > 0 && control.pause && refresh) {
            if (stalls >= 3 && bytes > 0) e.reason = "\u0422\u0440\u0438 \u043F\u043E\u043F\u044B\u0442\u043A\u0438 \u0431\u0435\u0437 \u043D\u043E\u0432\u044B\u0445 \u0434\u0430\u043D\u043D\u044B\u0445. \u041F\u043E\u043F\u0440\u043E\u0431\u0443\u0439 \u0432\u043E\u0437\u043E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0443.";
            if (!control.pause) throw e;
            stage("disk");
            await ((_d = file.flush) == null ? void 0 : _d.call(file));
            signal.throwIfAborted();
            stage("paused");
            await control.pause(e.reason);
            signal.throwIfAborted();
            control.restart = true;
            continue;
          }
          if (attempts === 4) bounded = false;
          stage("retry");
          progress(bytes, total, e.reason + " \u041F\u043E\u0432\u0442\u043E\u0440 " + attempts + "/5");
          const sleep = new AbortController();
          const wake = () => sleep.abort();
          control.reconnect = wake;
          signal.addEventListener("abort", wake, { once: true });
          try {
            await wait(1e3 * 2 ** (attempts - 1), sleep.signal);
          } catch (err) {
            if (!sleep.signal.aborted) throw err;
          } finally {
            control.reconnect = null;
            signal.removeEventListener("abort", wake);
          }
          signal.throwIfAborted();
          if (control.restart || control.hold) continue;
          const rotate = breaks >= 2;
          if (refresh) {
            stage("refresh");
            progress(bytes, total, "\u041E\u0431\u043D\u043E\u0432\u043B\u044F\u0435\u043C \u0441\u0441\u044B\u043B\u043A\u0443 \xB7 " + attempts + "/5");
            try {
              url = await refresh(rotate) || url;
            } catch {
            }
          }
          progress(bytes, total, "\u0416\u0434\u0451\u043C \u043E\u0442\u0432\u0435\u0442 \u0441\u0435\u0440\u0432\u0435\u0440\u0430 \xB7 " + attempts + "/5");
        }
      }
      signal.throwIfAborted();
      stage("close");
      await file.close();
      stage("done");
    } catch (e) {
      await file.abort().catch(() => {
      });
      throw e;
    } finally {
      discard();
    }
  }
  async function inspectSize(url, signal) {
    var _a, _b;
    const size3 = await mp4Size(url, signal);
    if (size3 || signal.aborted) return size3;
    const c = new AbortController(), cancel = () => c.abort();
    const timer2 = setTimeout(cancel, 7e3);
    signal.addEventListener("abort", cancel, { once: true });
    try {
      const r = await fetch(url, { headers: { Range: "bytes=0-0" }, credentials: "omit", cache: "no-store", signal: c.signal, referrerPolicy: "no-referrer" });
      if (!r.url.startsWith("https:") || /text|json|mpegurl/i.test(r.headers.get("content-type") || "")) return;
      const n = Number(r.status === 206 ? (_b = (_a = r.headers.get("content-range")) == null ? void 0 : _a.match(/^bytes 0-0\/(\d+)$/i)) == null ? void 0 : _b[1] : r.status === 200 ? r.headers.get("content-length") : 0);
      if (Number.isSafeInteger(n) && n > 0) return n;
    } catch {
    } finally {
      cancel();
      clearTimeout(timer2);
      signal.removeEventListener("abort", cancel);
    }
  }

  // trip.js
  var gb = 1024 ** 3;
  var size2 = (n) => n < gb ? Math.ceil(n / 1048576) + " \u041C\u0411" : (n / gb).toFixed(2) + " \u0413\u0411";
  var time = (n) => {
    const m = Math.ceil(n / 60);
    return (m >= 60 ? Math.floor(m / 60) + " \u0447 " : "") + m % 60 + " \u043C\u0438\u043D";
  };
  var resolution = (f) => Math.max(f.h || 0, parseInt(f.quality) || 0, /4k|uhd/i.test(f.quality) || f.w >= 3800 ? 2160 : 0);
  function remaining(x, d) {
    if (x.finished && !d.seasons.length) return [];
    const units = d.seasons.length ? d.seasons.flatMap((s) => s.episodes.map((u) => ({ ...u, snumber: s.number }))) : d.videos;
    const start2 = Math.max(0, units.findIndex((u) => u.id === x.resume));
    return units.slice(start2).flatMap((u) => {
      const offset = u.id === x.resume ? x.time || 0 : u.watching.time;
      if (!u.id || !u.duration || u.watching.status === 1 || offset >= u.duration - 3) return [];
      return [{ u, offset, seconds: u.duration - offset }];
    });
  }
  function trip(el, { sources: sources2, detail: detail2, links, voiceKey: voiceKey2, voicePref: voicePref2, voiceLabel, enqueue, sync: sync2, live: live2, account: account2 }) {
    el.innerHTML = `<details><summary><span class="jet" aria-hidden="true">\u2708</span><span>\u0412 \u0434\u043E\u0440\u043E\u0433\u0443<small>\u041F\u043E\u0434\u0431\u043E\u0440\u043A\u0430 \u043F\u043E \u0432\u0440\u0435\u043C\u0435\u043D\u0438 \u0438 \u043E\u0431\u044A\u0451\u043C\u0443 \u043F\u0430\u043C\u044F\u0442\u0438</small></span></summary>
 <div class="tripBody">
 <form><label>\u041F\u043E\u0435\u0437\u0434\u043A\u0430, \u0447<input required type="number" min="0.5" max="48" step="0.5" name="hours" value="3"></label>
 <label>\u041B\u0438\u043C\u0438\u0442, \u0413\u0411<input required type="number" min="0.1" max="500" step="0.1" name="space" value="5"></label>
 <label>\u041A\u0430\u0447\u0435\u0441\u0442\u0432\u043E \u0434\u043E<select name="height"><option>480p</option><option>720p</option><option selected>1080p</option><option>2160p</option></select></label>
 <label>\u041E\u0437\u0432\u0443\u0447\u043A\u0430<select name="voice"><option value="pref">\u041B\u044E\u0431\u0438\u043C\u0430\u044F</option><option value="ru">\u0420\u0443\u0441\u0441\u043A\u0430\u044F</option><option value="en">\u0410\u043D\u0433\u043B\u0438\u0439\u0441\u043A\u0430\u044F</option><option value="any">\u041B\u044E\u0431\u0430\u044F</option></select></label>
 <label>\u0427\u0442\u043E \u0441\u043C\u043E\u0442\u0440\u0435\u0442\u044C<select name="kind"><option value="">\u0412\u0441\u0451</option><option value="serial">\u0421\u0435\u0440\u0438\u0430\u043B\u044B</option><option value="movie">\u0424\u0438\u043B\u044C\u043C\u044B</option></select></label>
 <button class="primary">\u041F\u043E\u0434\u043E\u0431\u0440\u0430\u0442\u044C</button></form>
 <p class="tripNote">\u0418\u0437 \u0438\u0441\u0442\u043E\u0440\u0438\u0438, \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0433\u043E \u0438 \u043F\u043E\u043F\u0443\u043B\u044F\u0440\u043D\u044B\u0445 \u0444\u0438\u043B\u044C\u043C\u043E\u0432. \xAB\u041B\u044E\u0431\u0438\u043C\u0430\u044F\xBB \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0435\u0442 \u043E\u0437\u0432\u0443\u0447\u043A\u0443 \u0438\u0437 \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0438, \u043F\u043E \u0443\u043C\u043E\u043B\u0447\u0430\u043D\u0438\u044E \u0440\u0443\u0441\u0441\u043A\u0443\u044E.</p>
 <div class="tripChoices"></div><div class="tripSummary" aria-live="polite"></div>
 <button class="primary tripStart" hidden>\u0421\u043A\u0430\u0447\u0430\u0442\u044C \u0432 Frame</button>
 <div class="tripCheck"></div></div></details>`;
    const $2 = (s) => el.querySelector(s), form = $2("form"), submit = $2("form button"), list3 = $2(".tripChoices"), summary2 = $2(".tripSummary"), start2 = $2(".tripStart");
    const note = $2(".tripNote");
    let cancel;
    const reset = () => {
      cancel == null ? void 0 : cancel.abort();
      start2.hidden = true;
      list3.replaceChildren();
      summary2.textContent = "";
      submit.disabled = false;
    };
    form.oninput = reset;
    if (!live2) submit.textContent = "\u0412\u043E\u0439\u0442\u0438 \u0434\u043B\u044F \u043F\u043E\u0434\u0431\u043E\u0440\u0430";
    form.onsubmit = async (e) => {
      var _a, _b;
      e.preventDefault();
      if (!live2) return account2();
      reset();
      if (!navigator.onLine) {
        summary2.textContent = "\u0414\u043B\u044F \u043F\u043E\u0434\u0431\u043E\u0440\u0430 \u043D\u0443\u0436\u043D\u0430 \u0441\u0435\u0442\u044C. \u0421\u043A\u0430\u0447\u0430\u043D\u043D\u043E\u0435 \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E \u043D\u0438\u0436\u0435.";
        return;
      }
      cancel = new AbortController();
      const { signal } = cancel, stale = () => signal.aborted || !el.isConnected;
      const p = Object.fromEntries(new FormData(form)), target = +p.hours * 3600;
      submit.disabled = true;
      summary2.textContent = "\u041F\u0440\u043E\u0432\u0435\u0440\u044F\u0435\u043C \u0438\u0441\u0442\u043E\u0440\u0438\u044E \u0438 \u0441\u0432\u043E\u0431\u043E\u0434\u043D\u043E\u0435 \u043C\u0435\u0441\u0442\u043E\u2026";
      try {
        const [items2, records, quota] = await Promise.all([sources2(), list(), (_b = (_a = navigator.storage) == null ? void 0 : _a.estimate) == null ? void 0 : _b.call(_a).catch(() => null)]);
        if (stale()) return;
        const reserved = records.filter((r) => !r.done).reduce((n, r) => n + Math.max(0, r.total - r.bytes), 0);
        const free = (quota == null ? void 0 : quota.quota) ? Math.max(0, quota.quota - quota.usage - reserved) : Infinity;
        const limit = Math.min(+p.space * gb, free);
        const occupied = new Set(records.map((r) => r.mid));
        const plan2 = [];
        let seconds3 = 0, bytes = 0, failed = 0, checks = 0;
        const seen = /* @__PURE__ */ new Set();
        const candidates = items2.filter((x) => x.id && !seen.has(x.id) && seen.add(x.id) && (!p.kind || x.type === p.kind)).slice(0, 12);
        for (const x of candidates) {
          if (stale()) return;
          if (checks >= 28 || seconds3 >= target) break;
          summary2.textContent = "\u041F\u043E\u0434\u0431\u0438\u0440\u0430\u0435\u043C \xB7 " + x.title;
          try {
            const d = await detail2(x.id);
            for (const { u, offset, seconds: duration } of remaining(x, d)) {
              if (stale()) return;
              if (occupied.has(u.id)) continue;
              if (checks >= 28 || seconds3 >= target) break;
              const voices = u.audios.map((v, index) => ({ index, count: u.audios.length, label: voiceLabel(v, index), lang: v.lang, key: voiceKey2(v) }));
              const pref2 = voicePref2(x.id);
              let audio = p.voice === "pref" && pref2 ? voices.find((v) => v.key === pref2) : voices.find((v) => p.voice === "any" || (p.voice === "en" ? /^(en|eng)$/i : /^(ru|rus)$/i).test(v.lang));
              if (!audio && p.voice !== "any" && (p.voice !== "pref" || voices.length)) {
                failed++;
                break;
              }
              checks++;
              const files = mp4Files(await links(u.id, signal)).filter((f) => resolution(f) > 0 && resolution(f) <= parseInt(p.height)).sort((a, b) => resolution(b) - resolution(a));
              let chosen2;
              for (const f of files.slice(0, 5)) {
                if (stale()) return;
                const url = f.urls.http;
                const total = await inspectSize(url, signal);
                if (!total || total > limit) continue;
                const record = { key: [x.id, u.id, f.quality, f.codec, f.h].join("/"), name: filename(d.title, u, f), mid: u.id, quality: f.quality, codec: f.codec, h: f.h, w: f.w, created: Date.now(), bytes: 0, total, done: false, sync: sync2(d, u), audio, trip: true, offset };
                chosen2 = { record, url, voices, duration, checked: seconds3 < target && bytes + total <= limit, label: d.title + (u.snumber ? " \xB7 S" + u.snumber + " E" + u.number : ""), quality: resolution(f) + "p" };
                if (total <= limit - bytes || seconds3 >= target) break;
              }
              if (!chosen2) {
                failed++;
                break;
              }
              plan2.push(chosen2);
              occupied.add(u.id);
              if (!chosen2.checked) break;
              seconds3 += duration;
              bytes += chosen2.record.total;
              if (seconds3 >= target) break;
            }
          } catch {
            failed++;
          }
        }
        if (stale()) return;
        note.textContent = "\u041B\u0438\u043C\u0438\u0442 " + size2(limit) + (Number.isFinite(free) ? " \xB7 \u0414\u043E\u0441\u0442\u0443\u043F\u043D\u043E \u0432 \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0435 " + size2(free) : "") + (failed ? " \xB7 \u041F\u0440\u043E\u043F\u0443\u0449\u0435\u043D\u043E \u0432\u0430\u0440\u0438\u0430\u043D\u0442\u043E\u0432 \u0431\u0435\u0437 \u043F\u043E\u0434\u0445\u043E\u0434\u044F\u0449\u0438\u0445 \u0444\u0430\u0439\u043B\u043E\u0432, \u043E\u0437\u0432\u0443\u0447\u043A\u0438 \u0438\u043B\u0438 \u0440\u0430\u0437\u043C\u0435\u0440\u0430: " + failed : "");
        if (!plan2.length) {
          summary2.textContent = "\u041D\u0435\u0442 \u043F\u043E\u0434\u0445\u043E\u0434\u044F\u0449\u0438\u0445 \u043D\u043E\u0432\u044B\u0445 \u0432\u0438\u0434\u0435\u043E. \u0418\u0437\u043C\u0435\u043D\u0438 \u043B\u0438\u043C\u0438\u0442 \u0438\u043B\u0438 \u043E\u0437\u0432\u0443\u0447\u043A\u0443, \u0434\u043E\u0431\u0430\u0432\u044C \u0444\u0438\u043B\u044C\u043C\u044B \u0432 \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0435.";
          return;
        }
        const chosen = () => plan2.filter((o) => o.checked);
        const refresh = () => {
          const set2 = chosen(), duration = set2.reduce((n, o) => n + o.duration, 0), total = set2.reduce((n, o) => n + o.record.total, 0);
          summary2.textContent = time(duration) + " \u0438\u0437 " + time(target) + " \xB7 " + size2(total) + (total > limit ? " \xB7 \u041F\u0440\u0435\u0432\u044B\u0448\u0435\u043D \u043B\u0438\u043C\u0438\u0442" : duration < target ? " \xB7 \u0414\u043E \u043A\u043E\u043D\u0446\u0430 \u043F\u043E\u0435\u0437\u0434\u043A\u0438 " + time(target - duration) : "");
          start2.hidden = false;
          start2.disabled = !set2.length || total > limit;
          start2.textContent = "\u0421\u043A\u0430\u0447\u0430\u0442\u044C \u0432 Frame \xB7 " + set2.length;
        };
        for (const o of plan2) {
          const row2 = document.createElement("div");
          row2.innerHTML = '<label><input type="checkbox"><span><strong></strong><small></small></span></label><select aria-label="\u041E\u0437\u0432\u0443\u0447\u043A\u0430"></select>';
          row2.querySelector("strong").textContent = o.label;
          row2.querySelector("small").textContent = [time(o.duration), o.quality, o.record.codec, size2(o.record.total)].filter(Boolean).join(" \xB7 ");
          const input = row2.querySelector("input"), select = row2.querySelector("select");
          input.checked = o.checked;
          input.onchange = () => {
            o.checked = input.checked;
            refresh();
          };
          for (const v of o.voices) select.add(new Option(v.label, String(v.index), false, v === o.record.audio));
          if (!o.voices.length) select.replaceWith("\u041A\u0430\u043A \u0432 \u0444\u0430\u0439\u043B\u0435");
          select.onchange = () => o.record.audio = o.voices[+select.value];
          list3.append(row2);
        }
        refresh();
        start2.onclick = async () => {
          start2.disabled = true;
          submit.disabled = true;
          const queue = chosen();
          try {
            await enqueue(queue);
            if (stale()) return;
            list3.replaceChildren();
            start2.hidden = true;
            summary2.textContent = "\u0414\u043E\u0431\u0430\u0432\u043B\u0435\u043D\u043E \u0432 \xAB\u041C\u043E\u0451 \u2192 \u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0438\xBB \xB7 " + queue.length;
          } catch {
            summary2.textContent = "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0434\u043E\u0431\u0430\u0432\u0438\u0442\u044C. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u043E\u0447\u0435\u0440\u0435\u0434\u044C \u0438 \u043F\u043E\u0434\u0431\u0435\u0440\u0438 \u0437\u0430\u043D\u043E\u0432\u043E.";
          } finally {
            submit.disabled = false;
          }
        };
      } catch {
        if (!stale()) summary2.textContent = "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0432\u0435\u0440\u0438\u0442\u044C \u043F\u043E\u0434\u0431\u043E\u0440\u043A\u0443. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u0441\u0435\u0442\u044C \u0438 \u0434\u043E\u0441\u0442\u0443\u043F \u043A \u043F\u0430\u043C\u044F\u0442\u0438.";
      } finally {
        if (!stale()) submit.disabled = false;
      }
    };
    mountCheck($2(".tripCheck"));
  }

  // api.js
  var origin = "https://api.service-kp.com";
  var error = (code, status = 0) => Object.assign(new Error(code), { code, status });
  var cancelled = () => new DOMException("Cancelled", "AbortError");
  var valid2 = (s) => typeof s === "string" && !!s.trim();
  var seconds2 = (n, fallback) => Number(n) > 0 && Number(n) < 2147483 ? Number(n) : fallback;
  function delay2(ms, signal) {
    return new Promise((resolve, reject) => {
      if (signal == null ? void 0 : signal.aborted) return reject(cancelled());
      const abort = () => {
        clearTimeout(id);
        reject(cancelled());
      };
      const id = setTimeout(() => {
        signal == null ? void 0 : signal.removeEventListener("abort", abort);
        resolve();
      }, ms);
      signal == null ? void 0 : signal.addEventListener("abort", abort, { once: true });
    });
  }
  async function request2(path, params, signal, method = "GET", form, relay) {
    var _a, _b;
    if (signal == null ? void 0 : signal.aborted) throw cancelled();
    const controller2 = new AbortController();
    const abort = () => controller2.abort();
    const timer2 = setTimeout(abort, 18e3);
    signal == null ? void 0 : signal.addEventListener("abort", abort, { once: true });
    try {
      let r, data;
      try {
        const common = { signal: controller2.signal, cache: "no-store", credentials: "omit", redirect: "error", referrerPolicy: "no-referrer" };
        const address = relay == null ? void 0 : relay();
        if (address) {
          const strings = (values) => Object.fromEntries(new URLSearchParams(values));
          r = await fetch(address + "/api/kinopub", {
            ...common,
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ path, method, params: strings(params), form: form ? strings(form) : void 0 })
          });
        } else r = await fetch(origin + path + "?" + new URLSearchParams(params), {
          ...common,
          method,
          body: form ? new URLSearchParams(form) : void 0
        });
        data = await r.json().catch(() => null);
      } catch {
        throw error("network");
      }
      if (signal == null ? void 0 : signal.aborted) throw cancelled();
      if (controller2.signal.aborted) throw error("network");
      const status = r.ok && Number(data == null ? void 0 : data.status) >= 400 ? Number(data.status) : r.status;
      if (!r.ok || status >= 400 || (data == null ? void 0 : data.error)) {
        const known2 = ["incorrect_client_credentials", "authorization_pending", "slow_down", "invalid_grant", "invalid_client", "access_denied", "expired_token", "authorization_expired", "code_expired", "invalid_token"];
        throw error(known2.includes(data == null ? void 0 : data.error) ? data.error : "http_" + status, status);
      }
      if (path === "/v1/watching/marktime") {
        if (data === false || (data == null ? void 0 : data.success) === false) throw error("progress_rejected");
        if (r.status === 204 || r.status === 205 || data === true || data === 200 || data === "200" || Number(data == null ? void 0 : data.status) === 200 || (data == null ? void 0 : data.success) === true) return { status: 200 };
        const { id, season, video: video2, time: time2, access_token } = params;
        const result = await request2("/v1/watching", { id, video: video2, access_token, ...season ? { season } : {} }, controller2.signal, "GET", void 0, relay);
        const item = result.item || result;
        const rows = season && Array.isArray(item.seasons) ? (_a = item.seasons.find((s) => Number(s == null ? void 0 : s.number) === Number(season))) == null ? void 0 : _a.episodes : !season && item.videos;
        const unit = Array.isArray(rows) && rows.find((u) => Number(u == null ? void 0 : u.number) === Number(video2));
        if (Number(item.id) !== Number(id) || !unit || Number(((_b = unit.watching) == null ? void 0 : _b.time) ?? unit.time) !== Number(time2)) throw error("progress_unconfirmed");
        return { status: 200 };
      }
      if (!data || typeof data !== "object") throw error("bad_response");
      return data;
    } finally {
      clearTimeout(timer2);
      signal == null ? void 0 : signal.removeEventListener("abort", abort);
      if (signal == null ? void 0 : signal.aborted) throw cancelled();
    }
  }
  var KinoAPI = class {
    #pair;
    #relay;
    #storage;
    #key;
    #client;
    #refreshing;
    #epoch = 0;
    constructor({ clientId, clientSecret, storage: storage2, relay } = {}) {
      var _a;
      this.#relay = relay;
      this.#client = { client_id: clientId, client_secret: clientSecret };
      this.#key = "frame.kp.session.v1." + (clientId || "");
      try {
        this.#storage = storage2 === void 0 ? window.localStorage : storage2;
        const saved2 = JSON.parse(((_a = this.#storage) == null ? void 0 : _a.getItem(this.#key)) || "null");
        if (valid2(saved2 == null ? void 0 : saved2.access_token) && valid2(saved2.refresh_token) && Number.isFinite(saved2.until)) this.#pair = saved2;
      } catch {
      }
    }
    #oauth(grant_type, fields, signal) {
      if (!valid2(this.#client.client_id) || !valid2(this.#client.client_secret)) throw error("client_required");
      return request2(
        grant_type === "refresh_token" ? "/oauth2/token" : "/oauth2/device",
        { grant_type, ...this.#client, ...fields },
        signal,
        "POST",
        void 0,
        this.#relay
      );
    }
    async code({ signal } = {}) {
      const d = await this.#oauth("device_code", {}, signal);
      const code = d.code || d.device_code;
      if (!valid2(code) || !valid2(d.user_code)) throw error("bad_response");
      const uri = d.verification_uri || "https://kino.pub/device";
      if (!/^https:\/\/(?:www\.)?(?:kino\.pub|kino\.watch)\/device\/?$/i.test(uri)) throw error("invalid_verification_uri");
      const expires_in = seconds2(d.expires_in, 600);
      return { code, user_code: d.user_code, verification_uri: uri, interval: seconds2(d.interval, 5), expires_in, expiresAt: Date.now() + expires_in * 1e3 };
    }
    #save(d, epoch) {
      var _a;
      if (epoch !== this.#epoch) throw cancelled();
      if (!valid2(d.access_token) || !valid2(d.refresh_token)) throw error("bad_response");
      this.#pair = { access_token: d.access_token, refresh_token: d.refresh_token, until: Date.now() + seconds2(d.expires_in, 3600) * 1e3 };
      try {
        (_a = this.#storage) == null ? void 0 : _a.setItem(this.#key, JSON.stringify(this.#pair));
      } catch {
      }
    }
    async poll(ticket, { signal } = {}) {
      const epoch = this.#epoch;
      const end = ticket.expiresAt || Date.now() + seconds2(ticket.expires_in, 600) * 1e3;
      let ms = Math.max(5, seconds2(ticket.interval, 5)) * 1e3;
      while (true) {
        await delay2(Math.min(ms, end - Date.now()), signal);
        if (epoch !== this.#epoch || (signal == null ? void 0 : signal.aborted)) throw cancelled();
        if (Date.now() >= end) throw error("code_expired");
        try {
          const d = await this.#oauth("device_token", { code: ticket.code }, signal);
          if (signal == null ? void 0 : signal.aborted) throw cancelled();
          this.#save(d, epoch);
          this.#epoch++;
          return true;
        } catch (e) {
          if (e.code === "slow_down") ms += 5e3;
          else if (e.code !== "authorization_pending") throw e;
        }
      }
    }
    hasSession() {
      return !!this.#pair;
    }
    logout() {
      var _a;
      this.#epoch++;
      this.#pair = void 0;
      this.#refreshing = void 0;
      try {
        (_a = this.#storage) == null ? void 0 : _a.removeItem(this.#key);
      } catch {
      }
    }
    async #renew(pair, epoch) {
      if (epoch !== this.#epoch) throw cancelled();
      if (pair !== this.#pair) return;
      if (this.#refreshing) return this.#refreshing;
      const task2 = this.#oauth("refresh_token", { refresh_token: pair.refresh_token }).then((data) => this.#save(data, epoch)).catch((e) => {
        if (this.#epoch === epoch && (e.status === 400 || e.status === 401 || e.code === "invalid_grant")) this.logout();
        throw e;
      });
      this.#refreshing = task2;
      try {
        await task2;
      } finally {
        if (this.#refreshing === task2) this.#refreshing = void 0;
      }
    }
    async get(path, params = {}, { signal, form } = {}) {
      if (!/^\/[a-zA-Z0-9_/-]+$/.test(path)) throw error("invalid_path");
      if (!this.hasSession()) throw error("login_required");
      const epoch = this.#epoch;
      if (this.#pair.until <= Date.now() + 3e4) await this.#renew(this.#pair, epoch);
      for (let i = 0; i < 2; i++) {
        if (epoch !== this.#epoch || (signal == null ? void 0 : signal.aborted)) throw cancelled();
        const pair = this.#pair;
        try {
          const data = await request2("/v1" + path, { ...params, access_token: pair.access_token }, signal, form ? "POST" : "GET", form, this.#relay);
          if (epoch !== this.#epoch) throw cancelled();
          return data;
        } catch (e) {
          if (e.status !== 401 || i) throw e;
          await this.#renew(pair, epoch);
        }
      }
    }
  };

  // client.ts
  var KP_CLIENT = Object.freeze({
    id: "xbmc",
    secret: "cgg3gtifu46urtfp2zp1nqtba0k2ezxh"
  });

  // history.js
  function newest(entries2) {
    const seen = /* @__PURE__ */ new Set();
    return [...entries2].sort((a, b) => (b.at || 0) - (a.at || 0)).filter((x) => !seen.has(x.id) && seen.add(x.id));
  }
  function selectUnit(units, recent2, states) {
    for (const u of units) {
      const w = states.find((s) => s.season === (u.snumber || 0) && s.number === u.number);
      if (w && w.status !== -1) u.watching = { status: w.status, time: w.time };
    }
    let idx = recent2 ? units.findIndex((u) => u.id === recent2.resume) : -1;
    if (idx < 0 && (recent2 == null ? void 0 : recent2.number)) idx = units.findIndex((u) => (u.snumber || 0) === recent2.season && u.number === recent2.number);
    if (idx >= 0) {
      const u = units[idx];
      if (recent2.time > 0 && !recent2.finished && (recent2.local || u.watching.status !== 1)) {
        u.watching = { time: recent2.time, status: 0 };
        return idx;
      }
      if (recent2.finished || u.watching.status === 1) {
        u.watching = { time: 0, status: 1 };
        const next = units.findIndex((v, i) => i > idx && v.watching.status !== 1);
        return next < 0 ? idx : next;
      }
    }
    const partial = units.findIndex((u) => u.watching.status !== 1 && u.watching.time > 0);
    return partial >= 0 ? partial : Math.max(0, units.findIndex((u) => u.watching.status !== 1));
  }
  function progressSync(api2, storage2, remote, online = () => navigator.onLine, now = Date.now) {
    const key8 = "frame.pending.v1", session = "frame.history.session", historyRetry = key8 + ".history";
    const fallback = /* @__PURE__ */ new Map();
    const read5 = (k) => {
      try {
        return fallback.get(k) ?? storage2.getItem(k);
      } catch {
      }
    };
    function put2(k, v) {
      try {
        storage2.setItem(k, v);
        fallback.delete(k);
      } catch {
        fallback.set(k, v);
      }
    }
    let owner2 = read5(session), running2;
    function reset() {
      running2 = void 0;
      owner2 = now().toString(36) + Math.random().toString(36).slice(2);
      put2(session, owner2);
      put2(key8, "[]");
      put2(historyRetry, "null");
    }
    if (!owner2) reset();
    const current2 = () => owner2 === (read5(session) || owner2) && api2.hasSession();
    function queue() {
      try {
        return JSON.parse(read5(key8) || "[]").filter((p) => p.owner === owner2);
      } catch {
        return [];
      }
    }
    function historyDelay() {
      try {
        const retry = JSON.parse(read5(historyRetry) || "null");
        if ((retry == null ? void 0 : retry.owner) === owner2) return retry;
      } catch {
      }
    }
    function delay3(previous) {
      const failures = Math.min(5, ((previous == null ? void 0 : previous.failures) || 0) + 1);
      return { failures, retryAt: now() + 6e4 * 2 ** (failures - 1) };
    }
    const due = (p) => !(p == null ? void 0 : p.retryAt) || p.retryAt <= now();
    const sameVideo = (p, q) => p.id === q.id && p.season === q.season && p.video === q.video;
    const sameMark = (p, q) => sameVideo(p, q) && p.at === q.at && p.time === q.time;
    async function drain(job, check2) {
      const active2 = () => job === running2 && current2();
      try {
        do {
          job.again = false;
          const batch = queue().filter(due);
          if (!batch.length || !online()) return;
          const retry = historyDelay();
          if (!due(retry)) return;
          let history2 = [];
          if (check2 || retry) {
            try {
              history2 = await remote();
            } catch {
              if (active2()) put2(historyRetry, JSON.stringify({ owner: owner2, ...delay3(retry) }));
              return;
            }
            if (!active2()) return;
            if (retry) put2(historyRetry, "null");
          }
          for (const p of batch) {
            if (!active2() || !online()) return;
            if (!queue().some((q) => sameMark(p, q) && due(q))) continue;
            if (!history2.some((h) => h.id === p.id && h.at > p.at)) {
              const { id, time: time2, video: video2, season } = p;
              try {
                await api2.get("/watching/marktime", { id, video: video2, time: time2, ...season ? { season } : {} });
              } catch {
                if (!active2()) return;
                put2(key8, JSON.stringify(queue().map((q) => sameVideo(p, q) ? { ...q, ...delay3(p) } : q)));
                continue;
              }
              if (!active2()) return;
            }
            put2(key8, JSON.stringify(queue().filter((q) => !sameMark(p, q))));
          }
          check2 = true;
        } while (job.again && active2());
      } finally {
        if (running2 === job) running2 = void 0;
      }
    }
    function flush(check2 = true) {
      if (running2) return running2.promise;
      if (!current2() || !online() || !queue().some(due)) return;
      const job = running2 = {};
      job.promise = drain(job, check2);
      return job.promise;
    }
    function save3(id, u, time2, at) {
      if (!current2() || time2 <= 0) return;
      const prior = queue();
      const mark2 = { owner: owner2, id, time: time2, at, video: u.number, season: u.snumber || 0 };
      const previous = prior.find((p) => sameVideo(p, mark2));
      if ((previous == null ? void 0 : previous.at) > at) return;
      const pending2 = prior.filter((p) => !sameVideo(p, mark2));
      put2(key8, JSON.stringify([...pending2, { ...previous, ...mark2 }]));
      if (running2) running2.again = true;
      else void flush(prior.some(due));
    }
    return { save: save3, flush, reset, session: () => owner2, current: current2 };
  }

  // device.js
  async function settings(api2, root2, refresh) {
    let d;
    async function read5() {
      const raw = await api2.get("/device/info");
      const s = (raw.device || raw).settings || {};
      const info = parseDeviceInfo(raw);
      if (!info.id || !("support4k" in s) || !("supportHevc" in s)) throw Error();
      info.keys = Object.keys(info.settings).filter((k) => k in s);
      return info;
    }
    function paint2() {
      const active2 = d.settings.support4k;
      root2.innerHTML = "<strong>\u041A\u0438\u043D\u043E\u043F\u0430\u0431 \xB7 \u042D\u0442\u043E \u0443\u0441\u0442\u0440\u043E\u0439\u0441\u0442\u0432\u043E</strong><p>\u0415\u0441\u043B\u0438 4\u041A \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E, \u043F\u0440\u043E\u0432\u0435\u0440\u044C \u0440\u0430\u0437\u0440\u0435\u0448\u0435\u043D\u0438\u0435 \u0438 \u043F\u043E\u0434\u0434\u0435\u0440\u0436\u043A\u0443 HEVC \u0432 \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0435.</p>";
      for (const [k, name] of [["support4k", "4K"], ["supportHevc", "HEVC"]]) {
        const b = document.createElement("button");
        b.textContent = name + " \xB7 " + (d.settings[k] ? "\u0412\u043A\u043B" : "\u0412\u044B\u043A\u043B");
        b.setAttribute("aria-pressed", String(!!d.settings[k]));
        b.onclick = async () => {
          root2.querySelectorAll("button").forEach((t) => t.disabled = true);
          try {
            const fresh = await read5();
            if (fresh.id !== d.id) throw Error();
            const form = Object.fromEntries(fresh.keys.map((key8) => [key8, fresh.settings[key8]]));
            if (fresh.location) form.serverLocation = fresh.location.id;
            if (fresh.streaming != null) form.streamingType = fresh.streaming;
            form[k] = 1 - d.settings[k];
            await api2.get("/device/" + d.id + "/settings", {}, { form });
            d = await read5();
            paint2();
            if (d.settings[k] !== form[k]) throw Error();
            refresh == null ? void 0 : refresh();
          } catch {
            root2.querySelectorAll("button").forEach((t) => t.disabled = false);
            root2.querySelector("p").textContent = "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u0442\u044C \u043D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0443. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u0435\u0451 \u0432 \u043B\u0438\u0447\u043D\u043E\u043C \u043A\u0430\u0431\u0438\u043D\u0435\u0442\u0435.";
          }
        };
        root2.append(b);
      }
      if (active2) root2.querySelector("p").textContent = "4\u041A \u0440\u0430\u0437\u0440\u0435\u0448\u0435\u043D\u043E. \u0414\u043E\u0441\u0442\u0443\u043F\u043D\u044B\u0435 \u0432\u0435\u0440\u0441\u0438\u0438 \u0437\u0430\u0432\u0438\u0441\u044F\u0442 \u043E\u0442 \u0441\u0435\u0440\u0438\u0438, \u043A\u043E\u0434\u0435\u043A\u0430 \u0438 \u0441\u0435\u0440\u0432\u0435\u0440\u0430.";
    }
    root2.textContent = "\u041F\u0440\u043E\u0432\u0435\u0440\u044F\u0435\u043C \u043D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438 \u0443\u0441\u0442\u0440\u043E\u0439\u0441\u0442\u0432\u0430\u2026";
    try {
      d = await read5();
      if (root2.isConnected) paint2();
    } catch {
      root2.textContent = "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0432\u0435\u0440\u0438\u0442\u044C 4\u041A \u0438 HEVC. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u043D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438 \u0443\u0441\u0442\u0440\u043E\u0439\u0441\u0442\u0432\u0430 \u0432 \u041A\u0438\u043D\u043E\u043F\u0430\u0431\u0435.";
    }
  }

  // transfer.js
  function transfer(j, progress, refresh, log2) {
    const { control, ac, record, handle, url } = j;
    const { signal } = ac;
    control.report = log2;
    const local = () => {
      control.engine = "\u0412\u043A\u043B\u0430\u0434\u043A\u0430";
      log2("\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0430 \u0432\u043E \u0432\u043A\u043B\u0430\u0434\u043A\u0435 \xB7 Web Worker \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D");
      return writeMP4(url, handle, signal, progress, refresh, void 0, void 0, control);
    };
    if (!window.Worker || location.protocol === "file:") return local();
    let worker;
    try {
      worker = new Worker("./transfer-worker.js?v=" + version);
    } catch {
      return local();
    }
    return new Promise((resolve, reject) => {
      let started = false, closed = false;
      const send = (type, value) => {
        if (!closed) worker.postMessage({ type, value });
      };
      const abort = () => send("abort");
      const stop2 = () => {
        closed = true;
        clearTimeout(timer2);
        signal.removeEventListener("abort", abort);
        control.reconnect = null;
        worker.terminate();
      };
      function failed() {
        if (closed) return;
        stop2();
        if (signal.aborted) return reject(signal.reason);
        if (!started) return resolve(local());
        reject({ reason: "\u0424\u043E\u043D\u043E\u0432\u044B\u0439 \u043F\u0440\u043E\u0446\u0435\u0441\u0441 \u043E\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u043E\u043C. \u0412\u043E\u0437\u043E\u0431\u043D\u043E\u0432\u0438 \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0443." });
      }
      const timer2 = setTimeout(failed, 8e3);
      worker.onerror = worker.onmessageerror = failed;
      worker.onmessage = async ({ data: m }) => {
        if (closed) return;
        if (m.state) Object.assign(control, m.state);
        switch (m.type) {
          case "ready":
            clearTimeout(timer2);
            if (signal.aborted) {
              stop2();
              reject(signal.reason);
              return;
            }
            try {
              worker.postMessage({ type: "run", url, record, handle: record ? null : handle, replay: control.replay });
            } catch {
              return failed();
            }
            started = true;
            control.replay = false;
            control.engine = "Web Worker";
            log2("\u0417\u0430\u043F\u0443\u0449\u0435\u043D Web Worker");
            control.reconnect = () => {
              send(control.hold ? "hold" : "restart");
              control.hold = control.restart = false;
            };
            if (control.hold || control.restart) control.reconnect();
            signal.addEventListener("abort", abort, { once: true });
            break;
          case "progress":
            progress(m.bytes, m.total, m.msg);
            break;
          case "log":
            log2(m.text);
            break;
          case "refresh":
            try {
              send("reply", await refresh(m.detail));
            } catch {
              send("reply", null);
            }
            break;
          case "pause":
            if (signal.aborted) return;
            if (record) record.bytes = m.bytes;
            await control.pause(m.detail);
            send("reply", control.replay);
            control.replay = false;
            break;
          case "done":
          case "error":
            if (record && m.record) Object.assign(record, m.record);
            stop2();
            if (m.type === "done") resolve();
            else reject({ name: m.name, reason: m.reason });
        }
      };
    });
  }

  // monitor.js
  var key6 = "frame.transfer.events.1";
  var lines = [];
  var lock;
  var pending = false;
  var denied = false;
  try {
    lines = JSON.parse(sessionStorage.getItem(key6) || "[]").slice(-36);
  } catch {
  }
  var phases = { headers: "\u041E\u0436\u0438\u0434\u0430\u043D\u0438\u0435 \u043E\u0442\u0432\u0435\u0442\u0430", read: "\u041F\u0440\u0438\u0451\u043C \u0432\u0438\u0434\u0435\u043E", disk: "\u0417\u0430\u043F\u0438\u0441\u044C", size: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u0440\u0430\u0437\u043C\u0435\u0440\u0430", retry: "\u041F\u043E\u0432\u0442\u043E\u0440", refresh: "\u041E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435 \u0441\u0441\u044B\u043B\u043A\u0438", close: "\u0417\u0430\u0432\u0435\u0440\u0448\u0435\u043D\u0438\u0435 \u0437\u0430\u043F\u0438\u0441\u0438" };
  function log(text2) {
    lines.push((/* @__PURE__ */ new Date()).toLocaleTimeString("ru-RU") + "  " + text2);
    lines = lines.slice(-36);
    try {
      sessionStorage.setItem(key6, JSON.stringify(lines));
    } catch {
    }
    const events = document.querySelector("#health pre");
    if (events) events.textContent = [...lines].reverse().join("\n");
  }
  function monitor(active2, recover) {
    const wanted = () => !!active2() && !document.hidden;
    async function screen() {
      if (!wanted()) {
        const old = lock;
        lock = null;
        old == null ? void 0 : old.release().catch(() => {
        });
        denied = false;
        return;
      }
      if (!navigator.wakeLock || lock || pending || denied) return;
      pending = true;
      try {
        const token = await navigator.wakeLock.request("screen");
        if (!wanted()) {
          await token.release();
          return;
        }
        lock = token;
        token.addEventListener("release", () => {
          if (lock === token) {
            lock = null;
            denied = true;
            log("\u0411\u0440\u0430\u0443\u0437\u0435\u0440 \u0441\u043D\u044F\u043B \u0437\u0430\u0449\u0438\u0442\u0443 \u044D\u043A\u0440\u0430\u043D\u0430");
          }
        });
      } catch {
        denied = true;
        log("\u0411\u0440\u0430\u0443\u0437\u0435\u0440 \u043D\u0435 \u0440\u0430\u0437\u0440\u0435\u0448\u0438\u043B \u0443\u0434\u0435\u0440\u0436\u0438\u0432\u0430\u0442\u044C \u044D\u043A\u0440\u0430\u043D \u0432\u043A\u043B\u044E\u0447\u0451\u043D\u043D\u044B\u043C");
      } finally {
        pending = false;
      }
    }
    function draw2() {
      screen();
      const view = document.querySelector("#health output");
      if (!view) return;
      const j = active2(), c = j == null ? void 0 : j.control;
      const idle = Math.max(0, Math.floor((Date.now() - Math.max((c == null ? void 0 : c.lastData) || 0, (j == null ? void 0 : j.since) || 0)) / 1e3));
      const state = !navigator.wakeLock ? "\u043D\u0435 \u043F\u043E\u0434\u0434\u0435\u0440\u0436\u0438\u0432\u0430\u0435\u0442\u0441\u044F" : lock ? "\u0432\u043A\u043B\u044E\u0447\u0435\u043D\u0430" : denied ? "\u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u0430" : "\u0432\u044B\u043A\u043B\u044E\u0447\u0435\u043D\u0430";
      view.textContent = [
        "Frame " + version,
        navigator.onLine ? "\u0412 \u0441\u0435\u0442\u0438" : "\u041D\u0435\u0442 \u0441\u0435\u0442\u0438",
        document.hidden ? "\u0412 \u0444\u043E\u043D\u0435" : "\u0412\u043A\u043B\u0430\u0434\u043A\u0430 \u0432\u0438\u0434\u043D\u0430",
        "\u0417\u0430\u0449\u0438\u0442\u0430 \u044D\u043A\u0440\u0430\u043D\u0430 \u043E\u0442 \u0441\u043D\u0430 \u2014 " + state,
        j ? [c.engine || "\u0417\u0430\u043F\u0443\u0441\u043A", phases[c.phase] || "\u041F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435", "\u041F\u043E\u0442\u043E\u043A\u043E\u0432 \u0434\u043E " + (c.lanes || 1), "\u0411\u0435\u0437 \u0434\u0430\u043D\u043D\u044B\u0445 " + idle + " \u0441", c.headerMs != null ? "\u041E\u0442\u0432\u0435\u0442 \u0437\u0430 " + Math.round(c.headerMs) + " \u043C\u0441" : ""].filter(Boolean).join(" \xB7 ") : "\u041D\u0435\u0442 \u0430\u043A\u0442\u0438\u0432\u043D\u043E\u0439 \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0438"
      ].join(" \xB7 ");
    }
    function back() {
      denied = false;
      draw2();
      if (!document.hidden && navigator.onLine) recover();
    }
    document.addEventListener("visibilitychange", () => {
      log(document.hidden ? "\u0412\u043A\u043B\u0430\u0434\u043A\u0430 \u0441\u043A\u0440\u044B\u0442\u0430" : "\u0412\u043E\u0437\u0432\u0440\u0430\u0442 \u0432\u043E \u0432\u043A\u043B\u0430\u0434\u043A\u0443");
      if (document.hidden) draw2();
      else back();
    });
    document.addEventListener("freeze", () => log("\u0411\u0440\u0430\u0443\u0437\u0435\u0440 \u043F\u0440\u0438\u043E\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u043B \u0432\u043A\u043B\u0430\u0434\u043A\u0443"));
    document.addEventListener("resume", back);
    window.addEventListener("online", () => {
      log("\u0421\u0435\u0442\u044C \u0432\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u0430");
      back();
    });
    window.addEventListener("offline", () => {
      log("\u041F\u0440\u043E\u043F\u0430\u043B\u043E \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435");
      draw2();
    });
    window.addEventListener("pageshow", (e) => {
      if (e.persisted) back();
    });
    if (document.wasDiscarded) log("\u0411\u0440\u0430\u0443\u0437\u0435\u0440 \u0432\u044B\u0433\u0440\u0443\u0437\u0438\u043B \u0432\u043A\u043B\u0430\u0434\u043A\u0443 \u0438\u0437 \u043F\u0430\u043C\u044F\u0442\u0438");
    function mount(host) {
      host.innerHTML = "<details><summary>\u0414\u0438\u0430\u0433\u043D\u043E\u0441\u0442\u0438\u043A\u0430 \u0437\u0430\u0433\u0440\u0443\u0437\u043E\u043A</summary><output></output><div><button>\u0421\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u043E\u0442\u0447\u0451\u0442</button><button>\u041E\u0447\u0438\u0441\u0442\u0438\u0442\u044C \u0436\u0443\u0440\u043D\u0430\u043B</button></div><pre></pre></details>";
      const [copy, clear] = host.querySelectorAll("button");
      const pre = host.querySelector("pre");
      pre.textContent = [...lines].reverse().join("\n");
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(host.querySelector("output").textContent + "\n" + pre.textContent);
          copy.textContent = "\u0421\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u043D\u043E";
        } catch {
          copy.textContent = "\u0421\u043A\u043E\u043F\u0438\u0440\u0443\u0439 \u0442\u0435\u043A\u0441\u0442 \u0432\u0440\u0443\u0447\u043D\u0443\u044E";
        }
        setTimeout(() => copy.textContent = "\u0421\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u043E\u0442\u0447\u0451\u0442", 2500);
      };
      clear.onclick = () => {
        lines = [];
        pre.textContent = "";
        try {
          sessionStorage.removeItem(key6);
        } catch {
        }
      };
      draw2();
    }
    return { draw: draw2, mount };
  }
  function cdnRefresh(j, locations, report) {
    let selected = "", count = 0;
    return async (rotate) => {
      let link;
      try {
        link = await j.refresh();
      } catch {
        report("\u041E\u0448\u0438\u0431\u043A\u0430 \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u044F \u0441\u0441\u044B\u043B\u043A\u0438");
      }
      const original = link || j.url;
      if (!original) return;
      const current2 = new URL(original).searchParams.get("loc");
      if (!current2 || !/^[a-z]{2,3}$/i.test(current2)) {
        if (rotate) report("\u0412 \u0441\u0441\u044B\u043B\u043A\u0435 \u043D\u0435\u0442 \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E\u0433\u043E \u0432\u044B\u0431\u043E\u0440\u0430 \u0440\u0435\u0433\u0438\u043E\u043D\u0430 CDN");
        return original;
      }
      if (rotate) {
        const all = await locations().catch(() => []);
        const choices2 = [...new Set(all.filter((v) => /^[a-z]{2,3}$/i.test(v)))];
        const next = choices2.filter((v) => v !== (selected || current2));
        if (next.length && choices2.includes(current2)) {
          selected = next[count++ % next.length];
          report("\u0417\u0430\u043F\u0440\u043E\u0448\u0435\u043D\u0430 \u0441\u043C\u0435\u043D\u0430 \u0440\u0435\u0433\u0438\u043E\u043D\u0430 CDN \u043D\u0430 " + selected.toUpperCase());
        } else report("\u041D\u0435\u0442 \u0434\u0440\u0443\u0433\u043E\u0433\u043E \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0451\u043D\u043D\u043E\u0433\u043E \u0440\u0435\u0433\u0438\u043E\u043D\u0430 CDN");
      }
      return selected ? original.replace(/([?&]loc=)[^&#]*/, "$1" + selected) : original;
    };
  }

  // auto-copies.js
  var key7 = "frame.autoCopies.v1";
  function preferences(owner2) {
    try {
      const data = JSON.parse(localStorage.getItem(key7));
      if (owner2 && (data == null ? void 0 : data.owner) === owner2) return { next: data.next === true, remove: data.remove === true };
    } catch {
    }
    return { next: false, remove: false };
  }
  var consent = {
    next: "\u041F\u043E\u0441\u043B\u0435 \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0430 \u043F\u043E\u043B\u043E\u0432\u0438\u043D\u044B \u0441\u043A\u0430\u0447\u0430\u043D\u043D\u043E\u0439 \u0441\u0435\u0440\u0438\u0438 Frame \u0431\u0443\u0434\u0435\u0442 \u0437\u0430\u0433\u0440\u0443\u0436\u0430\u0442\u044C \u0441\u043B\u0435\u0434\u0443\u044E\u0449\u0443\u044E \u0441 \u0442\u0435\u043C \u0436\u0435 \u043A\u0430\u0447\u0435\u0441\u0442\u0432\u043E\u043C \u0438 \u043E\u0437\u0432\u0443\u0447\u043A\u043E\u0439. \u042D\u0442\u043E \u043C\u043E\u0436\u0435\u0442 \u0440\u0430\u0441\u0445\u043E\u0434\u043E\u0432\u0430\u0442\u044C \u043C\u043E\u0431\u0438\u043B\u044C\u043D\u044B\u0439 \u0442\u0440\u0430\u0444\u0438\u043A \u0438 \u043F\u0430\u043C\u044F\u0442\u044C. \u0412\u043A\u043B\u044E\u0447\u0438\u0442\u044C?",
    remove: "\u0423\u0434\u0430\u043B\u044F\u0442\u044C \u0434\u043E\u0441\u043C\u043E\u0442\u0440\u0435\u043D\u043D\u044B\u0435 \u0441\u0435\u0440\u0438\u0438 \u0438\u0437 \u043E\u0444\u043B\u0430\u0439\u043D-\u0431\u0438\u0431\u043B\u0438\u043E\u0442\u0435\u043A\u0438 Frame \u043D\u0430 \u044D\u0442\u043E\u043C \u0443\u0441\u0442\u0440\u043E\u0439\u0441\u0442\u0432\u0435? \u041F\u0440\u0438 \u0437\u0430\u043A\u0440\u044B\u0442\u0438\u0438 \u043F\u043B\u0435\u0435\u0440\u0430 \u043A\u043E\u043F\u0438\u044F \u0438 \u0435\u0451 \u0441\u0443\u0431\u0442\u0438\u0442\u0440\u044B \u0431\u0443\u0434\u0443\u0442 \u0443\u0434\u0430\u043B\u0435\u043D\u044B \u0431\u0435\u0437 \u043F\u043E\u0432\u0442\u043E\u0440\u043D\u043E\u0433\u043E \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u0438\u044F, \u0435\u0441\u043B\u0438 \u0432\u043E\u0441\u043F\u0440\u043E\u0438\u0437\u0432\u0435\u0434\u0435\u043D\u043E \u043D\u0435 \u043C\u0435\u043D\u0435\u0435 90% \u0441\u0435\u0440\u0438\u0438 \u0438 \u043E\u043D\u0430 \u0437\u0430\u0432\u0435\u0440\u0448\u0438\u043B\u0430\u0441\u044C. \u0424\u0430\u0439\u043B\u044B \u0432\u043D\u0435 Frame \u043E\u0441\u0442\u0430\u043D\u0443\u0442\u0441\u044F \u043D\u0430 \u043C\u0435\u0441\u0442\u0435."
  };
  function controls(host, owner2) {
    if (!host) return;
    host.hidden = !owner2;
    if (!owner2) {
      host.replaceChildren();
      return;
    }
    if (host.firstChild && host.dataset.owner === owner2) return;
    host.dataset.owner = owner2;
    host.innerHTML = `<details class="autoCopies"><summary>\u0423\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u0438\u0435 \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0430\u043C\u0438 \u0441\u0435\u0440\u0438\u0439</summary>
 <label><input type="checkbox" name="next">\u0421\u043A\u0430\u0447\u0438\u0432\u0430\u0442\u044C \u0441\u043B\u0435\u0434\u0443\u044E\u0449\u0443\u044E \u0441\u0435\u0440\u0438\u044E</label>
 <label><input type="checkbox" name="remove">\u0423\u0434\u0430\u043B\u044F\u0442\u044C \u0434\u043E\u0441\u043C\u043E\u0442\u0440\u0435\u043D\u043D\u0443\u044E \u0441\u0435\u0440\u0438\u044E</label>
 <small>\u0414\u043B\u044F \u0441\u043A\u0430\u0447\u0430\u043D\u043D\u044B\u0445 \u0441\u0435\u0440\u0438\u0439 \u041A\u0438\u043D\u043E\u043F\u0430\u0431\u0430 \u0432 \u044D\u0442\u043E\u043C \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0435. \u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0430 \u043D\u0430\u0447\u043D\u0451\u0442\u0441\u044F \u043F\u043E\u0441\u043B\u0435 \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0430 \u043F\u043E\u043B\u043E\u0432\u0438\u043D\u044B \u0441\u0435\u0440\u0438\u0438 \u043F\u0440\u0438 \u043D\u0430\u043B\u0438\u0447\u0438\u0438 \u0441\u0435\u0442\u0438. \u0423\u0434\u0430\u043B\u0435\u043D\u0438\u0435 \u0432\u044B\u043F\u043E\u043B\u043D\u044F\u0435\u0442\u0441\u044F \u043F\u0440\u0438 \u0437\u0430\u043A\u0440\u044B\u0442\u0438\u0438 \u043F\u043B\u0435\u0435\u0440\u0430, \u0435\u0441\u043B\u0438 \u0441\u0435\u0440\u0438\u044F \u0437\u0430\u0432\u0435\u0440\u0448\u0438\u043B\u0430\u0441\u044C \u0438 \u0432\u043E\u0441\u043F\u0440\u043E\u0438\u0437\u0432\u0435\u0434\u0435\u043D\u043E \u043D\u0435 \u043C\u0435\u043D\u0435\u0435 90%.</small>
 <small role="status"></small></details>`;
    const status = host.querySelector("[role=status]");
    for (const input of host.querySelectorAll("input")) {
      input.checked = preferences(owner2)[input.name];
      input.onchange = () => {
        if (input.checked && !confirm(consent[input.name])) {
          input.checked = false;
          return;
        }
        try {
          localStorage.setItem(key7, JSON.stringify({ owner: owner2, ...preferences(owner2), [input.name]: input.checked }));
          status.textContent = "";
        } catch {
          input.checked = !input.checked;
          status.textContent = "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u043D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0443.";
        }
      };
    }
  }
  function playedFraction(video2) {
    if (!Number.isFinite(video2.duration) || !video2.duration) return 0;
    let seconds3 = 0;
    for (let i = 0; i < video2.played.length; i++) seconds3 += video2.played.end(i) - video2.played.start(i);
    return seconds3 / video2.duration;
  }
  function watchAutomation(video2, r, { current: current2, queue, remove: remove2, report }) {
    var _a;
    if (!r.done || !((_a = r.sync) == null ? void 0 : _a.u.snumber) || !current2()) return () => {
    };
    const prefs = preferences(r.sync.owner);
    let requested = false, finished = false;
    function check2() {
      var _a2;
      if (requested || !navigator.onLine || ((_a2 = navigator.connection) == null ? void 0 : _a2.saveData) || video2.seeking || video2.paused || video2.ended || playedFraction(video2) < 0.5) return;
      if (!current2() || !preferences(r.sync.owner).next) return;
      requested = true;
      queue().catch(() => report("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043A\u0430\u0447\u0430\u0442\u044C \u0441\u043B\u0435\u0434\u0443\u044E\u0449\u0443\u044E \u0441\u0435\u0440\u0438\u044E. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435."));
    }
    function ended() {
      finished = video2.ended && playedFraction(video2) >= 0.9;
    }
    if (prefs.next) video2.addEventListener("timeupdate", check2);
    if (prefs.remove) video2.addEventListener("ended", ended);
    return () => {
      video2.removeEventListener("timeupdate", check2);
      video2.removeEventListener("ended", ended);
      if (finished && video2.ended && current2() && preferences(r.sync.owner).remove) {
        finished = false;
        remove2().catch(() => report("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0443\u0434\u0430\u043B\u0438\u0442\u044C \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0435\u043D\u043D\u0443\u044E \u0441\u0435\u0440\u0438\u044E."));
      }
    };
  }
  function targetEpisode(data, r) {
    var _a;
    const units = data.seasons.flatMap((s) => s.episodes.map((u) => ({ ...u, snumber: s.number })));
    const source = units.find((u) => u.id === r.mid && u.snumber === r.sync.u.snumber && u.number === r.sync.u.number);
    if (!source) return;
    const target = nextEpisode(units, source);
    if (!(target == null ? void 0 : target.id) || ((_a = target.watching) == null ? void 0 : _a.status) === 1 || localMarks(data.id)(target)) return;
    return { source, target };
  }
  function nextPlan(r, data, source, u, files, { voiceKey: voiceKey2, syncSource: syncSource2 }) {
    var _a, _b, _c;
    const options = r.hls ? files.filter(hlsUrl) : mp4Files(files);
    const matches = options.filter((f2) => f2.quality === r.quality && f2.codec === r.codec && f2.h === r.h && f2.w === r.w);
    if (matches.length !== 1) return;
    const f = matches[0];
    const record = { sync: syncSource2(data, u), key: [data.id, u.id, f.quality, f.codec, f.h].join("/"), name: filename(data.title, u, f), mid: u.id, quality: f.quality, codec: f.codec, h: f.h, w: f.w, created: Date.now(), bytes: 0, total: 0, done: false };
    if (r.audio) {
      const voice = source.audios[r.audio.index];
      if (!voice || source.audios.length !== r.audio.count) return;
      const expected = r.audio.key || voiceKey2(voice);
      const index = u.audios.findIndex((a) => voiceKey2(a) === expected);
      if (index < 0) return;
      record.audio = { index, count: u.audios.length, label: r.audio.label, key: expected };
    }
    if (r.hls) {
      record.hls = true;
      record.track = ((_b = u.audios[(_a = record.audio) == null ? void 0 : _a.index]) == null ? void 0 : _b.index) || 0;
      record.key = "hls/" + record.key + "/" + (((_c = record.audio) == null ? void 0 : _c.index) ?? "default");
      record.name = record.name.replace(/\.mp4$/, " \xB7 HLS");
    }
    return { record, url: r.hls ? hlsUrl(f) : f.urls.http };
  }

  // season.js
  var format = (f) => [f.quality || f.h + "p", f.codec.toUpperCase()].filter(Boolean).join(" \xB7 ");
  var amount = (n) => n >= 1073741824 ? (n / 1073741824).toFixed(2) + " \u0413\u0411" : (n / 1048576).toFixed(1) + " \u041C\u0411";
  function choices(host, items2, value, select) {
    host.replaceChildren();
    for (const [key8, label] of items2) {
      const button2 = document.createElement("button");
      button2.textContent = label;
      button2.setAttribute("aria-pressed", String(key8 === value));
      button2.onclick = () => select(key8);
      host.append(button2);
    }
  }
  function seasonPanel(el, { hls = false, syncSource: syncSource2, episodes, current: current2, files, fetchFiles, signal, x, voiceKey: voiceKey2, voiceLabel, preferred: preferred2, enqueue, existing, valid: valid3 }) {
    var _a;
    el.className = "batch";
    el.innerHTML = `<details class="chooseEpisodes"><summary>\u0421\u0435\u0440\u0438\u0438<span></span></summary><div class="batchHead"><strong></strong><button>\u0412\u0435\u0441\u044C \u0441\u0435\u0437\u043E\u043D</button></div><div class="batchList"></div></details>
 <details class="chooseQuality"><summary>\u041A\u0430\u0447\u0435\u0441\u0442\u0432\u043E<span></span></summary><div class="batchQuality"></div></details>
 <details class="chooseAudio"><summary>\u041E\u0437\u0432\u0443\u0447\u043A\u0430<span></span></summary><div class="batchAudio"></div></details>
 <div class="batchFoot"><div><strong></strong><small role="status"></small></div><button class="primary" disabled>\u0421\u043A\u0430\u0447\u0430\u0442\u044C \u0432 Frame</button></div>`;
    const find = (s) => el.querySelector(s);
    const ep = find(".chooseEpisodes"), qualityBox = find(".chooseQuality"), voiceBox = find(".chooseAudio");
    for (const d of [ep, qualityBox, voiceBox]) d.ontoggle = () => {
      if (d.open) {
        for (const other of [ep, qualityBox, voiceBox]) if (other !== d) other.open = false;
      }
    };
    ep.hidden = !current2.snumber;
    find(".batchHead strong").textContent = "\u0421\u0435\u0437\u043E\u043D " + current2.snumber;
    const all = find(".batchHead button"), start2 = find(".batchFoot button"), note = find(".batchFoot small"), sum = find(".batchFoot strong");
    const selected = /* @__PURE__ */ new Set([current2]), cache = /* @__PURE__ */ new Map([[current2, files]]), sizes = /* @__PURE__ */ new Map(), rows = /* @__PURE__ */ new Map();
    let quality = "", voice = preferred2, request3, busy = false;
    for (const u of episodes) {
      const label = document.createElement("label");
      label.innerHTML = '<input type="checkbox"><span></span><small></small>';
      label.querySelector("span").textContent = u.number + ". " + (((_a = u.title) == null ? void 0 : _a.split(" / ")[0]) || "\u0421\u0435\u0440\u0438\u044F " + u.number);
      const input = label.querySelector("input");
      input.onchange = () => {
        if (input.checked) selected.add(u);
        else selected.delete(u);
        update();
      };
      rows.set(u, label);
      find(".batchList").append(label);
    }
    all.onclick = () => {
      if (selected.size === episodes.length) selected.clear();
      else episodes.forEach((u) => selected.add(u));
      update();
    };
    signal.addEventListener("abort", () => request3 == null ? void 0 : request3.abort(), { once: true });
    async function update() {
      var _a2, _b, _c;
      if (busy) return;
      request3 == null ? void 0 : request3.abort();
      const controller2 = request3 = new AbortController();
      const stale = () => controller2.signal.aborted || signal.aborted || !valid3();
      const units = episodes.filter((u) => selected.has(u));
      find(".chooseEpisodes span").textContent = units.length === 1 ? "\u0421\u0435\u0440\u0438\u044F " + units[0].number : units.length === episodes.length ? "\u0412\u0435\u0441\u044C \u0441\u0435\u0437\u043E\u043D" : "\u0412\u044B\u0431\u0440\u0430\u043D\u043E " + units.length;
      const q = find(".batchQuality"), a = find(".batchAudio");
      start2.disabled = true;
      start2.onclick = null;
      start2.textContent = "\u0421\u043A\u0430\u0447\u0430\u0442\u044C \u0432 Frame";
      for (const [u, row2] of rows) {
        row2.querySelector("input").checked = selected.has(u);
        row2.querySelector("small").textContent = "";
      }
      all.textContent = units.length === episodes.length ? "\u0421\u043D\u044F\u0442\u044C \u0432\u044B\u0431\u043E\u0440" : "\u0412\u0435\u0441\u044C \u0441\u0435\u0437\u043E\u043D";
      sum.textContent = "\u0412\u044B\u0431\u0440\u0430\u043D\u043E " + units.length + " \u0438\u0437 " + episodes.length;
      q.replaceChildren();
      a.replaceChildren();
      note.textContent = units.length ? "\u041F\u0440\u043E\u0432\u0435\u0440\u044F\u0435\u043C \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E\u0441\u0442\u044C\u2026" : "\u0412\u044B\u0431\u0435\u0440\u0438 \u0441\u0435\u0440\u0438\u0438";
      if (!units.length) return;
      const pool = async (list3, fn) => {
        let i = 0;
        async function worker() {
          while (!stale() && i < list3.length) await fn(list3[i++]);
        }
        await Promise.all([worker(), worker(), worker()]);
      };
      try {
        await pool(units.filter((u) => !cache.has(u)), async (u) => {
          const options = await fetchFiles(u, controller2.signal);
          if (!stale()) cache.set(u, options);
        });
        if (stale()) return;
        const missing = units.filter((u) => !cache.get(u).length);
        if (missing.length) {
          for (const u of missing) rows.get(u).querySelector("small").textContent = hls ? "\u041D\u0435\u0442 HLS" : "\u041D\u0435\u0442 MP4";
          note.textContent = hls ? "\u0421\u043D\u0438\u043C\u0438 \u0432\u044B\u0431\u043E\u0440 \u0441 \u0441\u0435\u0440\u0438\u0439 \u0431\u0435\u0437 HLS" : "\u0421\u043D\u0438\u043C\u0438 \u0432\u044B\u0431\u043E\u0440 \u0441 \u0441\u0435\u0440\u0438\u0439 \u0431\u0435\u0437 MP4";
          return;
        }
        const common = [...new Set(cache.get(units[0]).map(format))].filter((k) => units.every((u) => cache.get(u).some((f) => format(f) === k)));
        if (!common.includes(quality)) quality = common.find((k) => /^1080/.test(k)) || common[0];
        if (!quality) {
          note.textContent = "\u041D\u0435\u0442 \u043E\u0431\u0449\u0435\u0433\u043E \u043A\u0430\u0447\u0435\u0441\u0442\u0432\u0430. \u0420\u0430\u0437\u0434\u0435\u043B\u0438 \u0441\u0435\u0440\u0438\u0438 \u043D\u0430 \u0433\u0440\u0443\u043F\u043F\u044B.";
          return;
        }
        const qualityLabel = (k) => common.filter((v) => v.split(" \xB7 ")[0] === k.split(" \xB7 ")[0]).length > 1 ? k : k.split(" \xB7 ")[0];
        find(".chooseQuality span").textContent = qualityLabel(quality);
        choices(q, common.map((k) => [k, qualityLabel(k)]), quality, (k) => {
          quality = k;
          qualityBox.open = false;
          qualityBox.querySelector("summary").focus();
          update();
        });
        const tracks = units[0].audios.filter((t) => units.every((u) => u.audios.some((v) => voiceKey2(v) === voiceKey2(t))));
        const audio = new Map(tracks.map((t, i) => [voiceKey2(t), voiceLabel(t, i)]));
        if (!audio.has(voice)) voice = voice && voice !== "default" ? "" : voice;
        if (!voice && preferred2 && audio.has(preferred2)) voice = preferred2;
        audio.set("default", "\u041A\u0430\u043A \u0432 \u0444\u0430\u0439\u043B\u0435");
        if (!voice && !preferred2) voice = "default";
        voiceBox.hidden = audio.size === 1 && !preferred2;
        find(".chooseAudio span").textContent = ((_a2 = audio.get(voice)) == null ? void 0 : _a2.split(" \xB7 ")[0]) || "\u0412\u044B\u0431\u0440\u0430\u0442\u044C";
        choices(a, audio, voice, (k) => {
          voice = k;
          voiceBox.open = false;
          voiceBox.querySelector("summary").focus();
          update();
        });
        const plan2 = units.map((u) => {
          var _a3, _b2, _c2;
          const f = cache.get(u).find((f2) => format(f2) === quality);
          const key8 = [x.id, u.id, f.quality, f.codec, f.h].join("/");
          const record = { sync: syncSource2(x, u), key: key8, name: filename(x.title, u, f), mid: u.id, quality: f.quality, codec: f.codec, h: f.h, w: f.w, created: Date.now(), bytes: 0, total: 0, done: false };
          if (voice && voice !== "default") {
            record.audio = { index: u.audios.findIndex((t) => voiceKey2(t) === voice), count: u.audios.length, label: audio.get(voice) };
          }
          if (hls) {
            record.hls = true;
            record.track = ((_b2 = u.audios[(_a3 = record.audio) == null ? void 0 : _a3.index]) == null ? void 0 : _b2.index) || 0;
            record.key = "hls/" + key8 + "/" + (((_c2 = record.audio) == null ? void 0 : _c2.index) ?? "default");
            record.name = record.name.replace(/\.mp4$/, " \xB7 HLS");
          }
          return { u, f, record, url: hls ? hlsUrl(f) : f.urls.http };
        });
        const known2 = await existing();
        if (stale()) return;
        const pending2 = plan2.filter(({ u, record }) => {
          if (!known2.has(record.key)) return true;
          rows.get(u).querySelector("small").textContent = "\u0423\u0436\u0435 \u0432 \xAB\u041C\u043E\u0451\xBB";
          return false;
        });
        if (!pending2.length) {
          note.textContent = "\u0412\u0441\u0435 \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u044B\u0435 \u0441\u0435\u0440\u0438\u0438 \u0443\u0436\u0435 \u0432 \xAB\u041C\u043E\u0451\xBB";
          return;
        }
        note.textContent = "\u0421\u0447\u0438\u0442\u0430\u0435\u043C \u0440\u0430\u0437\u043C\u0435\u0440\u2026";
        await pool(pending2, async ({ u, f, record, url }) => {
          const size3 = sizes.get(f) || (hls ? !/^https:\/\//.test(f.urls.http) ? 0 : await inspectSize(f.urls.http, controller2.signal) : await inspectSize(url, controller2.signal));
          if (stale()) return;
          if (size3) sizes.set(f, size3);
          record.total = hls ? 0 : size3 || 0;
          rows.get(u).querySelector("small").textContent = size3 ? (hls ? "\u2248 " : "") + amount(size3) : "\u0420\u0430\u0437\u043C\u0435\u0440 \u043D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u0435\u043D";
        });
        if (stale()) return;
        const total = pending2.reduce((n, p) => n + (sizes.get(p.f) || 0), 0);
        const unknown = pending2.filter((p) => !sizes.get(p.f)).length;
        sum.textContent = (pending2.length > 1 ? "\u0421\u0435\u0440\u0438\u0439: " + pending2.length + " \xB7 " : "") + (unknown ? total ? "\u043E\u0442 " + amount(total) : "\u0440\u0430\u0437\u043C\u0435\u0440 \u043D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u0435\u043D" : (hls ? "\u2248 " : "") + amount(total));
        if (!voice) {
          note.textContent = "\u041E\u0437\u0432\u0443\u0447\u043A\u0430 \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u0430 \u043D\u0435 \u0434\u043B\u044F \u0432\u0441\u0435\u0445 \u0441\u0435\u0440\u0438\u0439. \u0412\u044B\u0431\u0435\u0440\u0438 \u0434\u0440\u0443\u0433\u0443\u044E.";
          return;
        }
        const estimate = await ((_c = (_b = navigator.storage) == null ? void 0 : _b.estimate) == null ? void 0 : _c.call(_b).catch(() => null));
        if (stale()) return;
        const free = (estimate == null ? void 0 : estimate.quota) - (estimate == null ? void 0 : estimate.usage);
        if (free < total) {
          note.textContent = "\u041C\u0430\u043B\u043E \u043C\u0435\u0441\u0442\u0430 \u0432 \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0435. \u0414\u043E\u0441\u0442\u0443\u043F\u043D\u043E " + amount(Math.max(0, free));
          return;
        }
        note.textContent = unknown ? "\u041D\u0435\u0442 \u0440\u0430\u0437\u043C\u0435\u0440\u0430 \u0434\u043B\u044F " + unknown + " \u0441\u0435\u0440\u0438\u0439. \u0418\u0442\u043E\u0433 \u043D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u0435\u043D." : "\u041C\u043E\u0451 \u2192 \u041E\u0444\u043B\u0430\u0439\u043D-\u0431\u0438\u0431\u043B\u0438\u043E\u0442\u0435\u043A\u0430" + (known2.size && units.length > pending2.length ? " \xB7 \u041F\u043E\u0432\u0442\u043E\u0440\u044B \u043F\u0440\u043E\u043F\u0443\u0449\u0435\u043D\u044B" : "");
        if (hls) note.textContent = "\u042D\u043A\u0441\u043F\u043E\u0440\u0442 MP4 \u0432 \xAB\u041C\u043E\u0451\xBB \u2192 \xAB\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0438\xBB";
        start2.textContent = "\u0421\u043A\u0430\u0447\u0430\u0442\u044C \u0432 Frame";
        start2.disabled = false;
        start2.onclick = async () => {
          if (stale() || busy) return;
          busy = true;
          el.querySelectorAll("button,input").forEach((b) => b.disabled = true);
          try {
            await enqueue(pending2);
            for (const d of [ep, qualityBox, voiceBox]) d.open = false;
            note.textContent = "\u041C\u043E\u0451 \u2192 \u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0438";
            start2.textContent = "\u0414\u043E\u0431\u0430\u0432\u043B\u0435\u043D\u043E \u2713";
          } catch {
            busy = false;
            el.querySelectorAll("button,input").forEach((b) => b.disabled = false);
            note.textContent = "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0434\u043E\u0431\u0430\u0432\u0438\u0442\u044C. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u043C\u0435\u0441\u0442\u043E \u0438 \u043E\u0447\u0435\u0440\u0435\u0434\u044C \u0432 \xAB\u041C\u043E\u0451\xBB.";
          }
        };
      } catch {
        if (stale()) return;
        note.textContent = "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0432\u0435\u0440\u0438\u0442\u044C \u0441\u0435\u0440\u0438\u0438.";
        start2.disabled = false;
        start2.textContent = "\u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u044C";
        start2.onclick = update;
      }
    }
    update();
  }

  // main.js
  var db2 = [
    ["severance1", "\u0420\u0430\u0437\u0434\u0435\u043B\u0435\u043D\u0438\u0435", "2022", "\u0422\u0440\u0438\u043B\u043B\u0435\u0440", "\u041C\u0430\u0440\u043A \u0441\u043E\u0433\u043B\u0430\u0448\u0430\u0435\u0442\u0441\u044F \u0440\u0430\u0437\u0434\u0435\u043B\u0438\u0442\u044C \u0441\u0432\u043E\u0438 \u0432\u043E\u0441\u043F\u043E\u043C\u0438\u043D\u0430\u043D\u0438\u044F \u043E \u0440\u0430\u0431\u043E\u0442\u0435 \u0438 \u043B\u0438\u0447\u043D\u043E\u0439 \u0436\u0438\u0437\u043D\u0438. \u041D\u043E \u043E\u0434\u043D\u0430\u0436\u0434\u044B \u0434\u0432\u0430 \u0435\u0433\u043E \u043C\u0438\u0440\u0430 \u043D\u0430\u0447\u0438\u043D\u0430\u044E\u0442 \u043F\u0435\u0440\u0435\u0441\u0435\u043A\u0430\u0442\u044C\u0441\u044F.", "\u0421\u0435\u0437\u043E\u043D 2 \xB7 \u0421\u0435\u0440\u0438\u044F 3", 38],
    ["interstellar", "\u0418\u043D\u0442\u0435\u0440\u0441\u0442\u0435\u043B\u043B\u0430\u0440", "2014", "\u0424\u0430\u043D\u0442\u0430\u0441\u0442\u0438\u043A\u0430", "\u0413\u0440\u0443\u043F\u043F\u0430 \u0438\u0441\u0441\u043B\u0435\u0434\u043E\u0432\u0430\u0442\u0435\u043B\u0435\u0439 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u044F\u0435\u0442\u0441\u044F \u0441\u043A\u0432\u043E\u0437\u044C \u0447\u0435\u0440\u0432\u043E\u0442\u043E\u0447\u0438\u043D\u0443 \u043D\u0430 \u043F\u043E\u0438\u0441\u043A\u0438 \u043D\u043E\u0432\u043E\u0433\u043E \u0434\u043E\u043C\u0430 \u0434\u043B\u044F \u0447\u0435\u043B\u043E\u0432\u0435\u0447\u0435\u0441\u0442\u0432\u0430.", "\u041E\u0441\u0442\u0430\u043B\u043E\u0441\u044C 52 \u043C\u0438\u043D", 69],
    ["shogun0", "\u0421\u0451\u0433\u0443\u043D", "2024", "\u0414\u0440\u0430\u043C\u0430", "\u0410\u043D\u0433\u043B\u0438\u0439\u0441\u043A\u0438\u0439 \u043C\u043E\u0440\u0435\u043F\u043B\u0430\u0432\u0430\u0442\u0435\u043B\u044C \u043E\u043A\u0430\u0437\u044B\u0432\u0430\u0435\u0442\u0441\u044F \u0432 \u0446\u0435\u043D\u0442\u0440\u0435 \u0431\u043E\u0440\u044C\u0431\u044B \u0437\u0430 \u0432\u043B\u0430\u0441\u0442\u044C \u0432 \u042F\u043F\u043E\u043D\u0438\u0438 XVII \u0432\u0435\u043A\u0430.", "\u0421\u0435\u0437\u043E\u043D 1 \xB7 \u0421\u0435\u0440\u0438\u044F 6", 51],
    ["dark0", "\u0422\u044C\u043C\u0430", "2017", "\u0414\u0435\u0442\u0435\u043A\u0442\u0438\u0432", "\u0418\u0441\u0447\u0435\u0437\u043D\u043E\u0432\u0435\u043D\u0438\u0435 \u0440\u0435\u0431\u0451\u043D\u043A\u0430 \u0441\u0432\u044F\u0437\u044B\u0432\u0430\u0435\u0442 \u0441\u0443\u0434\u044C\u0431\u044B \u0447\u0435\u0442\u044B\u0440\u0451\u0445 \u0441\u0435\u043C\u0435\u0439 \u0438\u0437 \u043D\u0435\u0431\u043E\u043B\u044C\u0448\u043E\u0433\u043E \u043D\u0435\u043C\u0435\u0446\u043A\u043E\u0433\u043E \u0433\u043E\u0440\u043E\u0434\u0430.", "\u0421\u0435\u0437\u043E\u043D 1 \xB7 \u0421\u0435\u0440\u0438\u044F 4", 22],
    ["batman", "\u0411\u044D\u0442\u043C\u0435\u043D", "2022", "\u0414\u0435\u0442\u0435\u043A\u0442\u0438\u0432", "\u0417\u0430\u0433\u0430\u0434\u043E\u0447\u043D\u044B\u0435 \u043F\u043E\u0441\u043B\u0430\u043D\u0438\u044F \u0432\u0435\u0434\u0443\u0442 \u0411\u044D\u0442\u043C\u0435\u043D\u0430 \u0432\u0441\u0451 \u0433\u043B\u0443\u0431\u0436\u0435 \u0432 \u043F\u0440\u043E\u0448\u043B\u043E\u0435 \u0413\u043E\u0442\u044D\u043C\u0430.", "\u041E\u0441\u0442\u0430\u043B\u043E\u0441\u044C 35 \u043C\u0438\u043D", 80],
    ["fallout0", "\u0424\u043E\u043B\u043B\u0430\u0443\u0442", "2024", "\u0424\u0430\u043D\u0442\u0430\u0441\u0442\u0438\u043A\u0430", "\u041B\u044E\u0441\u0438 \u0432\u043F\u0435\u0440\u0432\u044B\u0435 \u0432\u044B\u0445\u043E\u0434\u0438\u0442 \u0438\u0437 \u043F\u043E\u0434\u0437\u0435\u043C\u043D\u043E\u0433\u043E \u0443\u0431\u0435\u0436\u0438\u0449\u0430, \u0447\u0442\u043E\u0431\u044B \u043D\u0430\u0439\u0442\u0438 \u043E\u0442\u0446\u0430.", "\u0421\u0435\u0437\u043E\u043D 1 \xB7 \u0421\u0435\u0440\u0438\u044F 1"],
    ["inception", "\u041D\u0430\u0447\u0430\u043B\u043E", "2010", "\u0422\u0440\u0438\u043B\u043B\u0435\u0440", "\u041A\u043E\u043C\u0430\u043D\u0434\u0435 \u041A\u043E\u0431\u0431\u0430 \u043F\u0440\u0435\u0434\u0441\u0442\u043E\u0438\u0442 \u0432\u043D\u0435\u0434\u0440\u0438\u0442\u044C \u0438\u0434\u0435\u044E \u0432 \u0447\u0443\u0436\u043E\u0439 \u0441\u043E\u043D.", "2 \u0447 28 \u043C\u0438\u043D"],
    ["silo0", "\u0423\u043A\u0440\u044B\u0442\u0438\u0435", "2023", "\u0424\u0430\u043D\u0442\u0430\u0441\u0442\u0438\u043A\u0430", "\u0418\u043D\u0436\u0435\u043D\u0435\u0440 \u0414\u0436\u0443\u043B\u044C\u0435\u0442\u0442\u0430 \u0438\u0449\u0435\u0442 \u043E\u0442\u0432\u0435\u0442\u044B \u0432 \u0433\u043E\u0440\u043E\u0434\u0435, \u0441\u043A\u0440\u044B\u0442\u043E\u043C \u0433\u043B\u0443\u0431\u043E\u043A\u043E \u043F\u043E\u0434 \u0437\u0435\u043C\u043B\u0451\u0439.", "\u0421\u0435\u0437\u043E\u043D 1 \xB7 \u0421\u0435\u0440\u0438\u044F 1"],
    ["bladerunner", "\u0411\u0435\u0433\u0443\u0449\u0438\u0439 \u043F\u043E \u043B\u0435\u0437\u0432\u0438\u044E 2049", "2017", "\u0424\u0430\u043D\u0442\u0430\u0441\u0442\u0438\u043A\u0430", "\u041E\u0444\u0438\u0446\u0435\u0440 \u041A\u0435\u0439 \u043E\u0431\u043D\u0430\u0440\u0443\u0436\u0438\u0432\u0430\u0435\u0442 \u0442\u0430\u0439\u043D\u0443, \u0441\u043F\u043E\u0441\u043E\u0431\u043D\u0443\u044E \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0431\u0443\u0434\u0443\u0449\u0435\u0435 \u043B\u044E\u0434\u0435\u0439 \u0438 \u0440\u0435\u043F\u043B\u0438\u043A\u0430\u043D\u0442\u043E\u0432.", "2 \u0447 44 \u043C\u0438\u043D"],
    ["sherlock0", "\u0428\u0435\u0440\u043B\u043E\u043A", "2010", "\u0414\u0435\u0442\u0435\u043A\u0442\u0438\u0432", "\u0425\u043E\u043B\u043C\u0441 \u0438 \u0412\u0430\u0442\u0441\u043E\u043D \u0431\u0435\u0440\u0443\u0442\u0441\u044F \u0437\u0430 \u0441\u0430\u043C\u044B\u0435 \u0437\u0430\u043F\u0443\u0442\u0430\u043D\u043D\u044B\u0435 \u0434\u0435\u043B\u0430 \u0441\u043E\u0432\u0440\u0435\u043C\u0435\u043D\u043D\u043E\u0433\u043E \u041B\u043E\u043D\u0434\u043E\u043D\u0430.", "\u0421\u0435\u0437\u043E\u043D 1 \xB7 \u0421\u0435\u0440\u0438\u044F 1"],
    ["foundation0", "\u041E\u0441\u043D\u043E\u0432\u0430\u043D\u0438\u0435", "2021", "\u0424\u0430\u043D\u0442\u0430\u0441\u0442\u0438\u043A\u0430", "\u0413\u0440\u0443\u043F\u043F\u0430 \u0438\u0437\u0433\u043D\u0430\u043D\u043D\u0438\u043A\u043E\u0432 \u043F\u044B\u0442\u0430\u0435\u0442\u0441\u044F \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0437\u043D\u0430\u043D\u0438\u044F \u0447\u0435\u043B\u043E\u0432\u0435\u0447\u0435\u0441\u0442\u0432\u0430 \u043F\u043E\u0441\u043B\u0435 \u043F\u0430\u0434\u0435\u043D\u0438\u044F \u0438\u043C\u043F\u0435\u0440\u0438\u0438.", "\u0421\u0435\u0437\u043E\u043D 1 \xB7 \u0421\u0435\u0440\u0438\u044F 1"]
  ];
  var api = new KinoAPI({ relay: kpRoute, clientId: KP_CLIENT.id, clientSecret: KP_CLIENT.secret });
  var $ = (s) => document.querySelector(s);
  var main = $("main");
  var dialog = $("dialog");
  var body = $("#body");
  var esc = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  var secure2 = (url) => /^https:\/\//i.test(url || "") ? url : "";
  function typePoster(pic, info) {
    return info.startsWith("\u0421\u0435\u0437\u043E\u043D") ? "art/" + pic.slice(0, -1) + "-poster.webp" : "";
  }
  var demos = db2.map(([pic, title, year, genre, plot, info, pct], i) => ({ id: i + 1, poster: typePoster(pic, info), img: "art/" + pic + ".webp", title, year, genre, plot, info, pct, type: info.startsWith("\u0421\u0435\u0437\u043E\u043D") ? "serial" : "movie" }));
  var normalize = (x) => {
    var _a;
    return { ...x, originalTitle: (_a = x.title.split(" / ")[1]) == null ? void 0 : _a.trim(), title: x.title.split(" / ")[0], poster: secure2(x.posters.big), img: secure2(x.posters.wide) || secure2(x.posters.big), genre: x.genres.map((g) => g.title).join(", ") };
  };
  var live = api.hasSession();
  var page = 0;
  var run = 0;
  var task = 0;
  var controller;
  var stream;
  var localURL;
  var timer;
  var folder;
  var query = "";
  var stop = () => {
  };
  var saved = new Set(JSON.parse(localStorage.getItem("frame.demo") || "[]"));
  var items = /* @__PURE__ */ new Map();
  function close() {
    task++;
    controller == null ? void 0 : controller.abort();
    stop();
    stop = () => {
    };
    stream == null ? void 0 : stream.destroy();
    stream = null;
    const v = $("video");
    if (v) {
      v.pause();
      v.removeAttribute("src");
      v.load();
    }
    if (localURL) URL.revokeObjectURL(localURL);
    localURL = null;
    dialog.close();
    body.replaceChildren();
    dialog.className = "";
  }
  function show(html, player2 = false) {
    close();
    body.innerHTML = html;
    dialog.className = player2 ? "player" : "";
    dialog.showModal();
    dialog.scrollTop = 0;
    (body.querySelector("button") || $("#close")).focus({ preventScroll: true });
    return task;
  }
  function notice(msg) {
    clearTimeout(timer);
    $("#toast").textContent = msg;
    timer = setTimeout(() => $("#toast").textContent = "", 3200);
  }
  var box = (title, text2, buttons = "") => `<div class="box"><h2>${esc(title)}</h2><p>${esc(text2)}</p><div class="actions">${buttons}</div></div>`;
  var btn = (a, t, c = "") => `<button class="${c}" data-act="${a}">${t}</button>`;
  var meta = (x) => [validRating(x.kpRating) ? "\u041A\u041F " + x.kpRating.toFixed(1) : validRating(x.imdbRating) ? "IMDb " + x.imdbRating.toFixed(1) : "", x.year, x.genre, x.info].filter(Boolean).map(esc).join("\u3000\xB7\u3000");
  function row(title, list3, grid = false, pairs = null, inlineSource = false) {
    if (!list3.length) return "";
    return `<section>${title ? "<h2>" + esc(title) + "</h2>" : ""}<div class="line ${grid ? "grid" : ""}">${list3.map((x, index) => {
      var _a, _b;
      const pair = pairs == null ? void 0 : pairs[index];
      const source = pair ? pair.kp && pair.gets ? "\u041A\u0438\u043D\u043E\u043F\u0430\u0431 \xB7 GetsTV" : pair.gets ? "GetsTV" : "\u041A\u0438\u043D\u043E\u043F\u0430\u0431" : "";
      const info = x.info || [x.year || ((_a = pair == null ? void 0 : pair.gets) == null ? void 0 : _a.year), x.genre].filter(Boolean).join(" \xB7 ");
      const caption = inlineSource ? [source, info].filter(Boolean).join(" \xB7 ") : info;
      if ((!pair || pair.kp) && !((_b = items.get(x.id)) == null ? void 0 : _b.resume)) items.set(x.id, x);
      return `<button class="card" ${pair ? 'data-match="' + index + '"' : 'data-detail="' + x.id + '"'}><div>${pair && !x.img ? '<div class="missingPoster">Frame</div>' : `<picture><source media="(max-width: 650px)" srcset="${esc(x.poster || x.img)}"><img loading="lazy" src="${esc(x.img)}" alt=""></picture>`}${rating(x)}${x.pct ? `<i><b style="width:${Math.min(x.pct, 100)}%"></b></i>` : ""}</div><span>${esc(x.title)}</span>${source && !inlineSource ? '<small class="sourceName">' + source + "</small>" : ""}<small>${esc(caption)}</small></button>`;
    }).join("")}</div></section>`;
  }
  var saveButton = (x) => `<button class="round" data-save="${x.id}" aria-label="${saved.has(x.id) ? "\u0423\u0431\u0440\u0430\u0442\u044C \u0438\u0437 \u041C\u043E\u0435\u0433\u043E" : "\u0412 \u041C\u043E\u0451"}">${saved.has(x.id) ? "\u2713" : "+"}</button>`;
  function hero(x) {
    var _a;
    if (!((_a = items.get(x.id)) == null ? void 0 : _a.resume)) items.set(x.id, x);
    return `<section class="hero"><img src="${esc(x.img)}" alt=""><div><h1>${esc(x.title)}</h1><div class="meta">${meta(x)}</div><p>${esc(x.plot)}</p><div class="actions"><button class="primary" data-play="${x.id}">\u25B6\u3000${x.pct ? "\u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C" : "\u0421\u043C\u043E\u0442\u0440\u0435\u0442\u044C"}</button><button data-detail="${x.id}" class="detail"><span>\u24D8</span> ${live && x.type === "serial" ? "\u041F\u043E\u0434\u0440\u043E\u0431\u043D\u0435\u0435 \u0438 \u0441\u0435\u0440\u0438\u0438" : "\u041F\u043E\u0434\u0440\u043E\u0431\u043D\u0435\u0435"}</button>${saveButton(x)}</div></div></section>`;
  }
  var list2 = async (path, params = {}) => parsePage(await api.get(path, { perpage: 32, ...params }), parseListItem).items.map(normalize);
  var sorts = [["-updated", "\u041E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u044F"], ["-created", "\u0414\u043E\u0431\u0430\u0432\u043B\u0435\u043D\u0438\u044F"], ["-views", "\u041F\u043E\u043F\u0443\u043B\u044F\u0440\u043D\u043E\u0435"], ["-year", "\u041F\u043E \u0433\u043E\u0434\u0430\u043C"], ["-kinopoisk_rating", "\u0420\u0435\u0439\u0442\u0438\u043D\u0433 \u041A\u0438\u043D\u043E\u043F\u043E\u0438\u0441\u043A\u0430"], ["-imdb_rating", "\u0420\u0435\u0439\u0442\u0438\u043D\u0433 IMDb"]];
  var categories = { 1: "movie", 2: "serial", 5: "cartoons", 6: "tvshow" };
  var titles = { movie: "\u0424\u0438\u043B\u044C\u043C\u044B", serial: "\u0421\u0435\u0440\u0438\u0430\u043B\u044B", cartoons: "\u041C\u0443\u043B\u044C\u0442\u0438\u043A\u0438", tvshow: "\u0428\u043E\u0443" };
  var filterDefaults = () => ({ sort: "-updated", genre: "", year: "", country: "", rating: "" });
  var filterKey = (section2) => "frame.catalog.filters.v1." + section2;
  function restoreFilters(section2) {
    const f = filterDefaults();
    try {
      const saved2 = JSON.parse(localStorage.getItem(filterKey(section2)));
      if (!saved2 || typeof saved2 !== "object") return f;
      if (sorts.some(([key8]) => key8 === saved2.sort)) f.sort = saved2.sort;
      const genre = section2 === "cartoons" ? /^(movie|serial)$/ : /^[1-9]\d{0,7}$/;
      if (typeof saved2.genre === "string" && genre.test(saved2.genre)) f.genre = saved2.genre;
      const current2 = (/* @__PURE__ */ new Date()).getFullYear();
      if (typeof saved2.year === "string" && /^\d{4}(?:-\d{4})?$/.test(saved2.year)) {
        const [start2, end] = saved2.year.split("-").map(Number);
        if (start2 >= 1900 && start2 <= current2 && (end === void 0 || start2 % 10 === 0 && end === start2 + 9)) f.year = saved2.year;
      }
      if (typeof saved2.country === "string" && /^[1-9]\d{0,7}$/.test(saved2.country)) {
        f.country = saved2.country;
        f.countryTitle = typeof saved2.countryTitle === "string" ? saved2.countryTitle.slice(0, 80) : "";
      }
      if (["6", "7", "8"].includes(saved2.rating)) f.rating = saved2.rating;
    } catch {
    }
    return f;
  }
  var filters = Object.fromEntries(Object.keys(titles).map((k) => [k, restoreFilters(k)]));
  var demoFilters = Object.fromEntries(Object.keys(titles).map((k) => [k, filterDefaults()]));
  function saveFilters(f) {
    if (!live) return;
    const key8 = filterKey(categories[page]);
    try {
      if (f.sort === "-updated" && !f.genre && !f.year && !f.country && !f.rating) localStorage.removeItem(key8);
      else localStorage.setItem(key8, JSON.stringify(f));
    } catch {
    }
  }
  var countryOptions;
  function filterParams(f) {
    const params = {};
    if (f.year) params.year = f.year;
    if (f.country) params.country = f.country;
    if (f.rating) params["conditions[]"] = "kinopoisk_rating>=" + f.rating;
    return params;
  }
  function catalogExtras(f, n) {
    const toggle2 = $(".extraToggle"), form = $(".catalogExtras");
    const year = form.elements.year, country = form.elements.country, rating2 = form.elements.rating;
    const current2 = (/* @__PURE__ */ new Date()).getFullYear();
    for (let i = current2; i >= 1900; i -= 10) {
      const first = i - i % 10;
      year.add(new Option(first + "-\u0435", first + "-" + (first + 9)));
    }
    for (let i = current2; i >= 1900; i--) year.add(new Option(i, i));
    year.value = f.year;
    rating2.value = f.rating;
    const status = form.querySelector("small");
    let loading = false, ready = false;
    async function countries() {
      if (loading || ready) return;
      loading = true;
      country.disabled = true;
      status.textContent = "\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0430 \u0441\u0442\u0440\u0430\u043D\u2026";
      try {
        if (!countryOptions) {
          const rows = parseItems(await api.get("/countries"), parseGenre).filter((c) => c.id > 0 && c.title).sort((a, b) => a.title.localeCompare(b.title, "ru"));
          if (!rows.length) throw Error();
          countryOptions = rows;
        }
        if (n !== run) return;
        for (const c of countryOptions) country.add(new Option(c.title, c.id));
        country.value = f.country;
        status.textContent = "";
        country.disabled = false;
        ready = true;
      } catch {
        status.textContent = "\u0421\u043F\u0438\u0441\u043E\u043A \u0441\u0442\u0440\u0430\u043D \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D. \u041E\u0441\u0442\u0430\u043B\u044C\u043D\u044B\u0435 \u0444\u0438\u043B\u044C\u0442\u0440\u044B \u0440\u0430\u0431\u043E\u0442\u0430\u044E\u0442.";
      } finally {
        loading = false;
      }
    }
    toggle2.onclick = () => {
      form.hidden = !form.hidden;
      toggle2.setAttribute("aria-expanded", String(!form.hidden));
      if (!form.hidden) countries();
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      Object.assign(f, { year: year.value, country: country.disabled ? f.country : country.value, rating: rating2.value });
      if (!country.disabled) f.countryTitle = f.country ? country.selectedOptions[0].textContent : "";
      saveFilters(f);
      render(page);
    };
    form.onreset = (e) => {
      e.preventDefault();
      Object.assign(f, filterDefaults(), { countryTitle: "" });
      saveFilters(f);
      render(page);
    };
  }
  var validRating = (r) => r > 0 && r <= 10;
  function rating(x) {
    var _a;
    const imdb = ((_a = filters[categories[page]]) == null ? void 0 : _a.sort) === "-imdb_rating";
    const pairs = [["\u041A\u041F", x.kpRating], ["IMDb", x.imdbRating]];
    const r = (imdb ? pairs.reverse() : pairs).find(([, v]) => validRating(v));
    return r ? '<em class="score">' + r[0] + " " + r[1].toFixed(1) + "</em>" : "";
  }
  async function catalog(section2, n) {
    var _a;
    const f = (live ? filters : demoFilters)[section2], title = titles[section2], cartoons = section2 === "cartoons";
    const type = cartoons ? f.genre || "movie,serial" : section2;
    if (!live && (cartoons || type === "tvshow")) {
      main.innerHTML = "<h2>" + title + '</h2><p class="note">\u0412\u043E\u0439\u0434\u0438 \u0432 \u041A\u0438\u043D\u043E\u043F\u0430\u0431, \u0447\u0442\u043E\u0431\u044B \u043E\u0442\u043A\u0440\u044B\u0442\u044C \u0440\u0430\u0437\u0434\u0435\u043B \xAB' + title + '\xBB.</p><div class="tools">' + btn("account", "\u0412\u043E\u0439\u0442\u0438", "primary") + "</div>";
      return;
    }
    let genres2 = [], number = 1, total = 1, data = [];
    async function fetchPage(p) {
      if (!live) {
        const all = demos.filter((x) => x.type === type);
        genres2 = [...new Set(all.map((x) => x.genre))].map((title2) => ({ id: title2, title: title2 }));
        const result = all.filter((x) => !f.genre || x.genre === f.genre);
        return f.sort === "-year" ? result.sort((a, b) => b.year - a.year) : result;
      }
      const response = await api.get("/items", { type, sort: f.sort, ...filterParams(f), ...cartoons ? { genre: "23" } : f.genre ? { genre: f.genre } : {}, page: p, perpage: 32 });
      const parsed = parsePage(response, parseListItem);
      total = parsed.pagination.total;
      return parsed.items.map(normalize);
    }
    const [rows, lookup2] = await Promise.all([fetchPage(1), live && !cartoons ? api.get("/genres", { type }).catch(() => null) : null]);
    if (n !== run) return;
    data = rows;
    if (live) {
      genres2 = parseItems(lookup2 || {}, parseGenre).filter((g) => g.id && g.title);
      if (!genres2.length) genres2 = [...new Map(rows.flatMap((x) => x.genres).filter((g) => g.id).map((g) => [g.id, g])).values()];
    }
    const groups = { genre: cartoons ? [["", "\u0412\u0441\u0435"], ["movie", "\u041C\u0443\u043B\u044C\u0442\u0444\u0438\u043B\u044C\u043C\u044B"], ["serial", "\u041C\u0443\u043B\u044C\u0442\u0441\u0435\u0440\u0438\u0430\u043B\u044B"]] : [["", "\u0412\u0441\u0435 \u0436\u0430\u043D\u0440\u044B"], ...genres2.map((g) => [String(g.id), g.title])], sort: live ? sorts : [["-updated", "\u041F\u043E \u0443\u043C\u043E\u043B\u0447\u0430\u043D\u0438\u044E"], ["-year", "\u041F\u043E \u0433\u043E\u0434\u0430\u043C"]] };
    function control(key8, label) {
      var _a2;
      const options = groups[key8];
      return `<details><summary>${label} \xB7 ${esc(((_a2 = options.find(([id]) => id === f[key8])) == null ? void 0 : _a2[1]) || "\u0412\u044B\u0431\u0440\u0430\u043D\u043E")}</summary><div>${options.map(([id, text2]) => `<button data-filter="${key8}" value="${esc(id)}" aria-pressed="${id === f[key8]}">${esc(text2)}</button>`).join("")}</div></details>`;
    }
    const active2 = [f.year.includes("-") ? f.year.slice(0, 4) + "-\u0435" : f.year, ((_a = countryOptions == null ? void 0 : countryOptions.find((c) => String(c.id) === f.country)) == null ? void 0 : _a.title) || f.country && (f.countryTitle || "\u0421\u0442\u0440\u0430\u043D\u0430 " + f.country), f.rating && "\u041A\u041F \u043E\u0442 " + f.rating].filter(Boolean);
    const extra = live ? `<button class="extraToggle" aria-expanded="false" aria-controls="catalogExtras">${esc(active2.join(" \xB7 ") || "\u0415\u0449\u0451 \u0444\u0438\u043B\u044C\u0442\u0440\u044B")}</button>` : "";
    const panel = live ? `<form id="catalogExtras" class="catalogExtras" hidden>
 <label>\u0413\u043E\u0434<select name="year"><option value="">\u041B\u044E\u0431\u043E\u0439</option></select></label>
 <label>\u0421\u0442\u0440\u0430\u043D\u0430<select name="country"><option value="">\u0412\u0441\u0435 \u0441\u0442\u0440\u0430\u043D\u044B</option></select></label>
 <label>\u0420\u0435\u0439\u0442\u0438\u043D\u0433 \u041A\u0438\u043D\u043E\u043F\u043E\u0438\u0441\u043A\u0430<select name="rating"><option value="">\u041B\u044E\u0431\u043E\u0439</option><option value="6">\u041E\u0442 6</option><option value="7">\u041E\u0442 7</option><option value="8">\u041E\u0442 8</option></select></label>
 <button type="submit" class="primary">\u041F\u0440\u0438\u043C\u0435\u043D\u0438\u0442\u044C</button><button type="reset">\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u0432\u0441\u0451</button>
 <small role="status"></small></form>` : "";
    main.innerHTML = "<h2>" + title + '</h2><div class="filters">' + control("genre", cartoons ? "\u0424\u043E\u0440\u043C\u0430\u0442" : "\u0416\u0430\u043D\u0440") + extra + control("sort", "\u0421\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u043A\u0430") + "</div>" + panel + '<div id="catalogGrid"></div><button id="more">\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u0435\u0449\u0451</button>' + (!live ? '<p class="note">\u0414\u0435\u043C\u043E\u043A\u0430\u0442\u0430\u043B\u043E\u0433 \xB7 \u0412\u043E\u0439\u0434\u0438 \u0434\u043B\u044F \u043F\u043E\u043B\u043D\u043E\u0433\u043E \u043A\u0430\u0442\u0430\u043B\u043E\u0433\u0430 \u0438 \u0440\u0435\u0439\u0442\u0438\u043D\u0433\u043E\u0432.</p>' : "");
    if (live) catalogExtras(f, n);
    const more = $("#more"), grid = $("#catalogGrid");
    grid.innerHTML = row("", data, true) || '<p class="note">\u041F\u043E \u044D\u0442\u043E\u043C\u0443 \u0444\u0438\u043B\u044C\u0442\u0440\u0443 \u043D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u043D\u0430\u0448\u043B\u043E\u0441\u044C.</p>';
    more.hidden = number >= total || !data.length;
    more.onclick = async () => {
      more.disabled = true;
      more.textContent = "\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0430\u2026";
      try {
        const next = await fetchPage(number + 1);
        if (n !== run) return;
        number++;
        const fresh = next.filter((x) => !items.has(x.id));
        if (fresh.length) {
          const tmp = document.createElement("div");
          tmp.innerHTML = row("", fresh, true);
          grid.querySelector(".line").append(...tmp.querySelectorAll(".card"));
        }
        more.hidden = number >= total || !next.length;
        more.textContent = "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u0435\u0449\u0451";
      } catch {
        more.textContent = "\u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u044C \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0443";
      } finally {
        more.disabled = false;
      }
    };
    for (const d of main.querySelectorAll("details")) d.ontoggle = () => {
      if (d.open) {
        for (const other of main.querySelectorAll("details[open]")) if (other !== d) other.open = false;
      }
    };
    for (const button2 of main.querySelectorAll("[data-filter]")) button2.onclick = () => {
      f[button2.dataset.filter] = button2.value;
      saveFilters(f);
      render(page);
    };
  }
  document.addEventListener("pointerdown", (e) => {
    for (const d of main.querySelectorAll(".filters details[open]")) if (!d.contains(e.target)) d.open = false;
  });
  document.addEventListener("keydown", (e) => {
    if (dialog.open) return;
    const open = main.querySelector("details[open]");
    if (open && e.key === "Escape") {
      e.stopImmediatePropagation();
      open.open = false;
      open.querySelector("summary").focus();
    }
  });
  var progressDirty = false;
  var progressKey = "frame.recent.v1";
  function localRecent() {
    try {
      return JSON.parse(localStorage.getItem(progressKey) || "[]").filter((x) => x.id && x.time > 0);
    } catch {
      return [];
    }
  }
  var sync = progressSync(api, window.localStorage, remoteRecent);
  function syncSource(x, u) {
    var _a, _b;
    const { id, title, year, type, genre, kpRating, imdbRating } = x;
    return { owner: sync.session(), x: { id, title, year, type, genre, kpRating, imdbRating, img: (_a = secure2(x.img)) == null ? void 0 : _a.split("?")[0], poster: (_b = secure2(x.poster)) == null ? void 0 : _b.split("?")[0] }, u: { id: u.id, number: u.number, snumber: u.snumber || 0, duration: u.duration, markers: u.markers } };
  }
  function rememberPosition(x, u, time2, duration) {
    if (!x || !sync.current() || time2 <= 0) return;
    progressDirty = true;
    const recent2 = localRecent().filter((r) => r.id !== x.id);
    const at = Date.now();
    recent2.unshift({ ...syncSource(x, u).x, resume: u.id, number: u.number, season: u.snumber || 0, time: time2, at, local: true, finished: !!duration && time2 >= duration - 2, pct: duration ? 100 * time2 / duration : 0, info: u.snumber ? "\u0421\u0435\u0437\u043E\u043D " + u.snumber + " \xB7 \u0421\u0435\u0440\u0438\u044F " + u.number : "" });
    try {
      localStorage.setItem(progressKey, JSON.stringify(recent2.slice(0, 32)));
    } catch {
    }
    sync.save(x.id, u, time2, at);
  }
  async function remoteRecent() {
    const data = await api.get("/history", { page: 1, perpage: 50 });
    return parseHistory(data).map(({ item, media, time: time2, lastSeen }) => ({ ...normalize(item), resume: media.id, season: media.snumber, number: media.number, time: time2, at: lastSeen < 1e12 ? lastSeen * 1e3 : lastSeen, finished: !!media.duration && time2 >= media.duration - 2, pct: media.duration ? 100 * time2 / media.duration : 0, info: media.snumber ? "\u0421\u0435\u0437\u043E\u043D " + media.snumber + " \xB7 \u0421\u0435\u0440\u0438\u044F " + media.number : "" }));
  }
  async function history(includeFinished = false) {
    const remote = await remoteRecent().catch(() => []);
    return newest([...localRecent(), ...remote]).filter((x) => includeFinished || !x.finished).slice(0, 32);
  }
  window.addEventListener("online", () => sync.flush());
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) sync.flush();
  });
  setInterval(() => sync.flush(), 6e4);
  sync.flush();
  async function bookmarks() {
    var _a;
    const folders = parseItems(await api.get("/bookmarks"), parseBookmarkFolder);
    folder = (_a = folders.find((f) => f.title === "Frame")) == null ? void 0 : _a.id;
    if (!folder) {
      saved.clear();
      return [];
    }
    let all = [], n = 1, p;
    do {
      p = parsePage(await api.get("/bookmarks/" + folder, { page: n++, perpage: 50 }), parseListItem);
      all.push(...p.items.map(normalize));
    } while (n <= p.pagination.total && p.items.length);
    saved = new Set(all.map((x) => x.id));
    return all;
  }
  var saving = false;
  async function toggle(id) {
    var _a;
    if (saving) return;
    saving = true;
    try {
      if (live) {
        await bookmarks();
        if (!folder) {
          folder = Number((_a = (await api.get("/bookmarks/create", {}, { form: { title: "Frame" } })).folder) == null ? void 0 : _a.id);
          if (!folder) throw Error();
        }
        await api.get("/bookmarks/" + (saved.has(id) ? "remove-item" : "add"), {}, { form: { item: id, folder } });
      }
      if (saved.has(id)) saved.delete(id);
      else saved.add(id);
      if (!live) localStorage.setItem("frame.demo", JSON.stringify([...saved]));
      document.querySelectorAll('[data-save="' + id + '"]').forEach((b) => {
        b.textContent = saved.has(id) ? "\u2713" : "+";
        b.setAttribute("aria-label", saved.has(id) ? "\u0423\u0431\u0440\u0430\u0442\u044C \u0438\u0437 \u041C\u043E\u0435\u0433\u043E" : "\u0412 \u041C\u043E\u0451");
      });
      if (page === 3) render(3);
    } catch {
      show(box("\u0417\u0430\u043A\u043B\u0430\u0434\u043A\u0438", "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0441\u043F\u0438\u0441\u043E\u043A. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435."));
    } finally {
      saving = false;
    }
  }
  var tools = () => `<div class="tools">${btn("file", "\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u0432\u0438\u0434\u0435\u043E \u0441 \u0443\u0441\u0442\u0440\u043E\u0439\u0441\u0442\u0432\u0430")}${location.hostname === "appassets.androidplatform.net" ? "" : '<a href="offline/">\u041E\u0444\u043B\u0430\u0439\u043D-\u043F\u043B\u0435\u0435\u0440</a>'}</div>`;
  var searchRun = 0;
  var searchController;
  async function search() {
    searchController == null ? void 0 : searchController.abort();
    searchController = new AbortController();
    const signal = searchController.signal;
    const n = ++searchRun, t = $("#results"), q = query.replace(/\s+/g, " ");
    t.innerHTML = '<div id="primaryResults"></div><div id="reference"></div>';
    const primary = $("#primaryResults");
    const results = [], seen = /* @__PURE__ */ new Set();
    const more = document.createElement("button");
    primary.after(more);
    more.hidden = true;
    lookup($("#reference"), q);
    if (!q) {
      primary.textContent = "\u0412\u0432\u0435\u0434\u0438 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0444\u0438\u043B\u044C\u043C\u0430, \u0441\u0435\u0440\u0438\u0430\u043B\u0430 \u0438\u043B\u0438 \u0448\u043E\u0443";
      return;
    }
    const useGets = getConnected();
    if (!live && !useGets) {
      const demo = demos.filter((x) => terms(q).some((v) => x.title.toLowerCase().includes(v.toLowerCase())));
      primary.innerHTML = row("\u0414\u0435\u043C\u043E", rankSearch(demo.map((kp) => ({ kp })), q).map((p) => p.kp), true);
      if (!demo.length) primary.textContent = "\u0414\u043B\u044F \u043F\u043E\u0438\u0441\u043A\u0430 \u0432 \u041A\u0438\u043D\u043E\u043F\u0430\u0431\u0435 \u0432\u043E\u0439\u0434\u0438 \u0432 \u0430\u043A\u043A\u0430\u0443\u043D\u0442";
      return;
    }
    const requests = live ? terms(q).map((title) => ({ title, page: 1 })) : [];
    const message = document.createElement("div");
    message.className = "searchMessage";
    message.setAttribute("role", "status");
    primary.after(message);
    let extra = [], pending2 = useGets, kpPending = live, kpFailed = false, getsFailed = false;
    let source = "", newest2 = true, visible2 = [], waitingForClose = false;
    const filters2 = document.createElement("div");
    filters2.className = "searchFilters";
    filters2.innerHTML = (live && useGets ? '<div role="group" aria-label="\u0418\u0441\u0442\u043E\u0447\u043D\u0438\u043A"><button data-provider="">\u0412\u0441\u0435</button><button data-provider="kp">\u041A\u0438\u043D\u043E\u043F\u0430\u0431</button><button data-provider="gets">GetsTV</button></div>' : "") + '<button class="sortSearch" aria-label="\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u043D\u043E\u0432\u044B\u0435"></button>';
    primary.before(filters2);
    const sort = filters2.querySelector(".sortSearch");
    filters2.onclick = (e) => {
      const button2 = e.target.closest("button");
      if (!button2) return;
      if (button2 === sort) newest2 = !newest2;
      else source = button2.dataset.provider;
      paint2();
    };
    primary.onclick = (e) => {
      const card = e.target.closest("[data-match]");
      if (card) openMatch(visible2[+card.dataset.match], source || void 0);
    };
    function paint2() {
      if (n !== searchRun) return;
      if (dialog.open) {
        if (!waitingForClose) dialog.addEventListener("close", () => {
          waitingForClose = false;
          paint2();
        }, { once: true });
        waitingForClose = true;
        return;
      }
      const pairs = useGets ? mergeResults(results, extra) : results.map((kp2) => ({ kp: kp2 }));
      const prev = primary.contains(document.activeElement) ? visible2[+document.activeElement.dataset.match] : null;
      visible2 = rankSearch(source ? pairs.filter((p) => p[source]) : pairs, q, newest2);
      for (const button2 of filters2.querySelectorAll("[data-provider]")) button2.setAttribute("aria-pressed", String(button2.dataset.provider === source));
      sort.setAttribute("aria-pressed", String(newest2));
      sort.textContent = "\u2193 \u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u043D\u043E\u0432\u044B\u0435";
      sort.hidden = pairs.length < 2;
      filters2.hidden = sort.hidden && !(live && useGets);
      primary.innerHTML = row(useGets ? "" : "\u041A\u0438\u043D\u043E\u043F\u0430\u0431", visible2.map((p) => p.kp || p.gets), true, useGets ? visible2 : null);
      if (prev) {
        const index = visible2.findIndex((p) => prev.kp && p.kp === prev.kp || prev.gets && p.gets === prev.gets);
        if (index >= 0) {
          const card = primary.querySelectorAll(".card")[index];
          card == null ? void 0 : card.focus({ preventScroll: true });
          card == null ? void 0 : card.scrollIntoView({ block: "nearest", inline: "nearest" });
        }
      }
      const kp = source !== "gets", gets2 = source !== "kp";
      const state = [kp && kpPending && "\u0418\u0449\u0435\u043C \u0432 \u041A\u0438\u043D\u043E\u043F\u0430\u0431\u0435\u2026", gets2 && pending2 && "\u0418\u0449\u0435\u043C \u0432 GetsTV\u2026", kp && kpFailed && "\u041A\u0438\u043D\u043E\u043F\u0430\u0431 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D.", gets2 && getsFailed && "GetsTV \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \xAB\u041C\u043E\u0451 \u2192 \u0418\u0441\u0442\u043E\u0447\u043D\u0438\u043A\u0438\xBB."].filter(Boolean);
      if (!visible2.length && !state.length) state.push(source === "gets" ? "\u0412 GetsTV \u043D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E" : !useGets || source === "kp" ? "\u0412 \u041A\u0438\u043D\u043E\u043F\u0430\u0431\u0435 \u043D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E" : "\u041D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E");
      message.textContent = state.join(" ");
      more.hidden = source === "gets" || !requests.length || kpPending;
    }
    if (useGets) {
      paint2();
      searchGets(q, signal).then((rows) => {
        extra = rows;
        if (rows.some((x) => !x.year)) setTimeout(() => {
          if (n !== searchRun || signal.aborted) return;
          const missing = mergeResults(results, extra).filter((p) => {
            var _a;
            return p.gets && !p.gets.year && !((_a = p.kp) == null ? void 0 : _a.year);
          });
          fillGetsYears(missing.map((p) => p.gets), signal, paint2);
        }, 600);
      }, () => {
        getsFailed = true;
      }).finally(() => {
        pending2 = false;
        paint2();
      });
    }
    if (!live) return;
    async function load2() {
      more.disabled = true;
      more.textContent = "\u0418\u0449\u0435\u043C\u2026";
      if (!useGets && !results.length) primary.textContent = "\u0418\u0449\u0435\u043C \u0432 \u041A\u0438\u043D\u043E\u043F\u0430\u0431\u0435\u2026";
      const pages = await Promise.allSettled(requests.map(async (r) => {
        const data = await api.get("/items/search", { q: r.title, field: "title", page: r.page, perpage: 32 }, { signal });
        return parsePage(data, parseListItem);
      }));
      if (n !== searchRun) return;
      let failed = false;
      for (let i = 0; i < pages.length; i++) {
        const p = pages[i], r = requests[i];
        if (p.status === "rejected") {
          failed = true;
          continue;
        }
        for (const x of p.value.items) if (!seen.has(x.id)) {
          seen.add(x.id);
          results.push(normalize(x));
        }
        r.done = !p.value.items.length || r.page >= p.value.pagination.total;
        r.page++;
      }
      for (let i = requests.length - 1; i >= 0; i--) if (requests[i].done) requests.splice(i, 1);
      kpPending = false;
      kpFailed = failed;
      paint2();
      more.disabled = false;
      more.textContent = failed ? "\u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u044C \u043F\u043E\u0438\u0441\u043A" : "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u0435\u0449\u0451";
    }
    more.onclick = load2;
    await load2();
  }
  var myPane = "favorites";
  var homeController;
  function personalRow(title, data, section2, grid, resume = null) {
    const extra = localGets(section2).filter((x) => !resume || !x.finished && resume.visible("gets", x));
    if (!extra.length) return row(title, data, grid);
    const pairs = mergeResults(data, extra);
    if (section2 === "recent") pairs.sort((a, b) => {
      var _a, _b, _c, _d;
      return Math.max(((_a = b.gets) == null ? void 0 : _a.at) || 0, ((_b = b.kp) == null ? void 0 : _b.at) || 0) - Math.max(((_c = a.gets) == null ? void 0 : _c.at) || 0, ((_d = a.kp) == null ? void 0 : _d.at) || 0);
    });
    const visible2 = pairs.map((p) => p.kp && (!p.gets || section2 !== "recent" || p.kp.at >= p.gets.at) ? p.kp : p.gets);
    const template = document.createElement("template");
    template.innerHTML = row(title, visible2, grid, pairs, true);
    template.content.querySelectorAll("[data-match]").forEach((el, i) => {
      const pair = pairs[i];
      if (pair.kp) items.set(pair.kp.id, pair.kp);
      el.removeAttribute("data-match");
      el.dataset.personal = String(personalItems.length);
      el.dataset.identity = pair.kp ? "kp:" + pair.kp.id : "gets:" + pair.gets.id;
      personalItems.push({ pair, key: section2 === "recent" ? visible2[i] === pair.gets ? "gets" : "kp" : preferred(pair) });
    });
    return template.innerHTML;
  }
  var personalItems = [];
  async function render(i = 0) {
    homeController == null ? void 0 : homeController.abort();
    personalItems = [];
    if (page !== 3) myPane = "favorites";
    searchController == null ? void 0 : searchController.abort();
    const n = ++run;
    searchRun++;
    progressDirty = false;
    page = i;
    items.clear();
    scrollTo(0, 0);
    $("#account").textContent = live || getConnected() ? "\u0410\u043A\u043A\u0430\u0443\u043D\u0442" : "\u0412\u043E\u0439\u0442\u0438";
    document.querySelectorAll("nav button").forEach((b) => b.classList.toggle("active", i === +b.dataset.tab));
    main.className = i ? "page" : "";
    main.innerHTML = '<div class="page note">\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0430\u2026</div>';
    if (i === 4) {
      main.innerHTML = '<input aria-label="\u041F\u043E\u0438\u0441\u043A" placeholder="\u0424\u0438\u043B\u044C\u043C \u0438\u043B\u0438 \u0441\u0435\u0440\u0438\u0430\u043B" type="search"><div id="results"></div>';
      const input = $("main input");
      input.value = query;
      input.focus();
      let timeout;
      input.oninput = () => {
        query = input.value.trim();
        searchRun++;
        searchController == null ? void 0 : searchController.abort();
        clearTimeout(timeout);
        timeout = setTimeout(() => {
          if (n === run) search();
        }, 320);
      };
      searchTools(input, $("#results"), { titles: demos.map((x) => x.title) });
      search();
      return;
    }
    try {
      let html = "", after = () => {
      };
      if (i === 0) {
        const resume = resumeList(live ? sync.session() : "demo", getsOwner());
        const shown = (x) => resume.visible("kp", x);
        let favorites = [], allHistory = [];
        let recent2 = demos.slice(1, 5), popular = demos.slice(5), fresh = demos.slice(0, 5), top = demos[0];
        if (live) {
          ;
          [allHistory, popular, fresh, favorites] = await Promise.all([history(true).catch(() => []), list2("/items/popular", { type: "movie,serial" }), list2("/items/fresh", { type: "movie,serial" }).catch(() => []), bookmarks().catch(() => [])]);
          if (n !== run) return;
          recent2 = allHistory.filter((x) => !x.finished);
          top = recent2.find(shown) || popular.find(shown) || fresh.find(shown) || popular[0] || fresh[0] || recent2[0];
          if (!top) throw Error();
          if (!top.plot) try {
            const d = await details(top.id);
            top = { ...top, plot: d.plot, img: d.img || top.img };
          } catch {
          }
        }
        if (n !== run) return;
        const small = matchMedia("(max-width:650px)").matches;
        const rows = {
          recommendations: () => live ? row("\u0414\u043B\u044F \u0432\u0430\u0441", recommendations([...popular, ...fresh], favorites, allHistory)) : "",
          resume: () => '<div id="resumeList">' + personalRow("\u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440", live || !getConnected() ? recent2.filter(shown) : [], "recent", false, resume) + "</div>",
          series: () => live ? '<section id="newSeries" hidden></section>' : "",
          popular: () => row(small ? "\u0421\u0442\u043E\u0438\u0442 \u043F\u043E\u0441\u043C\u043E\u0442\u0440\u0435\u0442\u044C" : "\u0421\u0435\u0439\u0447\u0430\u0441 \u0441\u043C\u043E\u0442\u0440\u044F\u0442", small && !live ? demos.filter((x) => x.poster && x !== top) : popular),
          fresh: () => row("\u041D\u043E\u0432\u0438\u043D\u043A\u0438", fresh)
        };
        html = hero(top) + layout().filter((r) => r.visible).map((r) => rows[r.id]()).join("");
        after = () => {
          function refreshHero() {
            const first = live && recent2.find(shown);
            const pick = first || [top, ...popular, ...fresh].find(shown) || top;
            mobile(pick.id === top.id ? top : pick, popular.filter(shown), fresh.filter(shown));
          }
          refreshHero();
          resume.mount($("#resumeList"), (d) => d.personal !== void 0 ? personalItems[+d.personal].pair : { kp: recent2.find((x) => x.id === +d.detail) }, refreshHero);
          if (!$("#newSeries")) return;
          homeController = new AbortController();
          newSeries($("#newSeries"), {
            bookmarks: () => favorites,
            history: () => allHistory,
            details,
            signal: homeController.signal,
            open: (id, season, episode) => {
              const x = favorites.find((r) => r.id === id);
              if (x && !items.has(id)) items.set(id, x);
              detail(id, false, null, false, { season, episode });
            }
          });
        };
      } else if (i === 3) {
        let pickPane = function(key8) {
          if (libraryDirty && ["favorites", "history"].includes(key8)) {
            myPane = key8;
            return render(3);
          }
          myPane = key8;
          if (key8 === "sources") mountSources($("#sources"), { kpConnected: live, account, changed: () => {
            query = "";
            if (page === 3 && myPane === "sources") {
              for (const host of [$("#library"), $("#recent")]) host.replaceChildren();
              libraryDirty = true;
            }
            $("#account").textContent = live || getConnected() ? "\u0410\u043A\u043A\u0430\u0443\u043D\u0442" : "\u0412\u043E\u0439\u0442\u0438";
          } });
          for (const el of main.querySelectorAll("[data-pane]")) el.hidden = el.dataset.pane !== key8;
          for (const el of main.querySelectorAll("[data-mine]")) el.setAttribute("aria-pressed", el.dataset.mine === key8);
        };
        main.innerHTML = `<div class="myTitle"><h2>\u041C\u043E\u0451</h2><button data-mine="sources">\u0418\u0441\u0442\u043E\u0447\u043D\u0438\u043A\u0438</button>
 ${live ? '<button data-mine="dates" aria-label="\u041A\u0430\u043B\u0435\u043D\u0434\u0430\u0440\u044C \u0441\u0435\u0440\u0438\u0439" title="\u041A\u0430\u043B\u0435\u043D\u0434\u0430\u0440\u044C \u0441\u0435\u0440\u0438\u0439"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="4"/><path d="M7 3v4m10-4v4M3 11h18"/></svg></button>' : ""}
 <button data-mine="settings" aria-label="\u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438" title="\u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438"><svg viewBox="0 0 24 24"><path d="M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="9" cy="18" r="2"/></svg></button></div>
 <div class="myTabs" role="group" aria-label="\u041C\u043E\u0451"><button data-mine="favorites">\u0418\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0435</button><button data-mine="history">\u0418\u0441\u0442\u043E\u0440\u0438\u044F</button><button data-mine="downloads">\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0438<i></i></button></div>
 <div data-pane="favorites" id="library"><p class="note">\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0430\u2026</p></div>
 <div data-pane="history" id="recent"><p class="note">\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0430\u2026</p></div>
 <div data-pane="downloads"><section id="jobs" hidden><h3>\u0412 \u043E\u0447\u0435\u0440\u0435\u0434\u0438</h3><small>\u041F\u043E\u043A\u0430 \u0438\u0434\u0451\u0442 \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0430, \u043E\u0441\u0442\u0430\u0432\u044C \u0432\u043A\u043B\u0430\u0434\u043A\u0443 \u043E\u0442\u043A\u0440\u044B\u0442\u043E\u0439.</small></section><section id="trip"></section><section id="shelf"><h3>\u041E\u0444\u043B\u0430\u0439\u043D-\u0431\u0438\u0431\u043B\u0438\u043E\u0442\u0435\u043A\u0430</h3><small id="shelfInfo"></small><div id="autoCopies"></div><div id="checkCopies"></div><div id="copies"></div></section>${tools()}</div>
 <div data-pane="sources"><section id="sources"></section></div>
 <div data-pane="dates"><div id="dateAnchor"></div></div>
 <div data-pane="settings"><section id="updates"></section><section id="health"></section><section id="homeLayout"></section></div>`;
        let libraryDirty = false;
        for (const el of main.querySelectorAll("[data-mine]")) el.onclick = () => pickPane(el.dataset.mine);
        pickPane(requestedUpdate ? "settings" : !navigator.onLine ? "downloads" : myPane);
        updates($("#updates"), () => {
          if (exporting() || jobs.some((j) => !j.record && activeJob(j))) return "\u0414\u043E\u0436\u0434\u0438\u0441\u044C \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043D\u0438\u044F \u0437\u0430\u043F\u0438\u0441\u0438 MP4 \u043D\u0430 \u0434\u0438\u0441\u043A.";
          if (jobs.some((j) => j.state === "active" || j.state === "queued")) return "\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u043F\u043E\u0441\u0442\u0430\u0432\u044C \u0432\u0441\u0435 \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0438 \u043D\u0430 \u043F\u0430\u0443\u0437\u0443 \u0438\u043B\u0438 \u0434\u043E\u0436\u0434\u0438\u0441\u044C \u0438\u0445 \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043D\u0438\u044F.";
        }, requestedUpdate);
        requestedUpdate = false;
        health.mount($("#health"));
        editLayout($("#homeLayout"));
        updateJobs();
        drawShelf();
        trip($("#trip"), {
          live,
          account,
          detail: details,
          voiceKey,
          voicePref,
          sync: syncSource,
          sources: async () => (await Promise.all([history(true), bookmarks().catch(() => []), list2("/items/popular", { type: "movie" }).catch(() => [])])).flat(),
          links: async (mid, signal) => parseMediaLinks(await api.get("/items/media-links", { mid }, { signal })).files,
          voiceLabel: (a, i2) => [a.authorTitle || a.typeTitle, audioLang(a.lang), a.codec].filter(Boolean).join(" \xB7 ") || "\u0414\u043E\u0440\u043E\u0436\u043A\u0430 " + (i2 + 1),
          enqueue: async (plan2) => {
            var _a, _b;
            await loaded;
            await addBatch(plan2.map((o) => o.record));
            (_b = (_a = navigator.storage) == null ? void 0 : _a.persist) == null ? void 0 : _b.call(_a).catch(() => {
            });
            plan2.forEach((o) => queueLocal(o.record, o.url));
            pump();
          }
        });
        if (live) calendarShelf($("#dateAnchor"));
        if (!navigator.onLine) {
          $("#library").innerHTML = $("#recent").innerHTML = '<p class="note">\u0411\u0435\u0437 \u0441\u0435\u0442\u0438 \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u044B \xAB\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0438\xBB.</p>';
          return;
        }
        const fill = async (selector, source, empty) => {
          const data = await source.catch(() => null);
          if (n !== run) return;
          const show2 = personalRow("", data || [], selector === "#recent" ? "recent" : "favorites", true);
          $(selector).innerHTML = show2 || '<p class="note">' + (data === null ? "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u0441\u043F\u0438\u0441\u043E\u043A." : empty) + "</p>";
        };
        await Promise.all([
          fill("#library", live ? bookmarks() : Promise.resolve(getConnected() ? [] : demos.filter((x) => saved.has(x.id))), "\u041D\u0430\u0436\u043C\u0438 \xAB+\xBB \u043D\u0430 \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0435, \u0447\u0442\u043E\u0431\u044B \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0435\u0451 \u0437\u0434\u0435\u0441\u044C."),
          fill("#recent", live ? history(true) : Promise.resolve([]), live || getConnected() ? "\u0417\u0434\u0435\u0441\u044C \u043F\u043E\u044F\u0432\u044F\u0442\u0441\u044F \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0435\u043D\u043D\u044B\u0435 \u0444\u0438\u043B\u044C\u043C\u044B \u0438 \u0441\u0435\u0440\u0438\u0430\u043B\u044B." : "\u0412\u043E\u0439\u0434\u0438 \u0432 \u041A\u0438\u043D\u043E\u043F\u0430\u0431, \u0447\u0442\u043E\u0431\u044B \u0443\u0432\u0438\u0434\u0435\u0442\u044C \u0438\u0441\u0442\u043E\u0440\u0438\u044E.")
        ]);
        return;
      } else {
        await catalog(categories[i], n);
        return;
      }
      if (n === run) main.innerHTML = html + (!live ? '<p class="note">\u0414\u0435\u043C\u043E\u043A\u0430\u0442\u0430\u043B\u043E\u0433 \xB7 ' + (getConnected() ? "\u0414\u043B\u044F \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0430 GetsTV \u043E\u0442\u043A\u0440\u043E\u0439 \u043F\u043E\u0438\u0441\u043A." : "\u0412\u043E\u0439\u0434\u0438 \u0432 \u041A\u0438\u043D\u043E\u043F\u0430\u0431 \u0434\u043B\u044F \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0430 \u0438 \u0441\u0438\u043D\u0445\u0440\u043E\u043D\u0438\u0437\u0430\u0446\u0438\u0438.") + "</p>" : "");
      if (n === run) after();
    } catch {
      if (i === 3 && $("#library")) return;
      if (n === run) main.innerHTML = box("\u041A\u0430\u0442\u0430\u043B\u043E\u0433 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D", "\u041F\u0440\u043E\u0432\u0435\u0440\u044C \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435 \u043A \u041A\u0438\u043D\u043E\u043F\u0430\u0431\u0443 \u0438\u043B\u0438 \u0432\u043E\u0439\u0434\u0438 \u0437\u0430\u043D\u043E\u0432\u043E.", btn("retry", "\u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u044C") + btn("account", "\u0410\u043A\u043A\u0430\u0443\u043D\u0442"));
    } finally {
      if (n === run) main.dispatchEvent(new Event("frameRendered"));
    }
  }
  function account() {
    show(box(live ? "\u041A\u0438\u043D\u043E\u043F\u0430\u0431" : "\u0412\u0445\u043E\u0434 \u0432 \u041A\u0438\u043D\u043E\u043F\u0430\u0431", live ? "\u0417\u0430\u043A\u043B\u0430\u0434\u043A\u0438 \u0441\u043E\u0445\u0440\u0430\u043D\u044F\u044E\u0442\u0441\u044F \u0432 \u043F\u0430\u043F\u043A\u0435 Frame. \u0412\u044B\u0445\u043E\u0434 \u0443\u0434\u0430\u043B\u0438\u0442 \u0441\u0435\u0430\u043D\u0441 \u043D\u0430 \u044D\u0442\u043E\u043C \u0443\u0441\u0442\u0440\u043E\u0439\u0441\u0442\u0432\u0435." : "\u0421\u0435\u0439\u0447\u0430\u0441 \u043E\u0442\u043A\u0440\u044B\u0442 \u0434\u0435\u043C\u043E\u043A\u0430\u0442\u0430\u043B\u043E\u0433. \u0414\u043B\u044F \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0430 \u0432\u043E\u0439\u0434\u0438 \u043F\u043E \u043A\u043E\u0434\u0443. \u0410\u043A\u043A\u0430\u0443\u043D\u0442 \u043E\u0441\u0442\u0430\u043D\u0435\u0442\u0441\u044F \u043D\u0430 \u044D\u0442\u043E\u043C \u0443\u0441\u0442\u0440\u043E\u0439\u0441\u0442\u0432\u0435 \u0434\u043E \u0432\u044B\u0445\u043E\u0434\u0430.", live ? btn("logout", "\u0412\u044B\u0439\u0442\u0438") : btn("login", "\u041F\u043E\u043B\u0443\u0447\u0438\u0442\u044C \u043A\u043E\u0434", "primary")) + (live ? '<div class="device"></div>' : "") + tools());
    if (live) settings(api, $(".device"));
  }
  async function login() {
    const n = show(box("\u0412\u0445\u043E\u0434", "\u0417\u0430\u043F\u0440\u0430\u0448\u0438\u0432\u0430\u0435\u043C \u043A\u043E\u0434\u2026"));
    controller = new AbortController();
    const signal = controller.signal;
    try {
      const ticket = await api.code({ signal });
      if (n !== task) return;
      body.innerHTML = box(ticket.user_code, "\u0412\u0432\u0435\u0434\u0438 \u043A\u043E\u0434 \u043D\u0430 " + ticket.verification_uri + " \u0438 \u0432\u0435\u0440\u043D\u0438\u0441\u044C \u0441\u044E\u0434\u0430. \u041D\u0438\u043A\u043E\u043C\u0443 \u043D\u0435 \u043F\u0435\u0440\u0435\u0434\u0430\u0432\u0430\u0439 \u043A\u043E\u0434.", `<a class="primary" rel="noopener noreferrer" target="_blank" href="${esc(ticket.verification_uri)}">\u0410\u043A\u0442\u0438\u0432\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u0443\u0441\u0442\u0440\u043E\u0439\u0441\u0442\u0432\u043E</a>`);
      body.querySelector("a").focus();
      await api.poll(ticket, { signal });
      if (n !== task) return;
      sync.reset();
      localStorage.removeItem(progressKey);
      live = true;
      saved.clear();
      query = "";
      close();
      render();
    } catch {
      if (n === task) body.innerHTML = box("\u0412\u0445\u043E\u0434 \u043D\u0435 \u0432\u044B\u043F\u043E\u043B\u043D\u0435\u043D", "\u041F\u0440\u043E\u0432\u0435\u0440\u044C \u0434\u043E\u0441\u0442\u0443\u043F \u043A \u041A\u0438\u043D\u043E\u043F\u0430\u0431\u0443 \u0438 \u0437\u0430\u043F\u0440\u043E\u0441\u0438 \u043D\u043E\u0432\u044B\u0439 \u043A\u043E\u0434.", btn("login", "\u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u044C"));
    }
  }
  async function details(id, signal) {
    const raw = await api.get("/items/" + id, { nolinks: 1 }, { signal });
    const x = normalize(parseItemDetail(raw)), item = raw.item || raw;
    const units = [...item.videos || [], ...(item.seasons || []).flatMap((s) => s.episodes || [])];
    const source = new Map(units.map((u) => [Number(u.id), u]));
    for (const u of [...x.videos, ...x.seasons.flatMap((s) => s.episodes)]) u.markers = markers(source.get(u.id) || {});
    return x;
  }
  async function openMatch(pair, key8 = preferred(pair), fallback = true, trackId = null) {
    if (key8 === "kp") return detail(pair.kp.id, false, pair, fallback);
    const n = show(box("GetsTV", "\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0430\u2026"));
    controller = new AbortController();
    try {
      await getsCard(pair, { body, trackId, signal: controller.signal, esc, open: openMatch, play: player, changed: () => {
        progressDirty = true;
      }, transition: async (load2) => {
        const owner2 = show(box("GetsTV", "\u041F\u043E\u043B\u0443\u0447\u0430\u0435\u043C \u0432\u0438\u0434\u0435\u043E\u2026"));
        controller = new AbortController();
        try {
          await load2(controller.signal);
        } catch {
          if (owner2 === task) show(box("GetsTV", "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043E\u0442\u043A\u0440\u044B\u0442\u044C \u0441\u0435\u0440\u0438\u044E. \u041F\u043E\u043F\u0440\u043E\u0431\u0443\u0439 \u0435\u0449\u0451 \u0440\u0430\u0437."));
        }
      } });
    } catch {
      if (n !== task) return;
      if (pair.kp && fallback) return openMatch(pair, "kp", false);
      show(box("GetsTV", "\u0412\u0438\u0434\u0435\u043E \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435 \u0432 \xAB\u041C\u043E\u0451 \u2192 \u0418\u0441\u0442\u043E\u0447\u043D\u0438\u043A\u0438\xBB."));
      attachPicker(body.querySelector(".box"), pair, key8, openMatch);
    }
  }
  async function detail(id, play = false, pair = null, fallback = false, target = null) {
    var _a, _b, _c, _d;
    const n = show(box("\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0430\u2026", ""));
    try {
      let toggleVoices = function(on) {
        var _a2;
        voiceList.hidden = !on;
        voices.setAttribute("aria-expanded", on);
        if (on) (_a2 = voiceList.querySelector("[aria-pressed=true]")) == null ? void 0 : _a2.focus();
      }, update = function() {
        resetDownloads == null ? void 0 : resetDownloads();
        toggleVoices(false);
        const u = units[selected];
        if (!u) return;
        const tracks = u.audios;
        active2 = tracks.find((a) => voiceKey(a) === pref2) || favoriteTrack(tracks, pref2) || chooseVoice(tracks, pref2);
        stateControl == null ? void 0 : stateControl(u, pref2, marks);
        const resume = u.watching.time > 0 && u.watching.status !== 1;
        const part2 = serial ? "\u0421\u0435\u0437\u043E\u043D " + u.snumber + " \xB7 \u0421\u0435\u0440\u0438\u044F " + u.number : "\u0427\u0430\u0441\u0442\u044C " + u.number;
        b.innerHTML = '<span><i class="playMark"></i> ' + (resume ? "\u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C" : "\u0421\u043C\u043E\u0442\u0440\u0435\u0442\u044C") + "</span>" + (multi ? "<small>" + part2 + "</small>" : "");
        voices.hidden = !tracks.length;
        if (active2) {
          voices.innerHTML = "<span>\u041E\u0437\u0432\u0443\u0447\u043A\u0438 \xB7 " + tracks.length + "</span><small>" + esc(active2.authorTitle || active2.typeTitle || audioLang(active2.lang) || "\u0414\u043E\u0440\u043E\u0436\u043A\u0430 " + active2.index) + "</small>";
          voiceList.replaceChildren(...tracks.map((a, i) => {
            const row2 = document.createElement("button");
            row2.textContent = titleOf(a, i);
            row2.setAttribute("aria-pressed", a === active2);
            row2.onclick = () => {
              var _a2;
              pref2 = voiceKey(a);
              try {
                localStorage.setItem("frame.voice." + id, pref2);
              } catch {
              }
              if (live && serial) {
                (_a2 = $(".calendarCard")) == null ? void 0 : _a2.remove();
                calendarCard($(".description h3"), x);
              }
              update();
              voices.focus({ preventScroll: true });
            };
            return row2;
          }));
        }
        if (rail) for (const card of rail.children) card.setAttribute("aria-pressed", +card.dataset.unit === selected);
      }, fill = function() {
        const season = units[selected].snumber;
        for (const s of body.querySelectorAll("[data-season]")) s.setAttribute("aria-pressed", +s.dataset.season === season);
        rail.innerHTML = units.map((u, i) => {
          var _a2;
          if (serial && u.snumber !== season) return "";
          const pic = secure2((_a2 = u.thumbnail) == null ? void 0 : _a2.replace(/^http:/i, "https:")), done = stateControl ? marks(u) ?? u.watching.status === 1 : u.watching.status === 1;
          const pct = done ? 100 : stateControl && marks(u) === false ? 0 : u.duration ? Math.min(100, 100 * u.watching.time / u.duration) : 0;
          const title = u.title.split(" / ")[0], name = (serial ? "\u0421\u0435\u0440\u0438\u044F " : "\u0427\u0430\u0441\u0442\u044C ") + u.number;
          return episodeTile({ i, number: u.number, pic, duration: u.duration, done, pct, name, title }, esc);
        }).join("");
        for (const img of rail.querySelectorAll("img")) {
          img.onerror = () => img.remove();
          if (img.complete && !img.naturalWidth) img.remove();
        }
        update();
        const current2 = rail.querySelector("[aria-pressed=true]");
        rail.scrollLeft = current2.offsetLeft - 8;
        binding.syncArrows();
      };
      let x = items.get(id), units = [], selected = 0;
      if (live) {
        const [d, merged, states] = await Promise.all([details(id), history(true), api.get("/watching", { id }).then(parseWatching).catch(() => [])]);
        if (n !== task) return;
        units = d.seasons.length ? d.seasons.flatMap((s) => s.episodes.map((e) => ({ ...e, snumber: s.number }))) : d.videos;
        if (!units.length && (pair == null ? void 0 : pair.gets) && fallback) return openMatch(pair, "gets", false);
        const recent2 = merged.find((r) => r.id === id);
        selected = selectUnit(units, recent2, states);
        if (target) {
          const idx = units.findIndex((u) => u.snumber === target.season && u.number === target.episode);
          if (idx >= 0) selected = idx;
        }
        if (recent2) x = { ...x, resume: recent2.resume, time: recent2.time, at: recent2.at };
        x = { ...x, ...d, img: d.img || (x == null ? void 0 : x.img), genre: d.genre || (x == null ? void 0 : x.genre) };
        items.set(id, x);
        if (play && units.length) return start(id, units[selected], void 0, units);
      } else if (play) return account();
      const extras = {
        1: [7.7, "\u041C\u0430\u0440\u043A \u0440\u0430\u0431\u043E\u0442\u0430\u0435\u0442 \u0432 \u043E\u0442\u0434\u0435\u043B\u0435 \u043E\u0431\u0440\u0430\u0431\u043E\u0442\u043A\u0438 \u0434\u0430\u043D\u043D\u044B\u0445 \u043A\u043E\u043C\u043F\u0430\u043D\u0438\u0438 Lumon. \u041F\u043E\u0441\u043B\u0435 \u043E\u043F\u0435\u0440\u0430\u0446\u0438\u0438 \u0435\u0433\u043E \u043E\u0444\u0438\u0441\u043D\u0430\u044F \u0438 \u0434\u043E\u043C\u0430\u0448\u043D\u044F\u044F \u0436\u0438\u0437\u043D\u0438 \u0440\u0430\u0437\u0434\u0435\u043B\u0435\u043D\u044B \u0434\u0430\u0436\u0435 \u0432 \u043F\u0430\u043C\u044F\u0442\u0438. \u0412\u0441\u0442\u0440\u0435\u0447\u0430 \u0441 \u0431\u044B\u0432\u0448\u0438\u043C \u043A\u043E\u043B\u043B\u0435\u0433\u043E\u0439 \u0437\u0430\u0441\u0442\u0430\u0432\u043B\u044F\u0435\u0442 \u041C\u0430\u0440\u043A\u0430 \u0432\u044B\u044F\u0441\u043D\u0438\u0442\u044C, \u0447\u0442\u043E \u043F\u0440\u043E\u0438\u0441\u0445\u043E\u0434\u0438\u0442 \u0437\u0430 \u0434\u0432\u0435\u0440\u044F\u043C\u0438 \u043E\u0442\u0434\u0435\u043B\u0430.", "\u0410\u0434\u0430\u043C \u0421\u043A\u043E\u0442\u0442, \u0411\u0440\u0438\u0442\u0442 \u041B\u0430\u0443\u044D\u0440, \u0414\u0436\u043E\u043D \u0422\u0443\u0440\u0442\u0443\u0440\u0440\u043E"],
        2: [0, "\u0417\u0435\u043C\u043B\u044F \u043F\u043E\u0441\u0442\u0435\u043F\u0435\u043D\u043D\u043E \u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u0441\u044F \u043D\u0435\u043F\u0440\u0438\u0433\u043E\u0434\u043D\u043E\u0439 \u0434\u043B\u044F \u0436\u0438\u0437\u043D\u0438. \u0411\u044B\u0432\u0448\u0438\u0439 \u043F\u0438\u043B\u043E\u0442 \u041A\u0443\u043F\u0435\u0440 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u044F\u0435\u0442\u0441\u044F \u043D\u0430 \u043F\u043E\u0438\u0441\u043A\u0438 \u043D\u043E\u0432\u043E\u0439 \u043F\u043B\u0430\u043D\u0435\u0442\u044B \u0438 \u043E\u0441\u0442\u0430\u0432\u043B\u044F\u0435\u0442 \u0434\u0435\u0442\u0435\u0439 \u0441 \u043D\u0430\u0434\u0435\u0436\u0434\u043E\u0439 \u043E\u0434\u043D\u0430\u0436\u0434\u044B \u0432\u0435\u0440\u043D\u0443\u0442\u044C\u0441\u044F. \u0412\u0434\u0430\u043B\u0435\u043A\u0435 \u043E\u0442 \u0434\u043E\u043C\u0430 \u0432\u0440\u0435\u043C\u044F \u0434\u043B\u044F \u043D\u0435\u0433\u043E \u0442\u0435\u0447\u0451\u0442 \u0438\u043D\u0430\u0447\u0435.", "\u041C\u044D\u0442\u0442\u044C\u044E \u041C\u0430\u043A\u043A\u043E\u043D\u0430\u0445\u0438, \u042D\u043D\u043D \u0425\u044D\u0442\u044D\u0443\u044D\u0439, \u0414\u0436\u0435\u0441\u0441\u0438\u043A\u0430 \u0427\u0435\u0441\u0442\u0435\u0439\u043D"],
        3: [8.5, "\u0412 1600 \u0433\u043E\u0434\u0443 \u043A\u043E\u0440\u0430\u0431\u043B\u044C \u0430\u043D\u0433\u043B\u0438\u0439\u0441\u043A\u043E\u0433\u043E \u0448\u0442\u0443\u0440\u043C\u0430\u043D\u0430 \u0414\u0436\u043E\u043D\u0430 \u0411\u043B\u044D\u043A\u0442\u043E\u0440\u043D\u0430 \u0442\u0435\u0440\u043F\u0438\u0442 \u043A\u0440\u0443\u0448\u0435\u043D\u0438\u0435 \u0443 \u0431\u0435\u0440\u0435\u0433\u043E\u0432 \u042F\u043F\u043E\u043D\u0438\u0438. \u041F\u043E\u043A\u0430 \u043A\u043D\u044F\u0437\u044C \u0422\u043E\u0440\u0430\u043D\u0430\u0433\u0430 \u0431\u043E\u0440\u0435\u0442\u0441\u044F \u0437\u0430 \u0432\u043B\u0430\u0441\u0442\u044C, \u043F\u0435\u0440\u0435\u0432\u043E\u0434\u0447\u0438\u0446\u0430 \u041C\u0430\u0440\u0438\u043A\u043E \u043F\u043E\u043C\u043E\u0433\u0430\u0435\u0442 \u0447\u0443\u0436\u0435\u0437\u0435\u043C\u0446\u0443 \u043E\u0441\u0432\u043E\u0438\u0442\u044C\u0441\u044F \u043F\u0440\u0438 \u0435\u0433\u043E \u0434\u0432\u043E\u0440\u0435."],
        4: [8.2, "\u0412 \u043C\u0430\u043B\u0435\u043D\u044C\u043A\u043E\u043C \u0412\u0438\u043D\u0434\u0435\u043D\u0435 \u043F\u0440\u043E\u043F\u0430\u0434\u0430\u0435\u0442 \u043C\u0430\u043B\u044C\u0447\u0438\u043A. \u041F\u043E\u043A\u0430 \u0431\u043B\u0438\u0437\u043A\u0438\u0435 \u0438\u0449\u0443\u0442 \u0435\u0433\u043E \u0432 \u043B\u0435\u0441\u0443 \u0438 \u043F\u0435\u0449\u0435\u0440\u0430\u0445, \u043D\u0435\u0441\u043A\u043E\u043B\u044C\u043A\u043E \u0441\u0435\u043C\u0435\u0439 \u043E\u0431\u043D\u0430\u0440\u0443\u0436\u0438\u0432\u0430\u044E\u0442 \u0441\u0432\u044F\u0437\u044C \u043C\u0435\u0436\u0434\u0443 \u0438\u0441\u0447\u0435\u0437\u043D\u043E\u0432\u0435\u043D\u0438\u0435\u043C \u0440\u0435\u0431\u0451\u043D\u043A\u0430 \u0438 \u0441\u043E\u0431\u044B\u0442\u0438\u044F\u043C\u0438 \u0442\u0440\u0438\u0434\u0446\u0430\u0442\u0438\u0442\u0440\u0451\u0445\u043B\u0435\u0442\u043D\u0435\u0439 \u0434\u0430\u0432\u043D\u043E\u0441\u0442\u0438."],
        6: [7.9],
        8: [8],
        10: [8.9],
        11: [7.6]
      };
      const [tv, plot, cast] = live ? [] : extras[id] || [];
      const ratings = [["\u041A\u0438\u043D\u043E\u043F\u043E\u0438\u0441\u043A", x.kpRating], ["IMDb", x.imdbRating], ["TVmaze", tv]].filter(([, v]) => v > 0 && v <= 10).map(([k, v]) => `<span>\u2605 ${v.toFixed(1)} <small>${k}</small></span>`).join("");
      const info = [["\u0420\u0435\u0436\u0438\u0441\u0441\u0451\u0440", (_a = x.director) == null ? void 0 : _a.join(", ")], ["\u0412 \u0440\u043E\u043B\u044F\u0445", ((_b = x.cast) == null ? void 0 : _b.join(", ")) || cast], ["\u0421\u0442\u0440\u0430\u043D\u0430", (_c = x.countries) == null ? void 0 : _c.join(", ")], ["\u041E\u0437\u0432\u0443\u0447\u043A\u0430", x.voice]].filter(([, v]) => v).map(([k, v]) => `<div><small>${k}</small> ${esc(v)}</div>`).join("");
      const serial = x.type === "serial" || !!((_d = x.seasons) == null ? void 0 : _d.length) || units.some((u) => u.snumber);
      const seasons = serial ? [...new Set(units.map((u) => u.snumber))] : [];
      const seasonChoices = seasons.length > 1 ? seasons : [];
      const picker = units.length && (serial || units.length > 1) ? chapters(seasonChoices, serial) : "";
      const multi = !!picker;
      const brief = [x.type === "tvshow" ? "\u0428\u043E\u0443" : serial ? "\u0421\u0435\u0440\u0438\u0430\u043B" : "\u0424\u0438\u043B\u044C\u043C", x.year, x.genre].filter(Boolean).join(" \xB7 ");
      body.innerHTML = `${x.img ? '<img class="cover" alt="" src="' + esc(x.img) + '">' : ""}<div class="box description"><h2>${esc(x.title)}</h2><small>${esc(brief)}</small><div class="ratings">${ratings}</div><div class="actions">${btn("go", live ? "\u25B6 \u0421\u043C\u043E\u0442\u0440\u0435\u0442\u044C" : "\u0412\u043E\u0439\u0442\u0438 \u0434\u043B\u044F \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0430", "primary")}<button id="voices" hidden aria-controls="voiceList" aria-expanded="false"></button>${saveButton(x)}${live && units.length ? btn("download", "\u2193 \u0421\u043A\u0430\u0447\u0430\u0442\u044C") : ""}</div><div id="voiceList" hidden></div><div class="downloads" hidden></div>${picker}<h3>\u0421\u044E\u0436\u0435\u0442</h3><p>${esc(plot || x.plot || "\u041E\u043F\u0438\u0441\u0430\u043D\u0438\u0435 \u043F\u043E\u043A\u0430 \u043E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0443\u0435\u0442.")}</p><div class="facts">${info}</div></div>`;
      attachPicker($(".description"), pair, "kp", openMatch);
      if (live && serial) calendarCard($(".description h3"), x);
      if (live) discovery($(".description"), x, { list: list2, row, active: () => n === task });
      const b = $("[data-act=go]"), voices = $("#voices"), voiceList = $("#voiceList"), rail = $(".episodes");
      const resetDownloads = downloadPicker(x, () => units[selected], serial ? units : [], () => active2, (a, i) => titleOf(a, i));
      let pref2 = voicePref(id), active2;
      let marks = localMarks(id);
      const refreshMark = () => {
        marks = localMarks(id);
        progressDirty = true;
        fill();
      };
      const stateControl = live && serial && rail ? episodeControls(rail, id, refreshMark) : null;
      const titleOf = (a, i) => [a.authorTitle || a.typeTitle || (!a.lang ? "\u0414\u043E\u0440\u043E\u0436\u043A\u0430 " + (i + 1) : ""), audioLang(a.lang), a.codec, a.channels ? a.channels + " \u043A\u0430\u043D." : ""].filter(Boolean).join(" \xB7 ");
      voices.onclick = () => {
        resetDownloads == null ? void 0 : resetDownloads();
        toggleVoices(voiceList.hidden);
      };
      voiceList.onkeydown = (e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          toggleVoices(false);
          voices.focus();
        }
      };
      const binding = rail && bindRail(rail);
      if (rail) {
        const cleanup = stop;
        stop = () => {
          binding.dispose();
          cleanup();
        };
        for (const s of body.querySelectorAll("[data-season]")) s.onclick = () => {
          if (units[selected].snumber === +s.dataset.season) return;
          selected = units.findIndex((u) => u.snumber === +s.dataset.season);
          fill();
        };
        rail.onclick = (e) => {
          const card = e.target.closest("[data-unit]");
          if (!card) return;
          if (selected === +card.dataset.unit) return b.click();
          selected = +card.dataset.unit;
          update();
          card.scrollIntoView({ block: "nearest", inline: "nearest" });
        };
        fill();
      } else update();
      b.onclick = () => live ? start(id, units[selected], active2, units, void 0, pair) : account();
      b.focus({ preventScroll: true });
      dialog.scrollTop = 0;
    } catch {
      if (n !== task) return;
      if ((pair == null ? void 0 : pair.gets) && fallback) return openMatch(pair, "gets", false);
      show(box("\u041E\u0448\u0438\u0431\u043A\u0430 \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0438", "\u041A\u0430\u0440\u0442\u043E\u0447\u043A\u0430 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u0430. \u041F\u043E\u043F\u0440\u043E\u0431\u0443\u0439 \u0435\u0449\u0451 \u0440\u0430\u0437."));
      attachPicker(body.querySelector(".box"), pair, "kp", openMatch);
    }
  }
  function sources(files) {
    return files.map((f) => {
      const hls = secure2(f.urls.hls) || secure2(f.urls.hls4) || secure2(f.urls.hls2), direct = secure2(f.urls.http);
      const height = Math.max(f.h, parseInt(f.quality) || 0, f.w >= 3800 || /4k|uhd/i.test(f.quality) ? 2160 : 0);
      return { hls, direct, label: [height >= 2160 ? "4K \xB7 2160p" : f.quality || f.h + "p", f.codec.toUpperCase()].join(" "), height };
    }).filter((f) => f.hls || f.direct).sort((a, b) => b.height - a.height);
  }
  var audioLang = (l) => ({ ru: "\u0420\u0443\u0441\u0441\u043A\u0438\u0439", rus: "\u0420\u0443\u0441\u0441\u043A\u0438\u0439", eng: "\u0410\u043D\u0433\u043B\u0438\u0439\u0441\u043A\u0438\u0439", en: "\u0410\u043D\u0433\u043B\u0438\u0439\u0441\u043A\u0438\u0439", uk: "\u0423\u043A\u0440\u0430\u0438\u043D\u0441\u043A\u0438\u0439" })[l] || l;
  var voiceKey = (a) => JSON.stringify([a.lang, a.authorId || a.authorTitle, a.typeId || a.typeTitle, a.codec, a.channels]);
  function voicePref(id) {
    try {
      return localStorage.getItem("frame.voice." + id);
    } catch {
      return null;
    }
  }
  var chooseVoice = (tracks, pref2) => tracks.find((a) => voiceKey(a) === pref2) || tracks.find((a) => /^ru/i.test(a.lang)) || tracks[0];
  async function start(id, u, voice = chooseVoice((u == null ? void 0 : u.audios) || [], voicePref(id)), units = [], preferredQuality, pair = null) {
    const n = show('<div class="preparing"><span class="loader" role="status" aria-label="\u041F\u043E\u0434\u0433\u043E\u0442\u043E\u0432\u043A\u0430 \u0432\u0438\u0434\u0435\u043E"></span></div>', true);
    try {
      if (!u) throw Error();
      const links = async (signal) => parseMediaLinks(await api.get("/items/media-links", { mid: u.id }, { signal }));
      const request3 = controller = new AbortController();
      let media;
      for (const delay3 of [0, 1e3, 2500]) {
        if (delay3) {
          if (n !== task) return;
          $(".preparing").setAttribute("role", "status");
          $(".preparing").textContent = "\u041F\u043E\u0432\u0442\u043E\u0440\u044F\u0435\u043C \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435\u2026";
          await new Promise((resolve) => setTimeout(resolve, delay3));
          if (n !== task) return;
        }
        try {
          media = await links(request3.signal);
          if (sources(media.files).length) break;
        } catch (e) {
          if (n !== task) return;
          if (e.status && e.status < 500 || delay3 === 2500) throw e;
        }
      }
      if (n !== task) return;
      const options = sources(media.files);
      if (!options.length) throw Error();
      const x = items.get(id);
      const next = nextEpisode(units, u);
      const keep = options.findIndex((o) => o.label === preferredQuality);
      if (keep > 0) options.unshift(...options.splice(keep, 1));
      player(options, u.watching.status === 1 ? 0 : u.watching.time, (time2, duration) => {
        u.watching = { time: time2, status: duration && time2 >= duration - 2 ? 1 : 0 };
        rememberPosition(x, u, time2, duration || u.duration);
      }, null, {
        id,
        returnToCard: () => detail(id, false, pair, false, { season: u.snumber, episode: u.number }),
        title: (x == null ? void 0 : x.title) || u.title,
        sub: u.snumber ? "\u0421\u0435\u0437\u043E\u043D " + u.snumber + " \xB7 \u0421\u0435\u0440\u0438\u044F " + u.number : "",
        audios: u.audios,
        voice,
        episodes: u.snumber ? units.map((t) => ({ season: t.snumber, episode: t.number, title: t.title })) : [],
        episodeIndex: units.indexOf(u),
        selectEpisode: (i) => {
          var _a;
          const target = units[i];
          if (target) start(id, target, chooseVoice(target.audios || [], voice ? voiceKey(voice) : voicePref(id)), units, (_a = $("#quality strong")) == null ? void 0 : _a.textContent, pair);
        },
        markers: u.markers,
        next: next ? () => {
          var _a;
          return start(id, next, void 0, units, (_a = $("#quality strong")) == null ? void 0 : _a.textContent, pair);
        } : null,
        subtitles: media.subtitles.length ? media.subtitles : u.subtitles,
        links
      });
    } catch {
      if (n === task) {
        show(box("\u0412\u0438\u0434\u0435\u043E \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E", "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u043E\u043B\u0443\u0447\u0438\u0442\u044C \u0441\u0441\u044B\u043B\u043A\u0443. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435 \u0438 \u043F\u043E\u0434\u043F\u0438\u0441\u043A\u0443.", btn("retryVideo", "\u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u044C", "primary")));
        $("[data-act=retryVideo]").onclick = () => start(id, u, voice, units, preferredQuality, pair);
      }
    }
  }
  function player(options, time2, save3, file, info = {}) {
    var _a, _b;
    const icons = {
      play: "M7 4L20 12 7 20Z",
      pause: "M8 5V19M16 5V19",
      back: "M3 4v6h6M3 10a9 9 0 1 1 2 8",
      forward: "M21 4v6h-6M21 10a9 9 0 1 0-2 8",
      full: "M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15",
      sound: "M3 9h4l5-4v14l-5-4H3ZM16 8q4 4 0 8M19 5q7 7 0 14",
      mute: "M3 9h4l5-4v14l-5-4H3ZM16 9l6 6M16 15l6-6",
      gear: "M4 5h16M4 12h16M4 19h16M8 3v4M16 10v4M9 17v4"
    };
    const icon = (k) => '<svg width="23" height="23" viewBox="0 0 24 24" fill="' + (k === "play" ? "currentColor" : "none") + '" stroke="currentColor" stroke-width="' + (k === "pause" ? 4 : 2) + '" stroke-linecap="round" stroke-linejoin="round"><path d="' + icons[k] + '"/></svg>';
    const key8 = (k, t) => '<button id="p-' + k + '" aria-label="' + t + '" title="' + t + '">' + icon(k) + "</button>";
    const pick = (k, t) => '<button class="trackPick" id="' + k + '" aria-haspopup="menu" aria-expanded="false" aria-controls="subMenu" data-label="' + t + '">' + t + "<strong></strong></button>";
    const owner2 = show(`<div class="stage"><video playsinline tabindex="0"></video><div class="caption"></div><div class="film">${info.returnToCard || info.id ? '<button id="toCard">\u2039 ' + (((_a = info.episodes) == null ? void 0 : _a.length) ? "\u041A \u0441\u0435\u0440\u0438\u044F\u043C" : "\u041A \u0444\u0438\u043B\u044C\u043C\u0443") + "</button>" : ""}<strong>${esc(info.title || (file == null ? void 0 : file.name))}</strong> ${esc(info.sub)}</div>
 <span class="loader" role="status" aria-label="\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0430 \u0432\u0438\u0434\u0435\u043E"></span><div class="transport">${key8("back", "\u041D\u0430\u0437\u0430\u0434 30 \u0441\u0435\u043A\u0443\u043D\u0434")}${key8("play", "\u0412\u043E\u0441\u043F\u0440\u043E\u0438\u0437\u0432\u0435\u0441\u0442\u0438")}${key8("forward", "\u0412\u043F\u0435\u0440\u0451\u0434 30 \u0441\u0435\u043A\u0443\u043D\u0434")}</div>
 <div class="control"><div class="timeline"><time id="elapsed">0:00</time><input type="range" min="0" max="100" step="0.1" value="0" aria-label="\u041F\u0435\u0440\u0435\u043C\u043E\u0442\u043A\u0430"><time id="total">\u2013:\u2013\u2013</time></div>
 <div class="bottom">${key8("sound", "\u0417\u0432\u0443\u043A")}${pick("quality", "\u041A\u0430\u0447\u0435\u0441\u0442\u0432\u043E")}${pick("audio", "\u041E\u0437\u0432\u0443\u0447\u043A\u0430")}<button id="subs" class="trackPick" data-label="\u0421\u0443\u0431\u0442\u0438\u0442\u0440\u044B" aria-haspopup="menu" aria-expanded="false" aria-controls="subMenu">\u0421\u0443\u0431\u0442\u0438\u0442\u0440\u044B<strong>\u0412\u044B\u043A\u043B</strong></button>${key8("gear", "\u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438 \u043F\u043B\u0435\u0435\u0440\u0430")}${key8("full", "\u041D\u0430 \u0432\u0435\u0441\u044C \u044D\u043A\u0440\u0430\u043D")}</div></div>
 <div id="subMenu" role="menu" aria-label="\u0421\u0443\u0431\u0442\u0438\u0442\u0440\u044B" hidden></div><div class="device" hidden><div class="deviceSettings"></div></div><div id="error" role="status"></div></div>`, true);
    const v = $("video"), stage = $(".stage"), seek = $(".timeline input"), quality = $("#quality"), audio = $("#audio"), subs = $("#subs"), gear = $(".stage .device"), error2 = $("#error");
    if (info.returnToCard || info.id) $("#toCard").onclick = info.returnToCard || (() => detail(info.id));
    if (file == null ? void 0 : file.hls) options[0].hls = file.hls;
    else if (file) {
      localURL = URL.createObjectURL(file);
      options[0].direct = localURL;
    }
    let last = -1, ready = false, timeout, manual = 0, subUrl, subRequest, loadId = 0, subChoice = "off", langChoice = "", level = -1;
    const menu = $("#subMenu");
    let anchor = subs;
    const busy = (on) => stage.classList.toggle("loading", on);
    const warn = (t) => {
      error2.textContent = t;
    };
    v.onwaiting = v.onseeking = () => {
      if (!v.error) busy(true);
    };
    v.onplaying = v.oncanplay = v.onended = () => busy(false);
    v.onseeked = () => busy(!v.paused && v.readyState < 3);
    v.addEventListener("pause", () => {
      if (!v.seeking && ready) busy(false);
    });
    const stamp2 = (t) => {
      t = Math.floor(t || 0);
      return (t >= 3600 ? Math.floor(t / 3600) + ":" : "") + String(Math.floor(t / 60) % 60).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0");
    };
    function wake() {
      stage.classList.remove("idle");
      dialog.classList.remove("quiet");
      liftCaptions();
      clearTimeout(timeout);
      if (!v.paused && gear.hidden && menu.hidden) timeout = setTimeout(() => {
        if (!v.paused && gear.hidden && menu.hidden && !stage.querySelector("#episodePicker:not([hidden]),select:focus")) {
          stage.classList.add("idle");
          dialog.classList.add("quiet");
          liftCaptions();
        }
      }, 3100);
    }
    function persist() {
      if (ready && v.currentTime > 0 && last !== Math.floor(v.currentTime)) save3(last = Math.floor(v.currentTime), v.duration);
    }
    function clearSub() {
      stage.querySelector(".caption").textContent = "";
      subRequest == null ? void 0 : subRequest.abort();
      v.querySelectorAll("track").forEach((t) => t.remove());
      if (subUrl) URL.revokeObjectURL(subUrl);
      subUrl = null;
    }
    const pageSave = () => {
      if (document.hidden) persist();
    };
    document.addEventListener("visibilitychange", pageSave);
    window.addEventListener("pagehide", persist);
    info.stream = () => stream;
    info.stamp = stamp2;
    info.onlineVideo = !file;
    if (info.links) info.refreshStreams = async () => sources((await info.links()).files);
    info.reload = (pos, fresh, reduce) => {
      if (owner2 !== task) return;
      let chosen = level;
      if (fresh == null ? void 0 : fresh.length) {
        chosen = Math.max(0, fresh.findIndex((f) => f.label === options[level].label));
        options = fresh;
      }
      if (reduce && info.links) {
        const height = options[chosen].height;
        const fallback = options.findIndex((f) => f.height > 0 && f.height < height && f.height <= 1080 && /h\.?264|avc/i.test(f.label));
        const lower = fallback >= 0 ? fallback : options.findIndex((f) => f.height > 0 && f.height < height);
        if (lower >= 0) chosen = lower;
      }
      load2(chosen, pos, true);
    };
    const disposePlayback = playback(stage, v, gear, info, async (file2) => {
      try {
        if (file2.size > 4194304) throw Error();
        const text2 = await file2.text();
        if (!text2.includes("-->")) throw Error();
        if (task !== owner2) return;
        subChoice = "e" + external2.length;
        external2.push({ text: text2.trim(), lang: "rus" });
        gear.hidden = true;
        tracks();
        setSub();
        wake();
      } catch {
        warn("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0447\u0438\u0442\u0430\u0442\u044C \u0444\u0430\u0439\u043B SRT \u0438\u043B\u0438 VTT.");
      }
    });
    stop = () => {
      disposePlayback();
      document.removeEventListener("visibilitychange", pageSave);
      window.removeEventListener("pagehide", persist);
      observer.disconnect();
      for (const type of ["pointerdown", "focusin"]) dialog.removeEventListener(type, dismiss);
      persist();
      clearTimeout(timeout);
      clearSub();
      v.onpause = null;
      v.onplay = null;
      v.ontimeupdate = null;
      v.onerror = null;
      v.onloadedmetadata = null;
      loadId++;
      if (document.fullscreenElement === stage) document.exitFullscreen().catch(() => {
      });
    };
    v.onpause = () => {
      persist();
      $("#p-play").innerHTML = icon("play");
      $("#p-play").setAttribute("aria-label", "\u0412\u043E\u0441\u043F\u0440\u043E\u0438\u0437\u0432\u0435\u0441\u0442\u0438");
      wake();
    };
    v.onplay = () => {
      $("#p-play").innerHTML = icon("pause");
      $("#p-play").setAttribute("aria-label", "\u041F\u0430\u0443\u0437\u0430");
      wake();
    };
    v.ontimeupdate = () => {
      liftCaptions();
      if (last < 0 ? v.currentTime >= 1 : Math.abs(v.currentTime - last) >= 15) persist();
      $("#elapsed").textContent = stamp2(v.currentTime);
      if (!info.preview.dragging && Number.isFinite(v.duration) && v.duration) {
        seek.max = v.duration;
        seek.value = v.currentTime;
        seek.style.setProperty("--pos", 100 * v.currentTime / v.duration + "%");
        $("#total").textContent = stamp2(v.duration);
      }
    };
    const toggle2 = () => v.paused ? v.play().catch(() => warn("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0437\u0430\u043F\u0443\u0441\u0442\u0438\u0442\u044C \u0432\u0438\u0434\u0435\u043E. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u043A\u0430\u0447\u0435\u0441\u0442\u0432\u043E.")) : v.pause();
    $("#p-play").onclick = toggle2;
    const jump = (d) => {
      if (Number.isFinite(v.duration)) v.currentTime = Math.min(v.duration, Math.max(0, v.currentTime + d));
    };
    $("#p-back").onclick = () => jump(-30);
    $("#p-forward").onclick = () => jump(30);
    $("#p-sound").onclick = () => {
      v.muted = !v.muted;
      $("#p-sound").innerHTML = icon(v.muted ? "mute" : "sound");
    };
    $("#p-full").onclick = async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else if (stage.requestFullscreen) await stage.requestFullscreen();
        else v.webkitEnterFullscreen();
      } catch {
        if (v.webkitEnterFullscreen) v.webkitEnterFullscreen();
        else dialog.classList.toggle("expanded");
      }
    };
    stage.onpointermove = wake;
    stage.onfocusin = wake;
    stage.onfocusout = wake;
    stage.onclick = (e) => {
      if (e.target === v && !gear.hidden) gear.hidden = true;
      wake();
    };
    stage.onkeydown = (e) => {
      wake();
      if (!menu.hidden) {
        const keys = ["ArrowDown", "ArrowUp", "Home", "End", "Escape"];
        if (!keys.includes(e.key)) return;
        e.preventDefault();
        if (e.key === "Escape") return hideMenu(true);
        const all = [...menu.children], i = all.indexOf(document.activeElement);
        all[e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : (i + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length].focus();
        return;
      }
      if (e.target.matches("select") || !gear.hidden) return;
      if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
        e.preventDefault();
        jump(e.key === "ArrowRight" ? 30 : -30);
      } else if (e.key === "f") $("#p-full").click();
      else if (e.key === "k" || e.key === " " && e.target === v) {
        e.preventDefault();
        toggle2();
      }
    };
    function liftCaptions() {
      for (const track of Array.from(v.textTracks || [])) {
        if (track.mode !== "showing") continue;
        for (const cue of Array.from(track.activeCues || [])) {
          if (!("line" in cue) || !cue.snapToLines) continue;
          const h = stage.querySelector(".control").offsetHeight;
          const rows = Math.ceil((h - 24) / Math.max(14, v.clientHeight * 0.052)) + 1;
          const target = stage.classList.contains("idle") ? -1 : -rows;
          if (cue.line !== target) try {
            cue.line = target;
          } catch {
          }
        }
      }
    }
    v.textTracks.onaddtrack = (e) => {
      e.track.oncuechange = liftCaptions;
      if (ready && owner2 === task && e.track.label !== "Frame MP4") {
        tracks();
        if (subChoice === "off") e.track.mode = "disabled";
      }
    };
    const lang = (s) => ({ ru: "\u0420\u0443\u0441\u0441\u043A\u0438\u0439", rus: "\u0420\u0443\u0441\u0441\u043A\u0438\u0439", en: "\u0410\u043D\u0433\u043B\u0438\u0439\u0441\u043A\u0438\u0439", eng: "\u0410\u043D\u0433\u043B\u0438\u0439\u0441\u043A\u0438\u0439", uk: "\u0423\u043A\u0440\u0430\u0438\u043D\u0441\u043A\u0438\u0439" })[s] || s;
    const put2 = (el, rows, val) => {
      el.rows = rows.map(([id, text2]) => [String(id), text2]);
      const selected = el.rows.find(([id]) => id === String(val)) || el.rows[0];
      el.value = selected[0];
      el.querySelector("strong").textContent = selected[1];
      el.disabled = rows.length < 2;
      if (!menu.hidden && anchor === el) paintMenu();
    };
    const fillQuality = () => put2(quality, options.map((f, i) => [i, (file == null ? void 0 : file.hls) ? "HLS" : file ? "\u0424\u0430\u0439\u043B" : f.label]), level);
    const describe = (a, i) => [lang(a.lang || a.language), a.authorTitle || a.typeTitle || a.name || a.label || "\u0414\u043E\u0440\u043E\u0436\u043A\u0430 " + (i + 1), a.codec].filter(Boolean).join(" \xB7 ");
    const external2 = (info.subtitles || []).filter((s) => s.text || secure2(s.url));
    const nativeSubs = () => Array.from(v.textTracks || []).filter((t) => t.label !== "Frame MP4" && ["captions", "subtitles"].includes(t.kind));
    function tracks() {
      var _a2, _b2, _c, _d, _e, _f;
      const direct = /master-v1a\d+\.m3u8/.test((_a2 = options[level]) == null ? void 0 : _a2.hls) && ((_b2 = info.audios) == null ? void 0 : _b2.length);
      const list3 = direct ? info.audios : ((_c = stream == null ? void 0 : stream.audioTracks) == null ? void 0 : _c.length) ? stream.audioTracks : Array.from(v.audioTracks || []);
      const index = direct ? info.audios.findIndex((a) => a.index === manual) : ((_d = stream == null ? void 0 : stream.audioTracks) == null ? void 0 : _d.length) ? stream.audioTrack : list3.findIndex((a) => a.enabled);
      put2(audio, list3.length ? list3.map((a, i) => [i, describe(a, i)]) : [[0, "\u041F\u043E \u0443\u043C\u043E\u043B\u0447\u0430\u043D\u0438\u044E"]], index);
      audio.onchange = () => {
        var _a3;
        const i = +audio.value;
        langChoice = audio.querySelector("strong").textContent;
        if (direct) {
          manual = list3[i].index;
          localStorage.setItem("frame.voice." + info.id, voiceKey(list3[i]));
          load2(level, v.currentTime);
        } else if ((_a3 = stream == null ? void 0 : stream.audioTracks) == null ? void 0 : _a3.length) stream.audioTrack = i;
        else list3.forEach((a, j) => a.enabled = i === j);
        wake();
      };
      const embedded = ((_e = stream == null ? void 0 : stream.subtitleTracks) == null ? void 0 : _e.length) ? stream.subtitleTracks : nativeSubs();
      const rows = [["off", "\u0412\u044B\u043A\u043B"]];
      for (const [prefix, list4] of [["i", embedded], ["e", external2]]) list4.forEach((s, i) => {
        const name = [s.name, s.label].join(" ");
        if (!/(?:^|[^a-z])(?:ru|rus|russian)(?:$|[^a-z])|русск/i.test([s.lang, s.language, name].join(" "))) return;
        const label = s.forced || /forced|форсир/i.test(name) ? "\u0420\u0443\u0441\u0441\u043A\u0438\u0435 \xB7 \u0444\u043E\u0440\u0441\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u044B\u0435" : /sdh|слабослыш/i.test(name) ? "\u0420\u0443\u0441\u0441\u043A\u0438\u0435 \xB7 SDH" : "\u0420\u0443\u0441\u0441\u043A\u0438\u0435";
        const n = rows.filter((r) => r[1] === label || r[1].startsWith(label + " \u2116")).length;
        rows.push([prefix + i, label + (n ? " \u2116" + (n + 1) : "")]);
      });
      if (ready && !rows.some(([id]) => id === subChoice)) subChoice = "off";
      subs.disabled = rows.length === 1;
      subs.querySelector("strong").textContent = subs.disabled ? "\u041D\u0435\u0442 \u0440\u0443\u0441\u0441\u043A\u0438\u0445" : ((_f = rows.find((r) => r[0] === subChoice)) == null ? void 0 : _f[1]) || "\u0412\u044B\u043A\u043B";
      subs.rows = rows;
      subs.value = subChoice;
      if (!menu.hidden && anchor === subs) paintMenu();
    }
    function paintMenu() {
      var _a2;
      const focus = menu.contains(document.activeElement);
      menu.setAttribute("aria-label", anchor.dataset.label);
      menu.replaceChildren(...anchor.rows.map(([id, text2]) => {
        const b = document.createElement("button");
        b.textContent = text2;
        b.setAttribute("role", "menuitemradio");
        b.setAttribute("aria-checked", id === anchor.value);
        b.onclick = () => {
          const el = anchor;
          hideMenu(true);
          if (el.value === id) return;
          el.value = id;
          el.querySelector("strong").textContent = text2;
          if (el === subs) {
            subChoice = id;
            tracks();
            setSub();
          } else el.onchange();
        };
        return b;
      }));
      if (focus) (_a2 = menu.querySelector("[aria-checked=true]")) == null ? void 0 : _a2.focus();
    }
    function hideMenu(restore = false) {
      menu.hidden = true;
      anchor.setAttribute("aria-expanded", "false");
      if (restore) anchor.focus({ preventScroll: true });
      wake();
    }
    function positionMenu() {
      if (menu.hidden) return;
      const a = anchor.getBoundingClientRect(), r = stage.getBoundingClientRect();
      menu.style.bottom = r.bottom - a.top + 10 + "px";
      menu.style.maxHeight = Math.max(40, a.top - r.top - 24) + "px";
      menu.style.left = Math.max(10, Math.min(r.width - menu.offsetWidth - 10, a.left - r.left)) + "px";
    }
    const observer = new ResizeObserver(positionMenu);
    observer.observe(stage);
    for (const el of [subs, quality, audio]) el.onclick = () => {
      if (!menu.hidden && anchor === el) return hideMenu(true);
      anchor = el;
      paintMenu();
      gear.hidden = true;
      menu.hidden = false;
      el.setAttribute("aria-expanded", "true");
      positionMenu();
      const current2 = menu.querySelector("[aria-checked=true]");
      current2 == null ? void 0 : current2.focus({ preventScroll: true });
      if (current2) menu.scrollTop = current2.offsetTop - menu.clientHeight / 2 + current2.offsetHeight / 2;
    };
    for (const type of ["pointerdown", "focusin"]) dialog.addEventListener(type, dismiss);
    function dismiss(e) {
      if (!menu.hidden && !anchor.contains(e.target) && !menu.contains(e.target)) hideMenu();
    }
    async function setSub() {
      var _a2;
      clearSub();
      const i = Number(subChoice.slice(1)), inside = subChoice.startsWith("i");
      if ((_a2 = stream == null ? void 0 : stream.subtitleTracks) == null ? void 0 : _a2.length) stream.subtitleTrack = inside ? i : -1;
      else nativeSubs().forEach((t, j) => t.mode = inside && i === j ? "showing" : "disabled");
      if (!subChoice.startsWith("e")) return;
      const ac = subRequest = new AbortController();
      try {
        let text2 = external2[i].text;
        if (!text2) {
          const r = await fetch(external2[i].url, { signal: ac.signal, credentials: "omit", referrerPolicy: "no-referrer" });
          if (!r.ok) throw Error();
          text2 = (await r.text()).trim();
        }
        if (ac.signal.aborted) return;
        if (!text2.startsWith("WEBVTT")) {
          if (!text2.includes("-->")) throw Error();
          text2 = "WEBVTT\n\n" + text2.replace(/(\d\d:\d\d:\d\d),(\d{3})/g, "$1.$2");
        }
        subUrl = URL.createObjectURL(new Blob([text2], { type: "text/vtt" }));
        const t = document.createElement("track");
        t.kind = "subtitles";
        t.label = "Frame MP4";
        t.src = subUrl;
        t.default = false;
        t.onerror = () => {
          if (!ac.signal.aborted) warn("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0447\u0438\u0442\u0430\u0442\u044C \u0441\u0443\u0431\u0442\u0438\u0442\u0440\u044B.");
        };
        v.append(t);
        const display = () => {
          if (!ac.signal.aborted) stage.querySelector(".caption").textContent = Array.from(t.track.activeCues || []).map((c) => {
            var _a3;
            return ((_a3 = c.getCueAsHTML) == null ? void 0 : _a3.call(c).textContent) || c.text;
          }).join("\n");
        };
        t.track.mode = "hidden";
        t.track.addEventListener("cuechange", display);
        t.onload = () => {
          t.track.mode = "hidden";
          display();
        };
        v.onwebkitbeginfullscreen = () => t.track.mode = "showing";
        v.onwebkitendfullscreen = () => t.track.mode = "hidden";
      } catch {
        if (!ac.signal.aborted) warn("\u0421\u0443\u0431\u0442\u0438\u0442\u0440\u044B \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u044B. \u0412\u044B\u0431\u0435\u0440\u0438 \u0434\u0440\u0443\u0433\u0443\u044E \u0434\u043E\u0440\u043E\u0436\u043A\u0443.");
      }
    }
    function load2(i, pos, reconnect = false) {
      var _a2;
      info.preview.reset();
      info.recovery.begin(pos, reconnect);
      const serial = ++loadId;
      ready = false;
      busy(true);
      stream == null ? void 0 : stream.destroy();
      stream = null;
      level = i;
      clearSub();
      fillQuality();
      const f = options[i];
      warn("");
      let url = f.hls;
      if (url && manual) url = url.replace(/master-v1a\d+\.m3u8/, "master-v1a" + manual + ".m3u8");
      info.previewSource = () => ({ url: url || f.direct, hls: !!url });
      v.onloadedmetadata = () => {
        var _a3;
        if (serial !== loadId) return;
        if (pos > 0 && (pos < v.duration - 3 || reconnect && (!Number.isFinite(v.duration) || pos < v.duration))) v.currentTime = pos;
        ready = true;
        info.recovery.ready();
        if (((_a3 = v.audioTracks) == null ? void 0 : _a3.length) > 1 && info.voice && !stream) {
          const idx = info.audios.indexOf(info.voice);
          if (idx >= 0 && idx < v.audioTracks.length) Array.from(v.audioTracks).forEach((a, j) => a.enabled = j === idx);
        }
        tracks();
        setSub();
        v.play().catch(() => {
          if (serial === loadId && v.paused) busy(false);
        });
      };
      const fail3 = (network) => {
        if (serial !== loadId) return;
        busy(false);
        if (file) warn("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0432\u043E\u0441\u043F\u0440\u043E\u0438\u0437\u0432\u0435\u0441\u0442\u0438. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u0444\u0430\u0439\u043B \u0438 \u043A\u043E\u0434\u0435\u043A.");
        else info.recovery.fail(network);
      };
      v.onerror = () => {
        var _a3;
        return fail3(((_a3 = v.error) == null ? void 0 : _a3.code) !== 3);
      };
      if (url && ((file == null ? void 0 : file.hls) || !v.canPlayType("application/vnd.apple.mpegurl")) && ((_a2 = window.Hls) == null ? void 0 : _a2.isSupported())) {
        const h = stream = new Hls({ maxBufferLength: 25 });
        h.on(Hls.Events.ERROR, (_, d) => {
          if (serial !== loadId || !d.fatal || h !== stream) return;
          if (f.direct && navigator.onLine && (!manual || !url.includes("master-v1a"))) {
            if (v.currentTime > 0) pos = v.currentTime;
            stream = null;
            h.destroy();
            v.src = f.direct;
            info.previewSource = () => ({ url: f.direct, hls: false });
          } else fail3(d.type === Hls.ErrorTypes.NETWORK_ERROR);
        });
        h.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => {
          var _a3;
          const choice = h.audioTracks.findIndex((a, i2) => describe(a, i2) === langChoice);
          const preferred2 = (_a3 = info.audios) == null ? void 0 : _a3.findIndex((a) => a.index === manual);
          const ru2 = h.audioTracks.findIndex((a) => /^ru/i.test(a.lang) || /рус/i.test(a.name));
          if (choice >= 0 || preferred2 >= 0 && preferred2 < h.audioTracks.length || ru2 >= 0) h.audioTrack = choice >= 0 ? choice : preferred2 >= 0 && preferred2 < h.audioTracks.length ? preferred2 : ru2;
          tracks();
        });
        h.on(Hls.Events.AUDIO_TRACK_SWITCHED, tracks);
        h.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, tracks);
        h.loadSource(url);
        h.attachMedia(v);
      } else v.src = v.canPlayType("application/vnd.apple.mpegurl") && url || f.direct || url;
      tracks();
      v.play().catch(() => {
      });
    }
    $("#p-gear").onclick = () => {
      gear.hidden = !gear.hidden;
      wake();
      if (!info.links) return;
      if (!file && !gear.hidden) settings(api, gear.querySelector(".deviceSettings"), async () => {
        try {
          const next = sources((await info.links()).files);
          if (task !== owner2 || !next.length) return;
          const index = next.findIndex((f) => f.label === options[level].label);
          if (index >= 0) {
            options = next;
            level = index;
            fillQuality();
          } else {
            options = next;
            load2(0, v.currentTime);
          }
          gear.querySelector("p").textContent = next.some((f) => f.height >= 2160) ? "4\u041A \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E. \u0412\u044B\u0431\u0435\u0440\u0438 \u0435\u0433\u043E \u0432 \u043C\u0435\u043D\u044E \u043A\u0430\u0447\u0435\u0441\u0442\u0432\u0430." : "\u0421\u0435\u0440\u0432\u0438\u0441 \u043F\u043E\u043A\u0430 \u043D\u0435 \u0432\u0435\u0440\u043D\u0443\u043B 4\u041A \u0434\u043B\u044F \u044D\u0442\u043E\u0439 \u0441\u0435\u0440\u0438\u0438. \u041F\u0440\u043E\u0432\u0435\u0440\u044C HEVC \u0438 \u043E\u0442\u043A\u0440\u043E\u0439 \u0441\u0435\u0440\u0438\u044E \u0437\u0430\u043D\u043E\u0432\u043E.";
        } catch {
          warn("\u041E\u0442\u043A\u0440\u043E\u0439 \u0441\u0435\u0440\u0438\u044E \u0437\u0430\u043D\u043E\u0432\u043E, \u0447\u0442\u043E\u0431\u044B \u043E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u043A\u0430\u0447\u0435\u0441\u0442\u0432\u043E.");
        }
      });
    };
    quality.onchange = () => {
      gear.hidden = true;
      load2(+quality.value, v.currentTime);
      wake();
    };
    manual = ((_b = info.voice) == null ? void 0 : _b.index) || 0;
    load2(0, time2);
    v.focus();
  }
  $("#file").onchange = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const k = "frame.file." + f.name + f.size + f.lastModified;
    player([{ label: f.name }], Number(localStorage.getItem(k)), (t) => localStorage.setItem(k, t), f);
    e.target.value = "";
  };
  function leave() {
    close();
    if (progressDirty && [0, 3].includes(page)) render(page);
  }
  function openSources() {
    var _a;
    if (page !== 3) render(3);
    (_a = $("[data-mine=sources]")) == null ? void 0 : _a.click();
  }
  $("#close").onclick = leave;
  $("#account").onclick = () => {
    if (!getConnected()) return account();
    if (document.documentElement.dataset.frameClient === "tv") return openSources();
    show(`<div class="box profileBox">
 <h2>\u041F\u0440\u043E\u0444\u0438\u043B\u044C</h2>
 <div class="sourceLine"><div><strong>\u041A\u0438\u043D\u043E\u043F\u0430\u0431</strong><small>${live ? "\u041F\u043E\u0434\u043A\u043B\u044E\u0447\u0451\u043D" : "\u041D\u0435\u0442 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u044F"}</small></div>
 ${btn("account", live ? "\u0410\u043A\u043A\u0430\u0443\u043D\u0442" : "\u0412\u043E\u0439\u0442\u0438")}</div>
 <div class="sourceLine"><div><strong>GetsTV</strong><small>\u041F\u043E\u0434\u043A\u043B\u044E\u0447\u0451\u043D</small></div>
 <button data-open-sources>\u041A \u0438\u0441\u0442\u043E\u0447\u043D\u0438\u043A\u0430\u043C</button></div>
 </div>`);
    body.querySelector("[data-open-sources]").onclick = () => {
      close();
      openSources();
    };
  };
  dialog.oncancel = (e) => {
    e.preventDefault();
    leave();
  };
  window.frameBack = () => {
    if (dialog.open) {
      leave();
      return true;
    }
    if (page) {
      render();
      return true;
    }
    return false;
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !dialog.open) window.frameBack();
  });
  document.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if (d.tab) {
      query = "";
      if (d.tab === "3" && page === 3) myPane = "favorites";
      return render(+d.tab);
    }
    if (d.personal !== void 0) {
      const item = personalItems[+d.personal];
      if (item) return openMatch(item.pair, item.key);
    }
    if (d.detail) return detail(+d.detail);
    if (d.play) return detail(+d.play, true);
    if (d.save) return toggle(+d.save);
    if (d.act === "retry") render(page);
    if (d.act === "account") account();
    if (d.act === "login") login();
    if (d.act === "file") $("#file").click();
    if (d.act === "logout") {
      sync.reset();
      clearJobs();
      localStorage.removeItem(progressKey);
      api.logout();
      live = false;
      folder = null;
      query = "";
      saved = new Set(JSON.parse(localStorage.getItem("frame.demo") || "[]"));
      close();
      render();
    }
  };
  function mobile(top, popular, fresh) {
    const picks = [...new Map([top, ...popular, ...fresh].map((x) => [x.id, x])).values()].slice(0, 8);
    picks[0] = top;
    let idx = 0, sx, sy;
    const dots = () => '<div class="dots">' + picks.map((_, j) => `<button aria-label="\u0421\u043B\u0430\u0439\u0434 ${j + 1}" class="${j === idx ? "on" : ""}" data-slide="${j}"></button>`).join("") + "</div>";
    function display(j) {
      idx = (j + picks.length) % picks.length;
      const old = $(".hero");
      old.outerHTML = hero(picks[idx]);
      const el = $(".hero");
      el.querySelector(".actions").insertAdjacentHTML("afterend", dots());
      el.ontouchstart = (e) => {
        sx = e.touches[0].clientX;
        sy = e.touches[0].clientY;
      };
      el.ontouchend = (e) => {
        const t = e.changedTouches[0], dx = t.clientX - sx;
        if (Math.abs(dx) > Math.max(45, Math.abs(t.clientY - sy))) display(idx - Math.sign(dx));
      };
      el.querySelectorAll("[data-slide]").forEach((b) => b.onclick = () => display(+b.dataset.slide));
    }
    display(0);
  }
  var jobs = [];
  var running = null;
  var serialJob = 0;
  var offlineReady = false;
  var unavailable = false;
  var copies = [];
  async function autoNext(r, current2, report) {
    var _a, _b;
    const allowed = () => current2() && preferences(r.sync.owner).next && navigator.onLine;
    if (!allowed()) return;
    const item = await details(r.sync.x.id);
    if (!allowed() || item.id !== r.sync.x.id) return;
    const pair = targetEpisode(item, r);
    if (!pair) return;
    const exists = async () => (await list()).some((entry) => {
      var _a2;
      return entry.mid === pair.target.id && ((_a2 = entry.sync) == null ? void 0 : _a2.x.id) === item.id;
    });
    if (await exists() || !allowed()) return;
    const media = parseMediaLinks(await api.get("/items/media-links", { mid: pair.target.id }));
    const plan2 = nextPlan(r, item, pair.source, pair.target, media.files, { voiceKey, syncSource });
    if (!plan2) return report("\u041D\u0435\u0442 \u0441\u043B\u0435\u0434\u0443\u044E\u0449\u0435\u0439 \u0441\u0435\u0440\u0438\u0438 \u0441 \u0442\u0430\u043A\u0438\u043C \u0436\u0435 \u043A\u0430\u0447\u0435\u0441\u0442\u0432\u043E\u043C \u0438 \u043E\u0437\u0432\u0443\u0447\u043A\u043E\u0439.");
    const quota = await ((_b = (_a = navigator.storage) == null ? void 0 : _a.estimate) == null ? void 0 : _b.call(_a));
    if (quota && quota.quota - quota.usage < r.bytes * 1.25) return report("\u0414\u043B\u044F \u0441\u043B\u0435\u0434\u0443\u044E\u0449\u0435\u0439 \u0441\u0435\u0440\u0438\u0438 \u043C\u043E\u0436\u0435\u0442 \u043D\u0435 \u0445\u0432\u0430\u0442\u0438\u0442\u044C \u043C\u0435\u0441\u0442\u0430.");
    if (await exists() || !allowed()) return;
    try {
      await add(plan2.record);
    } catch (e) {
      if (e.name === "ConstraintError") return;
      throw e;
    }
    if (!allowed()) return restoreLibrary();
    queueLocal(plan2.record, plan2.url);
    pump();
    report("\u0421\u043B\u0435\u0434\u0443\u044E\u0449\u0430\u044F \u0441\u0435\u0440\u0438\u044F \u0434\u043E\u0431\u0430\u0432\u043B\u0435\u043D\u0430 \u0432 \u043E\u0447\u0435\u0440\u0435\u0434\u044C.");
  }
  function automateCopy(r, k) {
    const current2 = () => {
      var _a;
      return live && sync.current() && sync.session() === ((_a = r.sync) == null ? void 0 : _a.owner) && copies.includes(r);
    };
    const report = (msg) => {
      log(msg);
      const status = $("#autoCopies [role=status]");
      if (status) status.textContent = msg;
    };
    const dispose = watchAutomation($("video"), r, {
      current: current2,
      report,
      queue: () => autoNext(r, current2, report),
      async remove() {
        if (exporting() || !current2()) return;
        await remove(r);
        localStorage.removeItem(k);
        const i = copies.indexOf(r);
        if (i >= 0) copies.splice(i, 1);
        drawShelf();
        report("\u0414\u043E\u0441\u043C\u043E\u0442\u0440\u0435\u043D\u043D\u0430\u044F \u0441\u0435\u0440\u0438\u044F \u0443\u0434\u0430\u043B\u0435\u043D\u0430 \u0438\u0437 Frame.");
      }
    });
    const previous = stop;
    stop = () => {
      dispose();
      previous();
    };
  }
  var activeJob = (j) => ["queued", "active", "paused"].includes(j.state);
  var health = monitor(() => running, () => {
    var _a;
    const j = running;
    if (j) {
      const c = j.control;
      if (!c.hold && ["headers", "read", "retry"].includes(c.phase) && Date.now() - Math.max(j.since, c.lastData || 0, j.tick) > 12e3) {
        log("\u0412\u043E\u0437\u0432\u0440\u0430\u0442 \xB7 \u043F\u0435\u0440\u0435\u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435 \u043F\u043E\u0441\u043B\u0435 \u043F\u0440\u043E\u0441\u0442\u043E\u044F");
        c.restart = true;
        (_a = c.reconnect) == null ? void 0 : _a.call(c);
      }
    }
    for (const job of jobs) {
      if (job.auto && job.state === "paused" && (!job.record || live)) {
        job.auto = false;
        job.state = "queued";
        job.msg = "\u0412\u043E\u0437\u043E\u0431\u043D\u043E\u0432\u043B\u044F\u0435\u043C \u043F\u043E\u0441\u043B\u0435 \u0432\u043E\u0437\u0432\u0440\u0430\u0442\u0430";
        log("\u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0430\u0435\u043C \u043F\u043E\u0441\u043B\u0435 \u0430\u0432\u0442\u043E\u043C\u0430\u0442\u0438\u0447\u0435\u0441\u043A\u043E\u0439 \u043F\u0430\u0443\u0437\u044B");
      }
    }
    pump();
  });
  function updateJobs() {
    var _a;
    health.draw();
    const active2 = jobs.filter(activeJob);
    const badge = $('nav [data-tab="3"]');
    if (active2.length) badge.dataset.jobs = active2.length;
    else delete badge.dataset.jobs;
    const counter = $(".myTabs i");
    if (counter) counter.textContent = active2.length ? String(active2.length) : "";
    const host = $("#jobs");
    if (!host) return;
    host.hidden = !jobs.length;
    for (const j of jobs) {
      let action = function(label, fn) {
        const b = document.createElement("button");
        b.textContent = label;
        b.onclick = fn;
        actions.append(b);
      }, resumeJob = function(replay) {
        if (j.record && (!live || !navigator.onLine)) {
          j.msg = live ? "\u0414\u043B\u044F \u0434\u043E\u043A\u0430\u0447\u043A\u0438 \u043D\u0443\u0436\u043D\u0430 \u0441\u0435\u0442\u044C" : "\u0412\u043E\u0439\u0434\u0438 \u0432 \u041A\u0438\u043D\u043E\u043F\u0430\u0431 \u0434\u043B\u044F \u0434\u043E\u043A\u0430\u0447\u043A\u0438";
          updateJobs();
          return;
        }
        if (replay && !confirm("\u0421\u0435\u0440\u0432\u0435\u0440\u0443 \u0431\u0443\u0434\u0435\u0442 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D \u0437\u0430\u043F\u0440\u043E\u0441 \u0432\u0441\u0435\u0433\u043E \u0444\u0430\u0439\u043B\u0430. Frame \u0437\u0430\u043D\u043E\u0432\u043E \u043F\u043E\u043B\u0443\u0447\u0438\u0442 " + sizeLabel(j.bytes) + " \u043F\u043E \u0441\u0435\u0442\u0438, \u0441\u0432\u0435\u0440\u0438\u0442 \u0441\u0442\u044B\u043A \u0438 \u0434\u043E\u043F\u0438\u0448\u0435\u0442 \u0442\u043E\u043B\u044C\u043A\u043E \u043D\u0435\u0434\u043E\u0441\u0442\u0430\u044E\u0449\u0438\u0435 \u0434\u0430\u043D\u043D\u044B\u0435. \u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C?")) return;
        j.auto = false;
        j.control.replay = replay;
        j.state = "queued";
        j.msg = "\u0412 \u043E\u0447\u0435\u0440\u0435\u0434\u0438";
        pump();
      };
      let row2 = host.querySelector('[data-job="' + j.id + '"]');
      if (!row2) {
        row2 = document.createElement("article");
        row2.dataset.job = j.id;
        row2.innerHTML = "<strong></strong><progress></progress><small></small><div></div>";
        row2.querySelector("strong").textContent = j.name + (j.record ? " \xB7 Frame" : "");
        host.append(row2);
      }
      const bar = row2.querySelector("progress");
      if (((_a = j.record) == null ? void 0 : _a.hls) && j.record.count) {
        bar.max = j.record.count;
        bar.value = j.record.parts;
      } else if (j.total) {
        bar.max = j.total;
        bar.value = j.bytes;
      }
      bar.hidden = !activeJob(j) && j.state !== "done";
      const elapsed = Math.floor((Date.now() - j.tick) / 1e3);
      const speed = j.state === "active" && j.bytes > j.base ? (j.bytes - j.base) / 1048576 / Math.max(1, (Date.now() - j.since) / 1e3) : 0;
      const eta = speed && j.total ? Math.ceil((j.total - j.bytes) / 1048576 / speed / 60) : 0;
      const phase = j.control.phase;
      const delay3 = Math.floor((Date.now() - (j.control.phaseSince || j.tick)) / 1e3);
      const status = { headers: "\u0416\u0434\u0451\u043C \u043E\u0442\u0432\u0435\u0442 \u0441\u0435\u0440\u0432\u0435\u0440\u0430", read: "\u041F\u043E\u043B\u0443\u0447\u0430\u0435\u043C \u0432\u0438\u0434\u0435\u043E", disk: "\u0417\u0430\u043F\u0438\u0441\u044C \u043D\u0430 \u0443\u0441\u0442\u0440\u043E\u0439\u0441\u0442\u0432\u043E", close: "\u0417\u0430\u0432\u0435\u0440\u0448\u0430\u0435\u043C \u0437\u0430\u043F\u0438\u0441\u044C", refresh: "\u041E\u0431\u043D\u043E\u0432\u043B\u044F\u0435\u043C \u0441\u0441\u044B\u043B\u043A\u0443", size: "\u041F\u0440\u043E\u0432\u0435\u0440\u044F\u0435\u043C \u0440\u0430\u0437\u043C\u0435\u0440" }[phase];
      row2.querySelector("small").textContent = [j.state === "active" && delay3 >= 2 && status ? status : j.msg, j.state === "active" && j.control.lanes > 1 ? "\u0414\u043E " + j.control.lanes + " \u043F\u043E\u0442\u043E\u043A\u043E\u0432" : "", speed ? speed.toFixed(2) + " \u041C\u0411/\u0441" : "", eta && Date.now() - j.since > 5e3 ? "\u2248 " + eta + " \u043C\u0438\u043D" : "", j.state === "active" && delay3 > 3 && status ? delay3 + " \u0441" : "", j.bytes ? (j.bytes / 1048576).toFixed(1) + " \u041C\u0411" : "", j.total ? "\u0438\u0437 " + sizeLabel(j.total) : "", j.total ? Math.floor(100 * j.bytes / j.total) + "%" : ""].filter(Boolean).join(" \xB7 ");
      if (row2.dataset.state === j.state) continue;
      row2.dataset.state = j.state;
      const actions = row2.querySelector("div");
      actions.replaceChildren();
      if (j.state === "active") action("\u041F\u0430\u0443\u0437\u0430", () => {
        var _a2, _b;
        j.manual = true;
        j.control.hold = true;
        (_b = (_a2 = j.control).reconnect) == null ? void 0 : _b.call(_a2);
        j.msg = "\u0421\u0442\u0430\u0432\u0438\u043C \u043D\u0430 \u043F\u0430\u0443\u0437\u0443\u2026";
        updateJobs();
      });
      if (j.state === "queued") action("\u041F\u0430\u0443\u0437\u0430", () => {
        j.state = "paused";
        j.msg = "\u041D\u0430 \u043F\u0430\u0443\u0437\u0435";
        updateJobs();
      });
      if (j.state === "active") action("\u041F\u0435\u0440\u0435\u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0438\u0442\u044C", () => {
        var _a2, _b;
        if (j.control.hold || j.control.phase === "refresh") return;
        j.control.restart = true;
        (_b = (_a2 = j.control).reconnect) == null ? void 0 : _b.call(_a2);
        j.msg = "\u041F\u0435\u0440\u0435\u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0430\u0435\u043C\u0441\u044F\u2026";
        updateJobs();
      });
      if (j.state === "paused") {
        action("\u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C", () => resumeJob(false));
        if (j.record && !j.record.hls && j.bytes > 0) action("\u0417\u0430\u043F\u0430\u0441\u043D\u043E\u0439 \u0441\u043F\u043E\u0441\u043E\u0431", () => resumeJob(true));
      }
      if (activeJob(j)) action("\u041E\u0442\u043C\u0435\u043D\u0438\u0442\u044C", () => {
        if (j.record) {
          if (!confirm("\u041E\u0442\u043C\u0435\u043D\u0438\u0442\u044C \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0443 \u0438 \u0443\u0434\u0430\u043B\u0438\u0442\u044C \u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D\u043D\u044B\u0435 \u0447\u0430\u0441\u0442\u0438 \u0438\u0437 Frame?")) return;
          remove(j.record).catch(() => alert("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0443\u0434\u0430\u043B\u0438\u0442\u044C \u0447\u0430\u0441\u0442\u0438. \u041E\u0431\u043D\u043E\u0432\u0438 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0443."));
        }
        j.ac.abort();
        if (j.resume) j.resume();
        if (!j.started) {
          j.state = "cancelled";
          j.msg = "\u041E\u0442\u043C\u0435\u043D\u0435\u043D\u043E";
          updateJobs();
        }
      });
      else action("\u0423\u0431\u0440\u0430\u0442\u044C", () => {
        jobs.splice(jobs.indexOf(j), 1);
        row2.remove();
        updateJobs();
      });
    }
  }
  function pump() {
    if (running) {
      updateJobs();
      return;
    }
    const j = jobs.find((j2) => j2.state === "queued");
    if (!j) {
      updateJobs();
      return;
    }
    j.manual = false;
    running = j;
    j.state = "active";
    j.tick = j.since = Date.now();
    j.base = j.bytes || 0;
    j.msg = "\u041F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435";
    updateJobs();
    if (j.resume) {
      j.resume();
      return;
    }
    runJob(j);
  }
  async function runJob(j) {
    var _a;
    j.started = true;
    const signal = j.ac.signal;
    const report = (text2) => log("\u2116" + j.id + " \xB7 " + ((j.bytes || 0) / 1048576).toFixed(1) + " \u041C\u0411 \xB7 " + text2);
    const refresh = cdnRefresh(j, async () => parseItems(await api.get("/references/server-location", {}, { signal }), parseServerLocation).map((x) => x.location), report);
    j.control.pause = (reason) => new Promise((resolve) => {
      j.auto = !!reason && !j.manual && (document.hidden || !navigator.onLine);
      report(reason || "\u041F\u0430\u0443\u0437\u0430 \u0432\u0440\u0443\u0447\u043D\u0443\u044E");
      j.state = "paused";
      j.msg = reason ? reason + " \u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0430 \u043F\u0440\u0438\u043E\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u0430." : "\u041D\u0430 \u043F\u0430\u0443\u0437\u0435";
      j.resume = () => {
        j.resume = null;
        resolve();
      };
      running = null;
      pump();
    });
    try {
      if (j.record && !j.url) {
        j.url = await j.refresh();
        if (!j.url) throw { reason: "\u0412\u0435\u0440\u0441\u0438\u044F \u0432\u0438\u0434\u0435\u043E \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u0430. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u043A\u0430\u0447\u0435\u0441\u0442\u0432\u043E \u0432 \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0435." };
      } else if (Date.now() - j.created > 3e4) try {
        j.url = await j.refresh() || j.url;
      } catch {
      }
      signal.throwIfAborted();
      await (((_a = j.record) == null ? void 0 : _a.hls) ? segments : transfer)(j, (bytes, total, msg) => {
        j.bytes = bytes;
        j.total = total;
        j.msg = msg || "\u0421\u043A\u0430\u0447\u0438\u0432\u0430\u043D\u0438\u0435";
        j.tick = Date.now();
        if (msg || !j.draw || j.tick - j.draw > 350) {
          j.draw = j.tick;
          updateJobs();
        }
      }, refresh, report);
      report("\u0417\u0430\u043F\u0438\u0441\u044C \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043D\u0430");
      j.state = "done";
      j.msg = "\u0421\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u043E";
      if (j.record) {
        copies.unshift(j.record);
        detach(j);
        loadCaptions(j.record);
        drawShelf();
      }
    } catch (e) {
      report(signal.aborted ? "\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0430 \u043E\u0442\u043C\u0435\u043D\u0435\u043D\u0430" : e.name === "QuotaExceededError" ? "\u041D\u0435\u0434\u043E\u0441\u0442\u0430\u0442\u043E\u0447\u043D\u043E \u043C\u0435\u0441\u0442\u0430" : e.reason || "\u0421\u0431\u043E\u0439 \u0437\u0430\u043F\u0438\u0441\u0438");
      j.state = signal.aborted ? "cancelled" : "error";
      j.msg = signal.aborted ? "\u041E\u0442\u043C\u0435\u043D\u0435\u043D\u043E" : e.reason || (e.name === "QuotaExceededError" ? "\u041D\u0435\u0434\u043E\u0441\u0442\u0430\u0442\u043E\u0447\u043D\u043E \u043C\u0435\u0441\u0442\u0430 \u043D\u0430 \u0434\u0438\u0441\u043A\u0435" : "\u041E\u0448\u0438\u0431\u043A\u0430 \u0437\u0430\u043F\u0438\u0441\u0438 \u0444\u0430\u0439\u043B\u0430 \xB7 " + e.name);
    } finally {
      if (running === j) running = null;
      if (j.record && j.state === "error") {
        try {
          const saved2 = (await list()).find((r) => r.key === j.record.key && r.created === j.record.created);
          if (saved2) Object.assign(j.record, saved2);
        } catch {
        }
        j.state = "paused";
        j.bytes = j.record.bytes;
        j.started = false;
        j.url = null;
        j.control = {};
      } else j.handle = j.url = j.refresh = null;
      pump();
    }
  }
  setInterval(() => {
    if (running && $("#jobs")) updateJobs();
  }, 1e3);
  window.addEventListener("beforeunload", (e) => {
    if (exporting() || jobs.some((j) => !j.record && activeJob(j))) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
  function clearJobs() {
    var _a;
    clearCalendar();
    const all = jobs.splice(0);
    for (const j of all) {
      j.ac.abort();
      (_a = j.resume) == null ? void 0 : _a.call(j);
    }
    restoreLibrary();
    updateJobs();
  }
  function sizeLabel(bytes) {
    return bytes >= 1073741824 ? (bytes / 1073741824).toFixed(2) + " \u0413\u0411" : Math.ceil(bytes / 1048576) + " \u041C\u0411";
  }
  function downloadPicker(x, getUnit, serialUnits, currentAudio, voiceLabel) {
    let probe2;
    const toggle2 = body.querySelector("[data-act=download]");
    if (!toggle2) return;
    const panel = body.querySelector(".downloads");
    let revision = 0;
    const owner2 = task;
    function reset() {
      probe2 == null ? void 0 : probe2.abort();
      revision++;
      panel.hidden = true;
      panel.replaceChildren();
      toggle2.setAttribute("aria-expanded", "false");
    }
    toggle2.onclick = async () => {
      if (!panel.hidden) return reset();
      body.querySelector("#voiceList").hidden = true;
      body.querySelector("#voices").setAttribute("aria-expanded", "false");
      const u = getUnit(), rev = ++revision;
      toggle2.setAttribute("aria-expanded", "true");
      panel.hidden = false;
      panel.textContent = "\u041F\u0440\u043E\u0432\u0435\u0440\u044F\u0435\u043C \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u044B\u0435 \u0444\u0430\u0439\u043B\u044B\u2026";
      try {
        const allFiles = parseMediaLinks(await api.get("/items/media-links", { mid: u.id })).files;
        const files = mp4Files(allFiles), streams = allFiles.filter(hlsUrl);
        if (owner2 !== task || rev !== revision) return;
        if (!files.length && !serialUnits.length && !streams.length) {
          panel.textContent = "\u041F\u0440\u044F\u043C\u043E\u0433\u043E MP4 \u0434\u043B\u044F \u044D\u0442\u043E\u0439 \u0432\u0435\u0440\u0441\u0438\u0438 \u043D\u0435\u0442. \u0414\u043E\u0441\u0442\u0443\u043F\u0435\u043D \u0442\u043E\u043B\u044C\u043A\u043E \u043E\u043D\u043B\u0430\u0439\u043D-\u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440.";
          return;
        }
        const android = location.hostname === "appassets.androidplatform.net";
        const picker = !android && typeof window.showSaveFilePicker === "function";
        panel.innerHTML = "<strong>\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C MP4</strong><p>\u0412 \u0444\u0430\u0439\u043B\u0435 \u043E\u0441\u0442\u0430\u043D\u0443\u0442\u0441\u044F \u0432\u0441\u0442\u0440\u043E\u0435\u043D\u043D\u044B\u0435 \u0437\u0432\u0443\u043A\u043E\u0432\u044B\u0435 \u0434\u043E\u0440\u043E\u0436\u043A\u0438. " + (picker ? "\u041A\u0430\u0440\u0442\u043E\u0447\u043A\u0443 \u043C\u043E\u0436\u043D\u043E \u0437\u0430\u043A\u0440\u044B\u0442\u044C. \u041E\u0441\u0442\u0430\u0432\u044C \u0432\u043A\u043B\u0430\u0434\u043A\u0443 Frame \u043E\u0442\u043A\u0440\u044B\u0442\u043E\u0439." : "") + '</p><div class="actions"></div><p role="status"></p>';
        let local;
        if (!android && location.protocol !== "file:" && !unavailable) {
          local = document.createElement("div");
          local.innerHTML = '<strong>\u0421\u043A\u0430\u0447\u0430\u0442\u044C \u0432 Frame</strong><p>\u041C\u043E\u0451 \u2192 \u041E\u0444\u043B\u0430\u0439\u043D-\u0431\u0438\u0431\u043B\u0438\u043E\u0442\u0435\u043A\u0430. \u041F\u043E\u0441\u043B\u0435 \u0437\u0430\u043A\u0440\u044B\u0442\u0438\u044F \u0432\u043A\u043B\u0430\u0434\u043A\u0438 \u043D\u0430\u0436\u043C\u0438 \xAB\u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C\xBB. \u041E\u0447\u0438\u0441\u0442\u043A\u0430 \u0434\u0430\u043D\u043D\u044B\u0445 \u0441\u0430\u0439\u0442\u0430 \u0443\u0434\u0430\u043B\u0438\u0442 \u0432\u0438\u0434\u0435\u043E.</p><div class="actions"></div>';
          panel.prepend(local);
        }
        const actions = panel.querySelector(":scope > .actions"), status = panel.querySelector("[role=status]");
        const tip = "\u0415\u0441\u043B\u0438 \u043E\u0442\u043A\u0440\u044B\u043B\u043E\u0441\u044C \u0432\u0438\u0434\u0435\u043E, \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0439 \u043C\u0435\u043D\u044E \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0430. \u041D\u0430 iPhone \u0432\u044B\u0431\u0435\u0440\u0438 \xAB\u041F\u043E\u0434\u0435\u043B\u0438\u0442\u044C\u0441\u044F\xBB \u2192 \xAB\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0432 \u0424\u0430\u0439\u043B\u044B\xBB \u2192 \xAB\u041D\u0430 iPhone\xBB.";
        if (!picker && !android) status.textContent = tip;
        probe2 = new AbortController();
        const check2 = probe2, sizes = [];
        const hls = !!(local && streams.length && navigator.serviceWorker);
        if (local && (hls || serialUnits.length)) {
          const episodes = serialUnits.length ? serialUnits.filter((v) => v.snumber === u.snumber) : [u];
          seasonPanel(local, {
            hls,
            syncSource,
            episodes,
            current: u,
            files: hls ? streams : files,
            signal: check2.signal,
            x,
            voiceKey,
            voiceLabel,
            preferred: currentAudio() ? voiceKey(currentAudio()) : "",
            fetchFiles: async (v, signal) => {
              const list3 = parseMediaLinks(await api.get("/items/media-links", { mid: v.id }, { signal })).files;
              return hls ? list3.filter(hlsUrl) : mp4Files(list3);
            },
            valid: () => owner2 === task && rev === revision,
            existing: async () => new Set((await list()).map((r) => r.key)),
            enqueue: async (plan2) => {
              var _a, _b;
              await loaded;
              await addBatch(plan2.map((p) => p.record));
              (_b = (_a = navigator.storage) == null ? void 0 : _a.persist) == null ? void 0 : _b.call(_a).catch(() => {
              });
              for (const entry of plan2) queueLocal(entry.record, entry.url);
              pump();
            }
          });
        }
        if (local) {
          const more = document.createElement("details");
          more.className = "directSave";
          more.innerHTML = "<summary>\u041F\u0440\u044F\u043C\u0430\u044F \u0441\u0441\u044B\u043B\u043A\u0430 MP4" + (serialUnits.length ? " \xB7 \u0441\u0435\u0440\u0438\u044F " + u.number : "") + "</summary>";
          for (const child of [...panel.children]) if (child !== local) more.append(child);
          more.querySelector("strong").remove();
          if (files.length) panel.append(more);
        }
        for (const f of files) {
          let url = f.urls.http;
          const name = filename(x.title, u, f);
          const link = document.createElement("a");
          link.textContent = [f.quality || f.h + "p", f.codec].filter(Boolean).join(" \xB7 ");
          link.href = url;
          link.rel = "noopener noreferrer";
          link.target = "_blank";
          link.download = name;
          if (android) {
            link.removeAttribute("target");
            link.removeAttribute("download");
            link.href = "/save-video#" + encodeURIComponent(name) + "/" + encodeURIComponent(url);
          } else if (picker) link.onclick = async (e) => {
            var _a;
            e.preventDefault();
            if (!serialUnits.length && !hls) check2.abort();
            const key8 = [x.id, u.id, f.quality, f.codec, f.h].join("/");
            if (jobs.some((j) => activeJob(j) && j.key === key8)) {
              status.textContent = "\u0423\u0436\u0435 \u0432 \xAB\u041C\u043E\u0451 \u2192 \u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0438\xBB";
              return;
            }
            try {
              const handle = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: "\u0412\u0438\u0434\u0435\u043E MP4", accept: { "video/mp4": [".mp4"] } }] });
              for (const j of jobs.filter((j2) => !j2.record && activeJob(j2))) if (await ((_a = handle.isSameEntry) == null ? void 0 : _a.call(handle, j.handle))) {
                status.textContent = "\u042D\u0442\u043E\u0442 \u0444\u0430\u0439\u043B \u0443\u0436\u0435 \u0437\u0430\u043F\u0438\u0441\u044B\u0432\u0430\u0435\u0442\u0441\u044F. \u0412\u044B\u0431\u0435\u0440\u0438 \u0434\u0440\u0443\u0433\u043E\u0435 \u0438\u043C\u044F.";
                return;
              }
              const ac = new AbortController();
              const refresh = async () => {
                const data = await api.get("/items/media-links", { mid: u.id }, { signal: ac.signal });
                const fresh = mp4Files(parseMediaLinks(data).files).find((v) => v.file === f.file && v.quality === f.quality && v.codec === f.codec && v.h === f.h && v.w === f.w);
                return fresh == null ? void 0 : fresh.urls.http;
              };
              jobs.push({ id: ++serialJob, key: key8, name: handle.name, created: Date.now(), state: "queued", msg: "\u0412 \u043E\u0447\u0435\u0440\u0435\u0434\u0438", url, ac, handle, refresh, control: {} });
              pump();
              status.textContent = "\u0414\u043E\u0431\u0430\u0432\u043B\u0435\u043D\u043E \u0432 \xAB\u041C\u043E\u0451 \u2192 \u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0438\xBB. \u041C\u043E\u0436\u043D\u043E \u0432\u044B\u0431\u0438\u0440\u0430\u0442\u044C \u0441\u043B\u0435\u0434\u0443\u044E\u0449\u0443\u044E \u0441\u0435\u0440\u0438\u044E.";
              if (page === 3 && !$("#jobs")) render(3);
            } catch (err) {
              status.textContent = err.name === "AbortError" ? "\u0412\u044B\u0431\u043E\u0440 \u0444\u0430\u0439\u043B\u0430 \u043E\u0442\u043C\u0435\u043D\u0451\u043D." : "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043E\u0442\u043A\u0440\u044B\u0442\u044C \u0444\u0430\u0439\u043B \u0434\u043B\u044F \u0437\u0430\u043F\u0438\u0441\u0438. \u0412\u044B\u0431\u0435\u0440\u0438 \u0434\u0440\u0443\u0433\u0443\u044E \u043F\u0430\u043F\u043A\u0443.";
            }
          };
          let save3;
          if (local && !hls && !serialUnits.length) {
            save3 = document.createElement("button");
            save3.textContent = link.textContent;
            save3.onclick = async () => {
              var _a, _b;
              save3.disabled = true;
              const record = { sync: syncSource(x, u), key: [x.id, u.id, f.quality, f.codec, f.h].join("/"), name, mid: u.id, quality: f.quality, codec: f.codec, h: f.h, w: f.w, created: Date.now(), bytes: 0, total: 0, done: false };
              try {
                await loaded;
                await add(record);
                (_b = (_a = navigator.storage) == null ? void 0 : _a.persist) == null ? void 0 : _b.call(_a).catch(() => {
                });
                queueLocal(record, url);
                status.textContent = "\u0414\u043E\u0431\u0430\u0432\u043B\u0435\u043D\u043E \u0432 \xAB\u041C\u043E\u0451 \u2192 \u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0438\xBB";
                local.querySelector("p").textContent = status.textContent;
                pump();
              } catch (err) {
                local.querySelector("p").textContent = err.name === "ConstraintError" ? "\u0423\u0436\u0435 \u0435\u0441\u0442\u044C \u0432 \xAB\u041C\u043E\u0451\xBB" : "\u0425\u0440\u0430\u043D\u0438\u043B\u0438\u0449\u0435 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E. \u0421\u043E\u0445\u0440\u0430\u043D\u0438 MP4 \u043D\u0430\u043F\u0440\u044F\u043C\u0443\u044E.";
                save3.disabled = false;
              }
            };
            local.querySelector(".actions").append(save3);
          }
          actions.append(link);
          if (!local || !hls && !serialUnits.length) sizes.push(async () => {
            const size3 = await mp4Size(url, check2.signal);
            if (size3 && owner2 === task && rev === revision) {
              link.append(" \xB7 " + sizeLabel(size3));
              save3 == null ? void 0 : save3.append(" \xB7 " + sizeLabel(size3));
            }
          });
        }
        async function inspect() {
          while (sizes.length && !check2.signal.aborted && owner2 === task && rev === revision) await sizes.shift()();
        }
        inspect();
        inspect();
        panel.scrollIntoView({ block: "nearest" });
      } catch {
        if (owner2 === task && rev === revision) panel.textContent = "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u043E\u043B\u0443\u0447\u0438\u0442\u044C \u0444\u0430\u0439\u043B. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435 \u0438 \u043F\u043E\u0432\u0442\u043E\u0440\u0438 \u043F\u043E\u043F\u044B\u0442\u043A\u0443.";
      }
    };
    return reset;
  }
  function detach(j) {
    var _a;
    const i = jobs.indexOf(j);
    if (i >= 0) jobs.splice(i, 1);
    (_a = document.querySelector('#jobs [data-job="' + j.id + '"]')) == null ? void 0 : _a.remove();
  }
  function queueLocal(r, url) {
    const ac = new AbortController();
    const refresh = async () => {
      const data = await api.get("/items/media-links", { mid: r.mid }, { signal: ac.signal }).catch(() => {
        throw { reason: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u0441\u0441\u044B\u043B\u043A\u0443. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u0441\u0435\u0442\u044C \u0438 \u0432\u0445\u043E\u0434 \u0432 \u041A\u0438\u043D\u043E\u043F\u0430\u0431." };
      });
      const list3 = parseMediaLinks(data).files;
      const matches = (r.hls ? list3.filter(hlsUrl) : mp4Files(list3)).filter((f) => f.quality === r.quality && f.codec === r.codec && f.h === r.h && f.w === r.w);
      if (matches.length === 1) return r.hls ? hlsUrl(matches[0]) : matches[0].urls.http;
    };
    jobs.push({
      record: r,
      key: r.key,
      id: ++serialJob,
      name: r.name,
      created: r.created,
      bytes: r.bytes,
      total: r.total,
      state: url ? "queued" : "paused",
      msg: url ? "\u0412 \u043E\u0447\u0435\u0440\u0435\u0434\u0438" : "\u0412\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u043E \xB7 \u043D\u0430\u0436\u043C\u0438 \xAB\u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C\xBB",
      url,
      ac,
      refresh,
      handle: storage(r),
      control: {}
    });
  }
  async function restoreLibrary() {
    try {
      const records = await list();
      copies.length = 0;
      for (const r of records.sort((a, b) => a.created - b.created)) {
        if (r.done) copies.unshift(r);
        else if (!jobs.some((j) => {
          var _a;
          return ((_a = j.record) == null ? void 0 : _a.key) === r.key;
        })) queueLocal(r, null);
      }
    } catch {
      unavailable = true;
    }
    updateJobs();
    drawShelf();
  }
  var captionJobs = /* @__PURE__ */ new Map();
  async function loadCaptions(r) {
    if (!live || !navigator.onLine || captionJobs.get(r.key) === "\u0418\u0449\u0435\u043C \u0441\u0443\u0431\u0442\u0438\u0442\u0440\u044B\u2026") return;
    captionJobs.set(r.key, "\u0418\u0449\u0435\u043C \u0441\u0443\u0431\u0442\u0438\u0442\u0440\u044B\u2026");
    drawShelf();
    try {
      const count = await fetchCaptions(api, r);
      captionJobs.set(r.key, count ? "" : "\u041D\u0435\u0442 \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u044B\u0445 \u0440\u0443\u0441\u0441\u043A\u0438\u0445 \u0441\u0443\u0431\u0442\u0438\u0442\u0440\u043E\u0432");
    } catch {
      captionJobs.set(r.key, "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u043E\u043B\u0443\u0447\u0438\u0442\u044C \u0441\u0443\u0431\u0442\u0438\u0442\u0440\u044B");
    }
    drawShelf();
  }
  function drawShelf() {
    var _a, _b;
    const host = $("#copies");
    if (!host) return;
    host.replaceChildren();
    controls($("#autoCopies"), live && sync.current() ? sync.session() : null);
    mountCheck($("#checkCopies"), copies);
    const total = copies.reduce((sum, r) => sum + r.bytes, 0);
    $("#shelfInfo").textContent = unavailable ? "\u0425\u0440\u0430\u043D\u0438\u043B\u0438\u0449\u0435 \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0430 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E" : (total ? sizeLabel(total) + " \u043D\u0430 \u0443\u0441\u0442\u0440\u043E\u0439\u0441\u0442\u0432\u0435" : "\u0412 \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0435 \u0432\u044B\u0431\u0435\u0440\u0438 \xAB\u0421\u043A\u0430\u0447\u0430\u0442\u044C \u0432 Frame\xBB") + " \xB7 " + (offlineReady ? "Frame \u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D \u0431\u0435\u0437 \u0441\u0435\u0442\u0438" : "\u041E\u0444\u043B\u0430\u0439\u043D-\u0437\u0430\u043F\u0443\u0441\u043A \u043F\u043E\u043A\u0430 \u043D\u0435 \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0451\u043D") + " \xB7 \u0412\u0438\u0434\u0435\u043E \u043E\u0441\u0442\u0430\u044E\u0442\u0441\u044F \u0432 \u044D\u0442\u043E\u043C \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0435 \u043F\u043E\u0441\u043B\u0435 \u0432\u044B\u0445\u043E\u0434\u0430 \u0438\u0437 \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430.";
    const buttons = /* @__PURE__ */ new Map();
    for (const r of copies) {
      const row2 = document.createElement("article");
      row2.innerHTML = "<strong></strong><small></small><div><button>\u0421\u043C\u043E\u0442\u0440\u0435\u0442\u044C</button><button>\u0423\u0434\u0430\u043B\u0438\u0442\u044C</button></div>";
      row2.querySelector("strong").textContent = r.name;
      row2.querySelector("small").textContent = [r.trip ? "\u2708 \u0412 \u0434\u043E\u0440\u043E\u0433\u0443" : "", sizeLabel(r.bytes), (_a = r.audio) == null ? void 0 : _a.label].filter(Boolean).join(" \xB7 ");
      const [watch, del] = row2.querySelectorAll("button");
      const finding = captionJobs.get(r.key) === "\u0418\u0449\u0435\u043C \u0441\u0443\u0431\u0442\u0438\u0442\u0440\u044B\u2026";
      if (r.hls && !finding) exportAction(r, row2, del);
      if ((_b = r.captions) == null ? void 0 : _b.length) {
        const menu = document.createElement("details");
        menu.className = "localCaptions";
        menu.innerHTML = "<summary>\u0420\u0443\u0441\u0441\u043A\u0438\u0435 \u0441\u0443\u0431\u0442\u0438\u0442\u0440\u044B \xB7 " + r.captions.length + "</summary>";
        sidecar(r, menu);
        row2.append(menu);
      } else {
        const get2 = document.createElement("button");
        get2.textContent = finding ? "\u0418\u0449\u0435\u043C \u0441\u0443\u0431\u0442\u0438\u0442\u0440\u044B\u2026" : "\u0414\u043E\u0433\u0440\u0443\u0437\u0438\u0442\u044C \u0441\u0443\u0431\u0442\u0438\u0442\u0440\u044B";
        get2.disabled = finding;
        get2.onclick = () => {
          if (!live) return account();
          if (!navigator.onLine) return notice("\u0414\u043B\u044F \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0438 \u0441\u0443\u0431\u0442\u0438\u0442\u0440\u043E\u0432 \u043D\u0443\u0436\u043D\u0430 \u0441\u0435\u0442\u044C");
          loadCaptions(r);
        };
        del.before(get2);
        if (!finding && captionJobs.get(r.key)) row2.querySelector("small").textContent += " \xB7 " + captionJobs.get(r.key);
      }
      const k = "frame.offline.position." + r.key;
      if (+localStorage.getItem(k) > 0) watch.textContent = "\u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440";
      buttons.set(r, watch);
      watch.onclick = async () => {
        var _a2, _b2, _c;
        try {
          if (r.hls && !((_a2 = navigator.serviceWorker) == null ? void 0 : _a2.controller)) {
            row2.querySelector("small").textContent = "\u0414\u043B\u044F \u0437\u0430\u043F\u0443\u0441\u043A\u0430 HLS \u043E\u0442\u043A\u0440\u043E\u0439 Frame \u0437\u0430\u043D\u043E\u0432\u043E.";
            return;
          }
          let file = r.hls ? { name: r.name, hls: new URL("./local-hls/" + encodeURIComponent(r.key) + "/index.m3u8", location.href).href } : await video(r);
          if (!r.hls && r.audio) {
            try {
              file = await preferTrack(file, r.audio.index, r.audio.count);
            } catch {
              if (!confirm("\u0421\u043E\u0441\u0442\u0430\u0432 \u0434\u043E\u0440\u043E\u0436\u0435\u043A MP4 \u043E\u0442\u043B\u0438\u0447\u0430\u0435\u0442\u0441\u044F \u043E\u0442 \u043A\u0430\u0442\u0430\u043B\u043E\u0433\u0430. \u041E\u0442\u043A\u0440\u044B\u0442\u044C \u0441 \u0438\u0441\u0445\u043E\u0434\u043D\u043E\u0439 \u043E\u0437\u0432\u0443\u0447\u043A\u043E\u0439?")) return;
            }
          }
          const family = r.sync ? copies.filter((c) => {
            var _a3;
            return ((_a3 = c.sync) == null ? void 0 : _a3.x.id) === r.sync.x.id && c.sync.owner === r.sync.owner;
          }) : [];
          const next = nextEpisode(family.map((c) => c.sync.u), (_b2 = r.sync) == null ? void 0 : _b2.u);
          const nextCopy = next && family.find((c) => c.sync.u === next);
          const series = family.filter((c) => c.sync.u.snumber).sort((a, b) => a.sync.u.snumber - b.sync.u.snumber || a.sync.u.number - b.sync.u.number);
          player([{ label: r.name }], Number(localStorage.getItem(k) ?? r.offset ?? 0), (t, duration) => {
            var _a3;
            localStorage.setItem(k, t);
            if (((_a3 = r.sync) == null ? void 0 : _a3.owner) === sync.session()) rememberPosition(r.sync.x, r.sync.u, t, duration || r.sync.u.duration);
          }, file, {
            episodes: series.map((c) => ({ season: c.sync.u.snumber, episode: c.sync.u.number, title: c.name })),
            episodeIndex: series.indexOf(r),
            selectEpisode: (i) => {
              var _a3;
              return (_a3 = buttons.get(series[i])) == null ? void 0 : _a3.click();
            },
            subtitles: r.captions,
            markers: (_c = r.sync) == null ? void 0 : _c.u.markers,
            next: nextCopy ? () => buttons.get(nextCopy).click() : null
          });
          automateCopy(r, k);
        } catch {
          row2.querySelector("small").textContent = "\u0412\u0438\u0434\u0435\u043E \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E. \u0423\u0434\u0430\u043B\u0438 \u0437\u0430\u043F\u0438\u0441\u044C \u0438 \u0437\u0430\u0433\u0440\u0443\u0437\u0438 \u0435\u0449\u0451 \u0440\u0430\u0437.";
        }
      };
      del.onclick = async () => {
        if (!confirm("\u0423\u0434\u0430\u043B\u0438\u0442\u044C \xAB" + r.name + "\xBB \u0438\u0437 \u043F\u0430\u043C\u044F\u0442\u0438 \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0430?")) return;
        try {
          await remove(r);
          localStorage.removeItem(k);
          const i = copies.indexOf(r);
          if (i >= 0) copies.splice(i, 1);
          drawShelf();
        } catch {
          row2.querySelector("small").textContent = "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0443\u0434\u0430\u043B\u0438\u0442\u044C \u0432\u0438\u0434\u0435\u043E. \u041E\u0431\u043D\u043E\u0432\u0438 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0443.";
        }
      };
      host.append(row2);
    }
  }
  var loaded = restoreLibrary();
  if ("serviceWorker" in navigator && location.protocol !== "file:" && location.hostname !== "appassets.androidplatform.net") {
    navigator.serviceWorker.register("./sw.js").then(() => navigator.serviceWorker.ready).then((reg) => {
      var _a;
      offlineReady = ((_a = reg.active) == null ? void 0 : _a.scriptURL) === new URL("./sw.js", location.href).href;
      drawShelf();
    }).catch(() => {
    });
  }
  var requestedUpdate = afterUpdate();
  render(requestedUpdate || !navigator.onLine ? 3 : 0);
})();
