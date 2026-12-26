(() => {
  // frame-web-src/download.js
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
  function fail(message, retry = false) {
    throw Object.assign(new Error(message), { reason: message, retry });
  }
  function delay(ms, signal) {
    return new Promise((resolve, reject) => {
      const abort = () => {
        clearTimeout(timer);
        reject(signal.reason);
      };
      const timer = setTimeout(() => {
        signal.removeEventListener("abort", abort);
        resolve();
      }, ms);
      if (signal.aborted) abort();
      else signal.addEventListener("abort", abort, { once: true });
    });
  }
  async function writeMP4(url, handle, signal, progress, refresh, wait = delay, blockSize = 16 * 1024 * 1024, control2 = {}) {
    var _a, _b, _c, _d;
    function stage(phase) {
      control2.phase = phase;
      control2.phaseSince = Date.now();
    }
    stage("disk");
    control2.lastData = control2.phaseSince;
    control2.headerMs = null;
    const file = await handle.createWritable();
    let bytes = 0, total = 0, tag = "", tail = new Uint8Array(), attempts = 0, verified = false;
    const header = new Uint8Array(12), windowSize = 65536;
    function remember(chunk) {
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
      control2.restart = false;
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
    function bufferRange(body, signal2) {
      const source = body.getReader();
      return new ReadableStream({
        start(controller) {
          signal2.addEventListener("abort", () => {
            source.cancel().catch(() => {
            });
            controller.error(signal2.reason);
          }, { once: true });
        },
        async pull(controller) {
          const { value, done } = await source.read();
          if (done) controller.close();
          else controller.enqueue(value);
        },
        cancel() {
          return source.cancel();
        }
      }, { highWaterMark: 8 * 1024 * 1024, size: (chunk) => chunk.byteLength });
    }
    function request(offset, end, background = false) {
      const connection = new AbortController();
      const abort = () => connection.abort();
      const headers = end !== null || offset ? { Range: "bytes=" + offset + "-" + (end ?? "") } : {};
      const sent = Date.now();
      const result = fetch(url, { headers, signal: connection.signal, credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer" }).then((response) => {
        const stream = background && adaptive && response.status === 206 && response.body && !connection.signal.aborted ? bufferRange(response.body, connection.signal) : response.body;
        return { response, stream, headerMs: Date.now() - sent };
      }).catch((error) => ({ error }));
      return { offset, end, abort, result, sent };
    }
    function discard() {
      for (const r of ahead.splice(0)) r.abort();
      control2.lanes = 0;
    }
    async function receive() {
      var _a2, _b2, _c2, _d2, _e;
      signal.throwIfAborted();
      const offset = bytes - tail.length;
      if (ahead.length && ahead[0].offset !== offset) discard();
      const back = adaptive && bounded && total && bytes > 8 * 1048576 && !ahead.length && (stalls === 1 || stalls === 2) ? (stalls === 1 ? 2 : 8) * 1048576 : 0;
      const end = back ? Math.min(total, bytes + 1048576) - 1 : ((_a2 = ahead[0]) == null ? void 0 : _a2.end) ?? (bounded && total && stalls !== 2 ? Math.min(total, bytes + Math.ceil(span / 2 ** Math.min(3, attempts))) - 1 : null);
      const replay = control2.replay && bytes > 0;
      control2.replay = false;
      if (replay) discard();
      const current = replay ? request(0, null) : ahead.shift() || request(back ? bytes - back : offset, end);
      if (back) (_b2 = control2.report) == null ? void 0 : _b2.call(control2, "\u041F\u0440\u043E\u0432\u0435\u0440\u044F\u0435\u043C \u0443\u0447\u0430\u0441\u0442\u043E\u043A \u0441 " + ((bytes - back) / 1048576).toFixed(1) + " \u041C\u0411 \xB7 \u043F\u0435\u0440\u0435\u043A\u0440\u044B\u0442\u0438\u0435 " + back / 1048576 + " \u041C\u0411");
      control2.lanes = 1 + ahead.length;
      const abort = () => {
        current.abort();
        discard();
      };
      control2.reconnect = abort;
      signal.addEventListener("abort", abort, { once: true });
      const replayTarget = bytes;
      let replayCursor;
      let reader, timer, phase = "network";
      let timedOut = false;
      const arm = () => {
        clearTimeout(timer);
        const headers = control2.phase === "headers";
        const budget = stalls === 1 ? 35e3 : 18e3;
        const ms = headers ? Math.max(3e3, budget - (Date.now() - current.sent)) : budget;
        timer = setTimeout(() => {
          timedOut = true;
          abort();
        }, ms);
      };
      try {
        let prefetch = function() {
          if (!partial || attempts || !verified || control2.hold || signal.aborted || expected !== end + 1) return;
          let start2 = ahead.length ? ahead[ahead.length - 1].end + 1 : expected;
          while (ahead.length < lanes - 1 && start2 < total) {
            const next = adaptive ? Math.min(maxSpan, span * 2 ** (ahead.length + 1)) : span;
            const stop = Math.min(total, start2 + next);
            ahead.push(request(Math.max(0, start2 - windowSize), stop - 1, true));
            start2 = stop;
          }
          control2.lanes = 1 + ahead.length;
        };
        stage("headers");
        arm();
        control2.headerMs = null;
        const { response: r, stream, error, headerMs } = await current.result;
        control2.headerMs = headerMs ?? null;
        if (error) throw error;
        signal.throwIfAborted();
        clearTimeout(timer);
        if (current.end !== null && [400, 416].includes(r.status)) {
          bounded = false;
          fail("\u0421\u0435\u0440\u0432\u0435\u0440 \u043E\u0442\u043A\u043B\u043E\u043D\u0438\u043B \u0434\u0438\u0430\u043F\u0430\u0437\u043E\u043D.", true);
        }
        if (![200, 206].includes(r.status)) fail("\u0421\u0435\u0440\u0432\u0435\u0440 \u0432\u0438\u0434\u0435\u043E \u0432\u0435\u0440\u043D\u0443\u043B HTTP " + r.status + ".", [401, 403, 408, 410, 429].includes(r.status) || r.status >= 500);
        if (current.offset > 0 && bytes > 8 * 1048576 && r.status === 200) fail("\u0421\u0435\u0440\u0432\u0435\u0440 \u043F\u0440\u043E\u0438\u0433\u043D\u043E\u0440\u0438\u0440\u043E\u0432\u0430\u043B \u0434\u0438\u0430\u043F\u0430\u0437\u043E\u043D. \u041F\u043E\u0432\u0442\u043E\u0440 \u0432\u0441\u0435\u0433\u043E \u0444\u0430\u0439\u043B\u0430 \u043F\u0440\u043E\u043F\u0443\u0449\u0435\u043D.", true);
        if (!r.body || !r.url.startsWith("https:")) fail("\u041D\u0435 \u043F\u043E\u043B\u0443\u0447\u0435\u043D \u0437\u0430\u0449\u0438\u0449\u0451\u043D\u043D\u044B\u0439 \u0432\u0438\u0434\u0435\u043E\u043F\u043E\u0442\u043E\u043A.");
        if (/text\/html|json|mpegurl/i.test(r.headers.get("content-type") || "")) fail("\u0412\u043C\u0435\u0441\u0442\u043E MP4 \u0441\u0435\u0440\u0432\u0435\u0440 \u0432\u0435\u0440\u043D\u0443\u043B \u0434\u0440\u0443\u0433\u043E\u0439 \u0444\u043E\u0440\u043C\u0430\u0442.");
        const node = (_c2 = new URL(r.url).hostname.match(/\.(ams|msk)-static-\d+\.cdntogo\.net$/i)) == null ? void 0 : _c2[1];
        (_d2 = control2.report) == null ? void 0 : _d2.call(control2, "HTTP " + r.status + " \xB7 " + headerMs + " \u043C\u0441 \u0434\u043E \u043E\u0442\u0432\u0435\u0442\u0430" + (node ? " \xB7 \u0443\u0437\u0435\u043B " + node.toUpperCase() : ""));
        const range = r.headers.get("content-range");
        const parsed = range == null ? void 0 : range.match(/^bytes (\d+)-(\d+)\/(\d+)$/i);
        const len = Number(r.headers.get("content-length")) || 0;
        const start = r.status === 206 ? current.offset : 0;
        if (r.status === 206 && range && (!parsed || +parsed[1] !== start || +parsed[2] < start || +parsed[2] >= +parsed[3] || len && +parsed[2] + 1 - start !== len)) fail("\u0421\u0435\u0440\u0432\u0435\u0440 \u043F\u0440\u0438\u0441\u043B\u0430\u043B \u043D\u0435\u0432\u0435\u0440\u043D\u044B\u0439 \u0434\u0438\u0430\u043F\u0430\u0437\u043E\u043D \u0444\u0430\u0439\u043B\u0430.");
        const partial = r.status === 206 && current.end !== null;
        const size = parsed ? +parsed[3] : partial ? total : len ? len + start : 0;
        if (partial && len && len > total - start) fail("\u0421\u0435\u0440\u0432\u0435\u0440 \u043F\u0440\u0438\u0441\u043B\u0430\u043B \u043B\u0438\u0448\u043D\u0438\u0435 \u0434\u0430\u043D\u043D\u044B\u0435.");
        const expected = parsed ? +parsed[2] + 1 : partial ? end + 1 : size;
        const etag = r.headers.get("etag");
        if (total && size && size !== total || etag && tag && etag !== tag) fail("\u0412\u0435\u0440\u0441\u0438\u044F \u0444\u0430\u0439\u043B\u0430 \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0430\u0441\u044C. \u0412\u044B\u0431\u0435\u0440\u0438 \u043A\u0430\u0447\u0435\u0441\u0442\u0432\u043E \u0437\u0430\u043D\u043E\u0432\u043E.");
        total = total || size;
        tag = tag || etag;
        if (bytes && !total) fail("\u0421\u0435\u0440\u0432\u0435\u0440 \u043D\u0435 \u0441\u043E\u043E\u0431\u0449\u0438\u043B \u0440\u0430\u0437\u043C\u0435\u0440 \u0444\u0430\u0439\u043B\u0430 \u0434\u043B\u044F \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0438 \u0434\u043E\u043A\u0430\u0447\u043A\u0438.");
        let cursor = start;
        const resume = bytes;
        let reportAt = 0;
        if (resume && start === 0) progress(bytes, total, "\u0421\u0432\u0435\u0440\u044F\u0435\u043C \u0443\u0436\u0435 \u0437\u0430\u0433\u0440\u0443\u0436\u0435\u043D\u043D\u0443\u044E \u0447\u0430\u0441\u0442\u044C\u2026");
        if (partial) progress(bytes, total, "\u0421\u0435\u0440\u0432\u0435\u0440 \u043F\u0440\u0438\u043D\u044F\u043B \u0434\u0438\u0430\u043F\u0430\u0437\u043E\u043D \xB7 HTTP 206");
        if (resume && start > 0) progress(bytes, total, "\u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0430\u0435\u043C \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0443");
        reader = stream.getReader();
        if (adaptive) prefetch();
        for (; ; ) {
          stage("read");
          arm();
          const { done, value } = await reader.read();
          clearTimeout(timer);
          signal.throwIfAborted();
          if (done) break;
          if (value.length) control2.lastData = Date.now();
          let pos = 0;
          if (cursor < resume) {
            pos = Math.min(value.length, resume - cursor);
            if (start === 0 && Date.now() >= reportAt) {
              reportAt = Date.now() + 500;
              progress(bytes, total, "\u041F\u043E\u0432\u0442\u043E\u0440\u043D\u043E \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u043E " + ((cursor + pos) / 1048576).toFixed(1) + " \u0438\u0437 " + (resume / 1048576).toFixed(1) + " \u041C\u0411");
            }
            for (let i = Math.max(0, offset - cursor); i < pos; i++) {
              if (value[i] !== tail[cursor + i - offset]) fail("\u0427\u0430\u0441\u0442\u0438 \u0432\u0438\u0434\u0435\u043E \u043D\u0435 \u0441\u043E\u0432\u043F\u0430\u043B\u0438. \u0417\u0430\u043F\u0438\u0441\u044C \u043E\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u0430.");
            }
          }
          cursor += value.length;
          if (replay) replayCursor = cursor;
          if (pos === value.length) continue;
          const chunk = value.subarray(pos);
          if (!verified) {
            header.set(chunk.subarray(0, 12 - bytes), bytes);
            if (bytes + chunk.length >= 12) {
              if (String.fromCharCode(...header.slice(4, 8)) !== "ftyp") fail("\u041E\u0442\u0432\u0435\u0442 \u0441\u0435\u0440\u0432\u0435\u0440\u0430 \u043D\u0435 \u043F\u043E\u0445\u043E\u0436 \u043D\u0430 MP4.");
              verified = true;
            }
          }
          if (partial && cursor > end + 1) fail("\u0421\u0435\u0440\u0432\u0435\u0440 \u043F\u0440\u0435\u0432\u044B\u0441\u0438\u043B \u0437\u0430\u043F\u0440\u043E\u0448\u0435\u043D\u043D\u044B\u0439 \u0434\u0438\u0430\u043F\u0430\u0437\u043E\u043D.");
          if (total && bytes + chunk.length > total) fail("\u0420\u0430\u0437\u043C\u0435\u0440 \u0444\u0430\u0439\u043B\u0430 \u043E\u0442\u043B\u0438\u0447\u0430\u0435\u0442\u0441\u044F \u043E\u0442 \u043E\u0436\u0438\u0434\u0430\u0435\u043C\u043E\u0433\u043E.");
          if (adaptive) prefetch();
          phase = "disk";
          stage("disk");
          await file.write(chunk, total, tag);
          remember(chunk);
          bytes += chunk.length;
          signal.throwIfAborted();
          if (control2.hold && (!total || bytes < total)) fail("\u041F\u0430\u0443\u0437\u0430", true);
          if (!adaptive) prefetch();
          progress(bytes, total, "");
          phase = "network";
        }
        if (!verified || bytes === resume || expected && bytes < expected) fail("\u0421\u0435\u0440\u0432\u0435\u0440 \u043F\u0440\u0435\u0440\u0432\u0430\u043B \u043F\u0435\u0440\u0435\u0434\u0430\u0447\u0443.", true);
      } catch (e) {
        discard();
        if (replay && typeof replayCursor === "number" && bytes === replayTarget && !signal.aborted && !control2.hold && !control2.restart)
          (_e = control2.report) == null ? void 0 : _e.call(control2, "\u041F\u043E\u0432\u0442\u043E\u0440\u043D\u043E \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u043E " + (replayCursor / 1048576).toFixed(1) + " \u0438\u0437 " + (replayTarget / 1048576).toFixed(1) + " \u041C\u0411");
        if (signal.aborted || e.reason || phase === "disk") throw e;
        if (total && bytes === total && verified) return;
        if (timedOut) fail("\u0421\u0435\u0440\u0432\u0435\u0440 \u0432\u0438\u0434\u0435\u043E \u043D\u0435 \u043F\u0440\u0438\u0441\u043B\u0430\u043B \u0434\u0430\u043D\u043D\u044B\u0435.", true);
        fail(bytes ? "\u0421\u043E\u0435\u0434\u0438\u043D\u0435\u043D\u0438\u0435 \u0441 \u0432\u0438\u0434\u0435\u043E\u0441\u0435\u0440\u0432\u0435\u0440\u043E\u043C \u043F\u0440\u0435\u0440\u0432\u0430\u043B\u043E\u0441\u044C." : "\u0411\u0440\u0430\u0443\u0437\u0435\u0440 \u043D\u0435 \u043F\u043E\u043B\u0443\u0447\u0438\u043B \u0444\u0430\u0439\u043B. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u0441\u0435\u0442\u044C \u0438\u043B\u0438 \u043E\u0442\u043A\u0440\u043E\u0439 \u043F\u0440\u044F\u043C\u0443\u044E \u0441\u0441\u044B\u043B\u043A\u0443.", true);
      } finally {
        control2.reconnect = null;
        clearTimeout(timer);
        signal.removeEventListener("abort", abort);
        current.abort();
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
      if (total && measured && total !== measured) fail("\u0420\u0430\u0437\u043C\u0435\u0440 \u0444\u0430\u0439\u043B\u0430 \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0441\u044F. \u0423\u0434\u0430\u043B\u0438 \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0443 \u0438 \u043D\u0430\u0447\u043D\u0438 \u0437\u0430\u043D\u043E\u0432\u043E.");
      total = total || measured || 0;
      while (!verified || bytes !== total) {
        signal.throwIfAborted();
        if (control2.hold) {
          discard();
          control2.hold = false;
          stage("disk");
          await ((_b = file.flush) == null ? void 0 : _b.call(file));
          signal.throwIfAborted();
          stage("paused");
          await control2.pause("");
          signal.throwIfAborted();
          control2.restart = true;
        }
        if (control2.restart) await reconnect();
        if (control2.hold) continue;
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
          if (control2.hold && (!total || bytes < total)) continue;
          if (control2.restart) continue;
          (_c = control2.report) == null ? void 0 : _c.call(control2, e.reason + " \xB7 " + (control2.phase === "headers" ? "\u043E\u0436\u0438\u0434\u0430\u043D\u0438\u0435 \u043E\u0442\u0432\u0435\u0442\u0430" : "\u043F\u0440\u0438\u0451\u043C \u0434\u0430\u043D\u043D\u044B\u0445"));
          breaks++;
          healthy = 0;
          stalls = bytes === before ? stalls + 1 : 0;
          if (adaptive) {
            lanes = Math.max(1, lanes - 1);
            span = Math.max(2 ** 21, span / 2);
          }
          if (bytes - before >= 1048576) attempts = 0;
          if (++attempts > 5 || stalls >= 3 && bytes > 0 && control2.pause && refresh) {
            if (stalls >= 3 && bytes > 0) e.reason = "\u0422\u0440\u0438 \u043F\u043E\u043F\u044B\u0442\u043A\u0438 \u0431\u0435\u0437 \u043D\u043E\u0432\u044B\u0445 \u0434\u0430\u043D\u043D\u044B\u0445. \u041F\u043E\u043F\u0440\u043E\u0431\u0443\u0439 \u0432\u043E\u0437\u043E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0443.";
            if (!control2.pause) throw e;
            stage("disk");
            await ((_d = file.flush) == null ? void 0 : _d.call(file));
            signal.throwIfAborted();
            stage("paused");
            await control2.pause(e.reason);
            signal.throwIfAborted();
            control2.restart = true;
            continue;
          }
          if (attempts === 4) bounded = false;
          stage("retry");
          progress(bytes, total, e.reason + " \u041F\u043E\u0432\u0442\u043E\u0440 " + attempts + "/5");
          const sleep = new AbortController();
          const wake = () => sleep.abort();
          control2.reconnect = wake;
          signal.addEventListener("abort", wake, { once: true });
          try {
            await wait(1e3 * 2 ** (attempts - 1), sleep.signal);
          } catch (err) {
            if (!sleep.signal.aborted) throw err;
          } finally {
            control2.reconnect = null;
            signal.removeEventListener("abort", wake);
          }
          signal.throwIfAborted();
          if (control2.restart || control2.hold) continue;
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

  // frame-web-src/vault.js
  var opening;
  function db() {
    if (!opening) opening = new Promise((resolve, reject) => {
      const req = indexedDB.open("tv.frame.offline.v1", 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore("videos", { keyPath: "key" });
        req.result.createObjectStore("parts");
      };
      req.onerror = () => reject(req.error);
      req.onsuccess = () => resolve(req.result);
    });
    return opening;
  }
  async function tx(fn, write = false) {
    const connection = await db();
    return new Promise((resolve, reject) => {
      const t = connection.transaction(["videos", "parts"], write ? "readwrite" : "readonly");
      let result;
      t.oncomplete = () => resolve(result == null ? void 0 : result.result);
      t.onabort = () => reject(t.error || new Error("stale"));
      result = fn(t.objectStore("videos"), t.objectStore("parts"), t);
    });
  }
  function storage(r) {
    return { async createWritable() {
      let buffer = [], pending = 0;
      async function commit(done = false) {
        if (!pending && !done) return;
        const blob = new Blob(buffer);
        const next = { ...r, bytes: r.bytes + pending, done };
        await tx((v, p, t) => {
          const q = v.get(r.key);
          q.onsuccess = () => {
            const prev = q.result;
            if (!prev || prev.created !== r.created || prev.bytes !== r.bytes || prev.done) return t.abort();
            if (pending) p.add(blob, [r.key, r.bytes]);
            v.put(next);
          };
        }, true);
        Object.assign(r, next);
        buffer = [];
        pending = 0;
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
          pending += chunk.length;
          if (pending >= 2097152) await commit();
        },
        flush: () => commit(),
        close: () => commit(true),
        abort: async () => {
        }
      };
    } };
  }

  // frame-web-src/transfer-worker.js
  var ac = new AbortController();
  var reply;
  var record;
  var last = 0;
  var control = { report: (text) => postMessage({ type: "log", text }) };
  function state() {
    const { phase, phaseSince, lastData, headerMs, lanes } = control;
    return { phase, phaseSince, lastData, headerMs, lanes };
  }
  function ask(type, detail) {
    return new Promise((resolve) => {
      reply = resolve;
      postMessage({ type, detail, state: state(), bytes: record == null ? void 0 : record.bytes });
    });
  }
  control.pause = async (reason) => {
    const replay = await ask("pause", reason);
    control.replay = !!replay;
  };
  async function run(m) {
    record = m.record;
    control.replay = m.replay;
    const timer = setInterval(() => postMessage({ type: "state", state: state() }), 750);
    try {
      await writeMP4(m.url, record ? storage(record) : m.handle, ac.signal, (bytes, total, msg) => {
        if (!msg && Date.now() - last < 250 && bytes !== total) return;
        last = Date.now();
        postMessage({ type: "progress", bytes, total, msg, state: state() });
      }, (rotate) => ask("refresh", !!rotate), void 0, void 0, control);
      postMessage({ type: "done", record });
    } catch (e) {
      postMessage({ type: "error", name: e.name, reason: e.reason, record });
    } finally {
      clearInterval(timer);
    }
  }
  onmessage = ({ data: m }) => {
    var _a;
    if (m.type === "run") run(m);
    if (m.type === "reply") {
      reply == null ? void 0 : reply(m.value);
      reply = null;
    }
    if (m.type === "abort") {
      ac.abort();
      reply == null ? void 0 : reply();
      reply = null;
    }
    if (m.type === "hold" || m.type === "restart") {
      control[m.type] = true;
      (_a = control.reconnect) == null ? void 0 : _a.call(control);
    }
  };
  postMessage({ type: "ready" });
})();
