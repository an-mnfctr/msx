(() => {
  // frame-web-src/api.js
  var origin = "https://api.service-kp.com";
  var error = (code, status = 0) => Object.assign(new Error(code), { code, status });
  var cancelled = () => new DOMException("Cancelled", "AbortError");
  var valid = (s) => typeof s === "string" && !!s.trim();
  var seconds = (n, fallback) => Number(n) > 0 && Number(n) < 2147483 ? Number(n) : fallback;
  function delay(ms, signal) {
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
  async function request(path, params, signal, method = "GET", form) {
    if (signal == null ? void 0 : signal.aborted) throw cancelled();
    const controller2 = new AbortController();
    const abort = () => controller2.abort();
    const timer = setTimeout(abort, 18e3);
    signal == null ? void 0 : signal.addEventListener("abort", abort, { once: true });
    try {
      let r, data;
      try {
        r = await fetch(origin + path + "?" + new URLSearchParams(params), {
          method,
          body: form ? new URLSearchParams(form) : void 0,
          signal: controller2.signal,
          cache: "no-store",
          credentials: "omit",
          redirect: "error",
          referrerPolicy: "no-referrer"
        });
        data = await r.json().catch(() => null);
      } catch {
        throw error("network");
      }
      if (signal == null ? void 0 : signal.aborted) throw cancelled();
      if (controller2.signal.aborted) throw error("network");
      const status = r.ok && Number(data == null ? void 0 : data.status) >= 400 ? Number(data.status) : r.status;
      if (!r.ok || status >= 400 || (data == null ? void 0 : data.error)) {
        const known = ["incorrect_client_credentials", "authorization_pending", "slow_down", "invalid_grant", "invalid_client", "access_denied", "expired_token", "authorization_expired", "code_expired", "invalid_token"];
        throw error(known.includes(data == null ? void 0 : data.error) ? data.error : "http_" + status, status);
      }
      if (!data || typeof data !== "object") throw error("bad_response");
      return data;
    } finally {
      clearTimeout(timer);
      signal == null ? void 0 : signal.removeEventListener("abort", abort);
      if (signal == null ? void 0 : signal.aborted) throw cancelled();
    }
  }
  var KinoAPI = class {
    #pair;
    #storage;
    #key;
    #client;
    #refreshing;
    #epoch = 0;
    constructor({ clientId, clientSecret, storage } = {}) {
      var _a;
      this.#client = { client_id: clientId, client_secret: clientSecret };
      this.#key = "frame.kp.session.v1." + (clientId || "");
      try {
        this.#storage = storage === void 0 ? window.localStorage : storage;
        const saved2 = JSON.parse(((_a = this.#storage) == null ? void 0 : _a.getItem(this.#key)) || "null");
        if (valid(saved2 == null ? void 0 : saved2.access_token) && valid(saved2.refresh_token) && Number.isFinite(saved2.until)) this.#pair = saved2;
      } catch {
      }
    }
    #oauth(grant_type, fields, signal) {
      if (!valid(this.#client.client_id) || !valid(this.#client.client_secret)) throw error("client_required");
      return request(
        grant_type === "refresh_token" ? "/oauth2/token" : "/oauth2/device",
        { grant_type, ...this.#client, ...fields },
        signal,
        "POST"
      );
    }
    async code({ signal } = {}) {
      const d = await this.#oauth("device_code", {}, signal);
      const code = d.code || d.device_code;
      if (!valid(code) || !valid(d.user_code)) throw error("bad_response");
      const uri = d.verification_uri || "https://kino.pub/device";
      if (!/^https:\/\/(?:www\.)?(?:kino\.pub|kino\.watch)\/device\/?$/i.test(uri)) throw error("invalid_verification_uri");
      const expires_in = seconds(d.expires_in, 600);
      return { code, user_code: d.user_code, verification_uri: uri, interval: seconds(d.interval, 5), expires_in, expiresAt: Date.now() + expires_in * 1e3 };
    }
    #save(d, epoch) {
      var _a;
      if (epoch !== this.#epoch) throw cancelled();
      if (!valid(d.access_token) || !valid(d.refresh_token)) throw error("bad_response");
      this.#pair = { access_token: d.access_token, refresh_token: d.refresh_token, until: Date.now() + seconds(d.expires_in, 3600) * 1e3 };
      try {
        (_a = this.#storage) == null ? void 0 : _a.setItem(this.#key, JSON.stringify(this.#pair));
      } catch {
      }
    }
    async poll(ticket, { signal } = {}) {
      const epoch = this.#epoch;
      const end = ticket.expiresAt || Date.now() + seconds(ticket.expires_in, 600) * 1e3;
      let ms = Math.max(5, seconds(ticket.interval, 5)) * 1e3;
      while (true) {
        await delay(Math.min(ms, end - Date.now()), signal);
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
          const data = await request("/v1" + path, { ...params, access_token: pair.access_token }, signal, form ? "POST" : "GET", form);
          if (epoch !== this.#epoch) throw cancelled();
          return data;
        } catch (e) {
          if (e.status !== 401 || i) throw e;
          await this.#renew(pair, epoch);
        }
      }
    }
  };

  // frame-web-src/client.ts
  var KP_CLIENT = Object.freeze({
    id: "xbmc",
    secret: "cgg3gtifu46urtfp2zp1nqtba0k2ezxh"
  });

  // frame-web-src/parse.ts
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
    const time = Math.max(0, num(w.time, num(o.time)));
    const status = watchStatus(w.status) ?? watchStatus(o.status) ?? (bool(o.watched) ? 1 : time > 0 ? 0 : -1);
    return { status, time };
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
    const list2 = Array.isArray(x) ? x : obj(x).history;
    const out = [];
    for (const e of objs(list2)) {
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
  function parseBookmarkFolder(x) {
    const o = obj(x);
    return { id: num(o.id), title: str(o.title), count: num(o.count) };
  }
  function parseItems(x, parse) {
    return objs(obj(x).items).map((v) => parse(v)).filter((v) => v.id > 0);
  }

  // frame-web-src/download.js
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
    const clean = (s) => String(s).replace(/[^\p{L}\p{N} ._()-]/gu, " ").trim().slice(0, 55);
    const part = u.snumber ? "S" + u.snumber + "E" + u.number : "\u0427\u0430\u0441\u0442\u044C " + u.number;
    return [clean(title) || "Frame", part, clean(f.quality || f.h + "p"), clean(f.codec || "")].filter(Boolean).join(" - ") + ".mp4";
  }
  async function writeMP4(url, handle, signal, progress) {
    const r = await fetch(url, { signal, credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer" });
    if (r.status !== 200 || !r.body || !r.url.startsWith("https:")) throw Error();
    const total = Number(r.headers.get("content-length")) || 0;
    const reader = r.body.getReader();
    let file, bytes = 0, header = new Uint8Array(12), verified = false;
    try {
      file = await handle.createWritable();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!verified) {
          header.set(value.subarray(0, 12 - bytes), bytes);
          if (bytes + value.length >= 12) {
            if (String.fromCharCode(...header.slice(4, 8)) !== "ftyp") throw Error();
            verified = true;
          }
        }
        await file.write(value);
        bytes += value.length;
        progress(bytes, total);
      }
      if (!verified || signal.aborted || total && bytes !== total) throw Error();
      await file.close();
    } catch (e) {
      await (file == null ? void 0 : file.abort().catch(() => {
      }));
      throw e;
    } finally {
      await reader.cancel().catch(() => {
      });
    }
  }

  // frame-web-src/main.js
  var db = [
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
  var api = new KinoAPI({ clientId: KP_CLIENT.id, clientSecret: KP_CLIENT.secret });
  var $ = (s) => document.querySelector(s);
  var main = $("main");
  var dialog = $("dialog");
  var body = $("#body");
  var esc = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  var secure = (url) => /^https:\/\//i.test(url || "") ? url : "";
  function typePoster(pic, info) {
    return info.startsWith("\u0421\u0435\u0437\u043E\u043D") ? "art/" + pic.slice(0, -1) + "-poster.webp" : "";
  }
  var demos = db.map(([pic, title, year, genre, plot, info, pct], i) => ({ id: i + 1, poster: typePoster(pic, info), img: "art/" + pic + ".webp", title, year, genre, plot, info, pct, type: info.startsWith("\u0421\u0435\u0437\u043E\u043D") ? "serial" : "movie" }));
  var normalize = (x) => ({ ...x, title: x.title.split(" / ")[0], poster: secure(x.posters.big), img: secure(x.posters.wide) || secure(x.posters.big), genre: x.genres.map((g) => g.title).join(", ") });
  var live = api.hasSession();
  var page = 0;
  var run = 0;
  var task = 0;
  var controller;
  var stream;
  var localURL;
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
  var box = (title, text, buttons = "") => `<div class="box"><h2>${esc(title)}</h2><p>${esc(text)}</p><div class="actions">${buttons}</div></div>`;
  var btn = (a, t, c = "") => `<button class="${c}" data-act="${a}">${t}</button>`;
  var meta = (x) => [x.year, x.genre, x.info].filter(Boolean).map(esc).join("\u3000\xB7\u3000");
  function row(title, list2, grid = false) {
    if (!list2.length) return "";
    return `<section><h2>${esc(title)}</h2><div class="line ${grid ? "grid" : ""}">${list2.map((x) => {
      var _a;
      if (!((_a = items.get(x.id)) == null ? void 0 : _a.resume)) items.set(x.id, x);
      return `<button class="card" data-detail="${x.id}"><div><picture><source media="(max-width: 650px)" srcset="${esc(x.poster || x.img)}"><img loading="lazy" src="${esc(x.img)}" alt=""></picture>${x.pct ? `<i><b style="width:${Math.min(x.pct, 100)}%"></b></i>` : ""}</div><span>${esc(x.title)}</span><small>${esc(x.info || [x.year, x.genre].filter(Boolean).join(" \xB7 "))}</small></button>`;
    }).join("")}</div></section>`;
  }
  var saveButton = (x) => `<button class="round" data-save="${x.id}" aria-label="${saved.has(x.id) ? "\u0423\u0431\u0440\u0430\u0442\u044C \u0438\u0437 \u041C\u043E\u0435\u0433\u043E" : "\u0412 \u041C\u043E\u0451"}">${saved.has(x.id) ? "\u2713" : "+"}</button>`;
  function hero(x) {
    items.set(x.id, x);
    return `<section class="hero"><img src="${esc(x.img)}" alt=""><div><h1>${esc(x.title)}</h1><div class="meta">${meta(x)}</div><p>${esc(x.plot)}</p><div class="actions"><button class="primary" data-play="${x.id}">\u25B6\u3000${x.pct ? "\u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C" : "\u0421\u043C\u043E\u0442\u0440\u0435\u0442\u044C"}</button><button data-detail="${x.id}" class="detail"><span>\u24D8</span> \u041F\u043E\u0434\u0440\u043E\u0431\u043D\u0435\u0435</button>${saveButton(x)}</div></div></section>`;
  }
  var list = async (path, params = {}) => parsePage(await api.get(path, { perpage: 32, ...params }), parseListItem).items.map(normalize);
  var history = async () => parseHistory(await api.get("/history", { perpage: 24 })).map(({ item, media, time }) => ({ ...normalize(item), resume: media.id, time, pct: media.duration ? 100 * time / media.duration : 0, info: media.snumber ? `\u0421\u0435\u0437\u043E\u043D ${media.snumber} \xB7 \u0421\u0435\u0440\u0438\u044F ${media.number}` : "" }));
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
  async function search() {
    const n = ++searchRun, t = $("#results");
    try {
      const result = live ? query ? await list("/items/search", { q: query, field: "title" }) : [] : demos.filter((x) => x.title.toLowerCase().includes(query.toLowerCase()));
      if (n === searchRun) t.innerHTML = row("\u0420\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442\u044B", result, true) || `<p class="note">${query ? "\u041D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E" : "\u0412\u0432\u0435\u0434\u0438 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0444\u0438\u043B\u044C\u043C\u0430 \u0438\u043B\u0438 \u0441\u0435\u0440\u0438\u0430\u043B\u0430"}</p>`;
    } catch {
      if (n === searchRun) t.textContent = "\u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u0438\u0441\u043A\u0430. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u0441\u043E\u0435\u0434\u0438\u043D\u0435\u043D\u0438\u0435.";
    }
  }
  async function render(i = 0) {
    const n = ++run;
    page = i;
    items.clear();
    scrollTo(0, 0);
    $("#account").textContent = live ? "\u0410\u043A\u043A\u0430\u0443\u043D\u0442" : "\u0412\u043E\u0439\u0442\u0438";
    document.querySelectorAll("nav button").forEach((b, j) => b.classList.toggle("active", i === j));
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
        clearTimeout(timeout);
        timeout = setTimeout(() => {
          if (n === run) search();
        }, 320);
      };
      search();
      return;
    }
    try {
      let html = "", after = () => {
      };
      if (i === 0) {
        let recent = demos.slice(1, 5), popular = demos.slice(5), fresh = demos.slice(0, 5), top = demos[0];
        if (live) {
          ;
          [recent, popular, fresh] = await Promise.all([history().catch(() => []), list("/items/popular", { type: "movie,serial" }), list("/items/fresh", { type: "movie,serial" }).catch(() => []), bookmarks().catch(() => [])]);
          if (n !== run) return;
          top = recent[0] || popular[0] || fresh[0];
          if (!top) throw Error();
          if (!top.plot) try {
            const d = await details(top.id);
            top = { ...top, plot: d.plot, img: d.img || top.img };
          } catch {
          }
        }
        if (n !== run) return;
        after = () => mobile(top, popular, fresh);
        html = hero(top) + row("\u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440", recent) + row("\u0421\u0435\u0439\u0447\u0430\u0441 \u0441\u043C\u043E\u0442\u0440\u044F\u0442", popular) + row("\u041D\u043E\u0432\u0438\u043D\u043A\u0438", fresh);
        if (matchMedia("(max-width:650px)").matches) html = hero(top) + row("\u0421\u0442\u043E\u0438\u0442 \u043F\u043E\u0441\u043C\u043E\u0442\u0440\u0435\u0442\u044C", live ? popular : demos.filter((x) => x.poster && x !== top)) + row("\u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440", recent) + row("\u041D\u043E\u0432\u0438\u043D\u043A\u0438", fresh);
      } else if (i === 3) {
        const mine = live ? await bookmarks() : demos.filter((x) => saved.has(x.id));
        if (n !== run) return;
        html = "<h2>\u041C\u043E\u0451</h2>" + tools() + (row("\u0418\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0435 \xB7 Frame", mine, true) || '<p class="note">\u041D\u0430\u0436\u043C\u0438 \xAB+\xBB \u043D\u0430 \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0435, \u0447\u0442\u043E\u0431\u044B \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0435\u0451 \u0437\u0434\u0435\u0441\u044C.</p>');
        if (live) html += row("\u0418\u0441\u0442\u043E\u0440\u0438\u044F", await history().catch(() => []));
      } else {
        const type = i === 1 ? "movie" : "serial";
        const data = live ? await list("/items", { type, page: 1 }) : demos.filter((x) => x.type === type);
        if (n !== run) return;
        html = row(i === 1 ? "\u0424\u0438\u043B\u044C\u043C\u044B" : "\u0421\u0435\u0440\u0438\u0430\u043B\u044B", data, true) || '<p class="note">\u0421\u043F\u0438\u0441\u043E\u043A \u043F\u0443\u0441\u0442</p>';
      }
      if (n === run) main.innerHTML = html + (!live ? '<p class="note">\u0414\u0435\u043C\u043E\u043A\u0430\u0442\u0430\u043B\u043E\u0433 \xB7 \u0412\u043E\u0439\u0434\u0438 \u0432 \u041A\u0438\u043D\u043E\u043F\u0430\u0431 \u0434\u043B\u044F \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0430 \u0438 \u0441\u0438\u043D\u0445\u0440\u043E\u043D\u0438\u0437\u0430\u0446\u0438\u0438.</p>' : "");
      if (n === run) after();
    } catch {
      if (n === run) main.innerHTML = box("\u041A\u0430\u0442\u0430\u043B\u043E\u0433 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D", "\u041F\u0440\u043E\u0432\u0435\u0440\u044C \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435 \u043A \u041A\u0438\u043D\u043E\u043F\u0430\u0431\u0443 \u0438\u043B\u0438 \u0432\u043E\u0439\u0434\u0438 \u0437\u0430\u043D\u043E\u0432\u043E.", btn("retry", "\u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u044C") + btn("account", "\u0410\u043A\u043A\u0430\u0443\u043D\u0442"));
    }
  }
  function account() {
    show(box(live ? "\u041A\u0438\u043D\u043E\u043F\u0430\u0431" : "\u0412\u0445\u043E\u0434 \u0432 \u041A\u0438\u043D\u043E\u043F\u0430\u0431", live ? "\u0417\u0430\u043A\u043B\u0430\u0434\u043A\u0438 \u0441\u043E\u0445\u0440\u0430\u043D\u044F\u044E\u0442\u0441\u044F \u0432 \u043F\u0430\u043F\u043A\u0435 Frame. \u0412\u044B\u0445\u043E\u0434 \u0443\u0434\u0430\u043B\u0438\u0442 \u0441\u0435\u0430\u043D\u0441 \u043D\u0430 \u044D\u0442\u043E\u043C \u0443\u0441\u0442\u0440\u043E\u0439\u0441\u0442\u0432\u0435." : "\u0421\u0435\u0439\u0447\u0430\u0441 \u043E\u0442\u043A\u0440\u044B\u0442 \u0434\u0435\u043C\u043E\u043A\u0430\u0442\u0430\u043B\u043E\u0433. \u0414\u043B\u044F \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0430 \u0432\u043E\u0439\u0434\u0438 \u043F\u043E \u043A\u043E\u0434\u0443. \u0410\u043A\u043A\u0430\u0443\u043D\u0442 \u043E\u0441\u0442\u0430\u043D\u0435\u0442\u0441\u044F \u043D\u0430 \u044D\u0442\u043E\u043C \u0443\u0441\u0442\u0440\u043E\u0439\u0441\u0442\u0432\u0435 \u0434\u043E \u0432\u044B\u0445\u043E\u0434\u0430.", live ? btn("logout", "\u0412\u044B\u0439\u0442\u0438") : btn("login", "\u041F\u043E\u043B\u0443\u0447\u0438\u0442\u044C \u043A\u043E\u0434", "primary")) + tools());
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
      live = true;
      saved.clear();
      query = "";
      close();
      render();
    } catch {
      if (n === task) body.innerHTML = box("\u0412\u0445\u043E\u0434 \u043D\u0435 \u0432\u044B\u043F\u043E\u043B\u043D\u0435\u043D", "\u041F\u0440\u043E\u0432\u0435\u0440\u044C \u0434\u043E\u0441\u0442\u0443\u043F \u043A \u041A\u0438\u043D\u043E\u043F\u0430\u0431\u0443 \u0438 \u0437\u0430\u043F\u0440\u043E\u0441\u0438 \u043D\u043E\u0432\u044B\u0439 \u043A\u043E\u0434.", btn("login", "\u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u044C"));
    }
  }
  async function details(id) {
    return normalize(parseItemDetail(await api.get("/items/" + id, { nolinks: 1 })));
  }
  async function detail(id, play = false) {
    var _a, _b, _c, _d;
    const n = show(box("\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0430\u2026", ""));
    try {
      let fill = function() {
        episode.innerHTML = units.map((u, i) => season && u.snumber !== +season.value ? "" : `<option value="${i}" ${i === selected ? "selected" : ""}>${season ? "\u0421\u0435\u0440\u0438\u044F " : "\u0427\u0430\u0441\u0442\u044C "}${u.number}${u.title ? " \xB7 " + esc(u.title) : ""}</option>`).join("");
        selected = +episode.value;
        update();
      };
      let x = items.get(id), units = [], selected = 0;
      if (live) {
        const d = await details(id);
        if (n !== task) return;
        units = d.seasons.length ? d.seasons.flatMap((s) => s.episodes.map((e) => ({ ...e, snumber: s.number }))) : d.videos;
        selected = Math.max(0, units.findIndex((u) => u.id === x.resume));
        if (((_a = units[selected]) == null ? void 0 : _a.id) === x.resume) units[selected].watching.time = x.time;
        x = { ...x, ...d, img: d.img || x.img, genre: d.genre || x.genre };
        if (play && units.length) return start(id, units[selected]);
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
      const info = [["\u0420\u0435\u0436\u0438\u0441\u0441\u0451\u0440", (_b = x.director) == null ? void 0 : _b.join(", ")], ["\u0412 \u0440\u043E\u043B\u044F\u0445", ((_c = x.cast) == null ? void 0 : _c.join(", ")) || cast], ["\u0421\u0442\u0440\u0430\u043D\u0430", (_d = x.countries) == null ? void 0 : _d.join(", ")], ["\u041E\u0437\u0432\u0443\u0447\u043A\u0430", x.voice]].filter(([, v]) => v).map(([k, v]) => `<div><small>${k}</small> ${esc(v)}</div>`).join("");
      const seasons = [...new Set(units.map((u) => u.snumber).filter(Boolean))];
      const seasonSelect = seasons.length ? `<select aria-label="\u0421\u0435\u0437\u043E\u043D">${seasons.map((s) => `<option value="${s}" ${units[selected].snumber === s ? "selected" : ""}>\u0421\u0435\u0437\u043E\u043D ${s}</option>`).join("")}</select>` : "";
      const picker = units.length > 1 || seasons.length ? `<div class="picker">${seasonSelect}<select aria-label="\u0421\u0435\u0440\u0438\u044F"></select></div>` : "";
      const brief = [x.type === "serial" ? "\u0421\u0435\u0440\u0438\u0430\u043B" : "\u0424\u0438\u043B\u044C\u043C", x.year, x.genre].filter(Boolean).join(" \xB7 ");
      body.innerHTML = `${x.img ? '<img class="cover" alt="" src="' + esc(x.img) + '">' : ""}<div class="box description"><h2>${esc(x.title)}</h2><small>${esc(brief)}</small><div class="ratings">${ratings}</div>${picker}<div class="actions">${btn("go", live ? "\u25B6 \u0421\u043C\u043E\u0442\u0440\u0435\u0442\u044C" : "\u0412\u043E\u0439\u0442\u0438 \u0434\u043B\u044F \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0430", "primary")}${saveButton(x)}${live && units.length ? btn("download", "\u2193 \u0421\u043A\u0430\u0447\u0430\u0442\u044C") : ""}</div><div class="downloads" hidden></div><h3>\u0421\u044E\u0436\u0435\u0442</h3><p>${esc(plot || x.plot || "\u041E\u043F\u0438\u0441\u0430\u043D\u0438\u0435 \u043F\u043E\u043A\u0430 \u043E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0443\u0435\u0442.")}</p><div class="facts">${info}</div></div>`;
      const b = $("[data-act=go]"), season = $('[aria-label="\u0421\u0435\u0437\u043E\u043D"]'), episode = $('[aria-label="\u0421\u0435\u0440\u0438\u044F"]');
      const resetDownloads = downloadPicker(x, () => units[selected]);
      const update = () => {
        var _a2;
        resetDownloads == null ? void 0 : resetDownloads();
        if (live) b.textContent = ((_a2 = units[selected]) == null ? void 0 : _a2.watching.time) > 0 && units[selected].watching.status !== 1 ? "\u25B6 \u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C" : "\u25B6 \u0421\u043C\u043E\u0442\u0440\u0435\u0442\u044C";
      };
      if (episode) {
        fill();
        episode.onchange = () => {
          selected = +episode.value;
          update();
        };
      }
      if (season) season.onchange = fill;
      update();
      b.onclick = () => live ? start(id, units[selected]) : account();
      b.focus({ preventScroll: true });
      dialog.scrollTop = 0;
    } catch {
      if (n === task) show(box("\u041E\u0448\u0438\u0431\u043A\u0430 \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0438", "\u041A\u0430\u0440\u0442\u043E\u0447\u043A\u0430 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u0430. \u041F\u043E\u043F\u0440\u043E\u0431\u0443\u0439 \u0435\u0449\u0451 \u0440\u0430\u0437."));
    }
  }
  async function start(id, u) {
    const n = show(box("\u041F\u043E\u0434\u0433\u043E\u0442\u043E\u0432\u043A\u0430 \u0432\u0438\u0434\u0435\u043E", ""));
    try {
      if (!u) throw Error();
      const { files } = parseMediaLinks(await api.get("/items/media-links", { mid: u.id }));
      if (n !== task) return;
      const options = files.map((f) => {
        const hls = secure(f.urls.hls4) || secure(f.urls.hls2) || secure(f.urls.hls), direct = secure(f.urls.http);
        return { hls, direct, label: [f.quality || f.h + "p", f.codec].join(" "), height: f.h || parseInt(f.quality) || 0 };
      }).filter((f) => f.hls || f.direct).sort((a, b) => b.height - a.height);
      if (!options.length) throw Error();
      player(options, u.watching.status === 1 ? 0 : u.watching.time, (time) => api.get("/watching/marktime", { id, video: u.number, time, ...u.snumber ? { season: u.snumber } : {} }).catch(() => {
      }));
    } catch {
      if (n === task) show(box("\u0412\u0438\u0434\u0435\u043E \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E", "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u043E\u043B\u0443\u0447\u0438\u0442\u044C \u0441\u0441\u044B\u043B\u043A\u0443. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u043F\u043E\u0434\u043F\u0438\u0441\u043A\u0443 \u0438 \u0434\u043E\u0441\u0442\u0443\u043F \u043A \u0432\u0438\u0434\u0435\u043E\u0441\u0435\u0440\u0432\u0435\u0440\u0443."));
    }
  }
  function player(options, time, save, file) {
    show(`<video controls playsinline></video><div class="box"><select aria-label="\u041A\u0430\u0447\u0435\u0441\u0442\u0432\u043E">${options.map((f, i) => `<option value="${i}">${esc(f.label)}</option>`).join("")}</select> <select aria-label="\u0417\u0432\u0443\u043A" hidden></select><p id="error"></p></div>`, true);
    const v = $("video"), quality = $("select"), audio = $("[aria-label=\u0417\u0432\u0443\u043A]");
    if (file) {
      localURL = URL.createObjectURL(file);
      options[0].direct = localURL;
    }
    let last = -1, ready = false;
    function persist() {
      if (ready && v.currentTime > 0 && last !== Math.floor(v.currentTime)) save(last = Math.floor(v.currentTime));
    }
    stop = persist;
    v.onpause = persist;
    v.ontimeupdate = () => {
      if (v.currentTime >= last + 20) persist();
    };
    function load(i, pos) {
      var _a;
      ready = false;
      stream == null ? void 0 : stream.destroy();
      stream = null;
      const f = options[i];
      audio.hidden = true;
      $("#error").textContent = "";
      v.onloadedmetadata = () => {
        if (pos > 0 && pos < v.duration - 3) v.currentTime = pos;
        ready = true;
        v.play().catch(() => {
        });
      };
      const fail = () => {
        if ($("#error")) $("#error").textContent = "\u0412\u0438\u0434\u0435\u043E \u043D\u0435 \u043E\u0442\u043A\u0440\u044B\u043B\u043E\u0441\u044C. \u041F\u043E\u043F\u0440\u043E\u0431\u0443\u0439 \u0434\u0440\u0443\u0433\u043E\u0435 \u043A\u0430\u0447\u0435\u0441\u0442\u0432\u043E \u0438\u043B\u0438 \u043A\u043E\u0434\u0435\u043A.";
      };
      v.onerror = fail;
      if (f.hls && !v.canPlayType("application/vnd.apple.mpegurl") && ((_a = window.Hls) == null ? void 0 : _a.isSupported())) {
        const h = stream = new Hls({ maxBufferLength: 25 });
        h.on(Hls.Events.ERROR, (_, d) => {
          if (d.fatal) {
            if (f.direct) {
              h.destroy();
              v.src = f.direct;
            } else fail();
          }
        });
        h.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => {
          audio.innerHTML = h.audioTracks.map((a, i2) => `<option value="${i2}">${esc(a.name || a.lang || i2 + 1)}</option>`).join("");
          audio.hidden = h.audioTracks.length < 2;
          const ru = h.audioTracks.findIndex((a) => /^ru/i.test(a.lang) || /рус/i.test(a.name));
          if (ru >= 0) h.audioTrack = ru;
          audio.value = h.audioTrack;
          audio.onchange = () => h.audioTrack = Number(audio.value);
        });
        h.loadSource(f.hls);
        h.attachMedia(v);
      } else v.src = v.canPlayType("application/vnd.apple.mpegurl") && f.hls || f.direct || f.hls;
      v.play().catch(() => {
      });
    }
    quality.onchange = () => load(Number(quality.value), v.currentTime);
    load(0, time);
    v.focus();
  }
  $("#file").onchange = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const k = "frame.file." + f.name + f.size + f.lastModified;
    player([{ label: f.name }], Number(localStorage.getItem(k)), (t) => localStorage.setItem(k, t), f);
    e.target.value = "";
  };
  $("#close").onclick = close;
  $("#account").onclick = account;
  dialog.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  window.frameBack = () => {
    if (dialog.open) {
      close();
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
      return render(+d.tab);
    }
    if (d.detail) return detail(+d.detail);
    if (d.play) return detail(+d.play, true);
    if (d.save) return toggle(+d.save);
    if (d.act === "retry") render(page);
    if (d.act === "account") account();
    if (d.act === "login") login();
    if (d.act === "file") $("#file").click();
    if (d.act === "logout") {
      api.logout();
      live = false;
      folder = null;
      query = "";
      saved = new Set(JSON.parse(localStorage.getItem("frame.demo") || "[]"));
      close();
      render();
    }
  };
  render();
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
  function downloadPicker(x, getUnit) {
    const toggle2 = body.querySelector("[data-act=download]");
    if (!toggle2) return;
    const panel = body.querySelector(".downloads");
    let revision = 0, transfer;
    const owner = task;
    function reset() {
      revision++;
      panel.hidden = true;
      panel.replaceChildren();
      toggle2.setAttribute("aria-expanded", "false");
    }
    function busy(state) {
      body.querySelectorAll("select,button:not([data-act=cancel])").forEach((el) => el.disabled = state);
    }
    stop = () => transfer == null ? void 0 : transfer.abort();
    toggle2.onclick = async () => {
      if (!panel.hidden) return reset();
      const u = getUnit(), rev = ++revision;
      toggle2.setAttribute("aria-expanded", "true");
      panel.hidden = false;
      panel.textContent = "\u041F\u0440\u043E\u0432\u0435\u0440\u044F\u0435\u043C \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u044B\u0435 \u0444\u0430\u0439\u043B\u044B\u2026";
      try {
        const files = mp4Files(parseMediaLinks(await api.get("/items/media-links", { mid: u.id })).files);
        if (owner !== task || rev !== revision) return;
        if (!files.length) {
          panel.textContent = "\u041F\u0440\u044F\u043C\u043E\u0433\u043E MP4 \u0434\u043B\u044F \u044D\u0442\u043E\u0439 \u0432\u0435\u0440\u0441\u0438\u0438 \u043D\u0435\u0442. \u0414\u043E\u0441\u0442\u0443\u043F\u0435\u043D \u0442\u043E\u043B\u044C\u043A\u043E \u043E\u043D\u043B\u0430\u0439\u043D-\u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440.";
          return;
        }
        const android = location.hostname === "appassets.androidplatform.net";
        const picker = !android && typeof window.showSaveFilePicker === "function";
        panel.innerHTML = '<strong>\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C MP4</strong><p>\u0412 \u0444\u0430\u0439\u043B\u0435 \u043E\u0441\u0442\u0430\u043D\u0443\u0442\u0441\u044F \u0432\u0441\u0442\u0440\u043E\u0435\u043D\u043D\u044B\u0435 \u0437\u0432\u0443\u043A\u043E\u0432\u044B\u0435 \u0434\u043E\u0440\u043E\u0436\u043A\u0438. \u041F\u0435\u0440\u0435\u0434 \u043F\u043E\u0435\u0437\u0434\u043A\u043E\u0439 \u043F\u0440\u043E\u0432\u0435\u0440\u044C \u043E\u0437\u0432\u0443\u0447\u043A\u0443.</p><div class="actions"></div><p role="status"></p>';
        const actions = panel.querySelector(".actions"), status = panel.querySelector("[role=status]");
        const tip = "\u0415\u0441\u043B\u0438 \u043E\u0442\u043A\u0440\u044B\u043B\u043E\u0441\u044C \u0432\u0438\u0434\u0435\u043E, \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0439 \u043C\u0435\u043D\u044E \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0430. \u041D\u0430 iPhone \u0432\u044B\u0431\u0435\u0440\u0438 \xAB\u041F\u043E\u0434\u0435\u043B\u0438\u0442\u044C\u0441\u044F\xBB \u2192 \xAB\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0432 \u0424\u0430\u0439\u043B\u044B\xBB \u2192 \xAB\u041D\u0430 iPhone\xBB.";
        if (!picker && !android) status.textContent = tip;
        for (const f of files) {
          const url = f.urls.http, name = filename(x.title, u, f);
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
            e.preventDefault();
            if (transfer) return;
            const ac = transfer = new AbortController();
            const cancel = document.createElement("button");
            cancel.dataset.act = "cancel";
            cancel.textContent = "\u041E\u0442\u043C\u0435\u043D\u0438\u0442\u044C";
            cancel.onclick = () => ac.abort();
            busy(true);
            actions.hidden = true;
            panel.append(cancel);
            try {
              const handle = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: "\u0412\u0438\u0434\u0435\u043E MP4", accept: { "video/mp4": [".mp4"] } }] });
              status.textContent = "\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0430\u2026 \u041D\u0435 \u0437\u0430\u043A\u0440\u044B\u0432\u0430\u0439 \u043E\u043A\u043D\u043E.";
              await writeMP4(url, handle, ac.signal, (bytes, total) => {
                status.textContent = "\u0417\u0430\u0433\u0440\u0443\u0436\u0435\u043D\u043E " + (bytes / 1048576).toFixed(1) + " \u041C\u0411" + (total ? " \xB7 " + Math.floor(100 * bytes / total) + "%" : "");
              });
              status.textContent = "\u0421\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u043E \u0432 \xAB" + handle.name + "\xBB. \u041E\u0442\u043A\u0440\u044B\u0442\u044C \u0444\u0430\u0439\u043B \u043C\u043E\u0436\u043D\u043E \u0447\u0435\u0440\u0435\u0437 \xAB\u041C\u043E\u0451\xBB.";
            } catch (err) {
              if (ac.signal.aborted || err.name === "AbortError") status.textContent = "\u0421\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u0435 \u043E\u0442\u043C\u0435\u043D\u0435\u043D\u043E.";
              else {
                status.textContent = "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0437\u0430\u043F\u0438\u0441\u0430\u0442\u044C \u0444\u0430\u0439\u043B. " + tip;
                const fallback = link.cloneNode(true);
                fallback.textContent = "\u041E\u0442\u043A\u0440\u044B\u0442\u044C MP4";
                status.append(" ", fallback);
              }
            } finally {
              if (task === owner) busy(false);
              cancel.remove();
              actions.hidden = false;
              transfer = null;
            }
          };
          actions.append(link);
        }
        panel.scrollIntoView({ block: "nearest" });
      } catch {
        if (owner === task && rev === revision) panel.textContent = "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u043E\u043B\u0443\u0447\u0438\u0442\u044C \u0444\u0430\u0439\u043B. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435 \u0438 \u043F\u043E\u0432\u0442\u043E\u0440\u0438 \u043F\u043E\u043F\u044B\u0442\u043A\u0443.";
      }
    };
    return reset;
  }
})();
