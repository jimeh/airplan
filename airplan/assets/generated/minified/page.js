(() => {
  function ot(a) {
    return a === "system" || a === "light" || a === "dark";
  }
  function oe(a, h) {
    try {
      return a?.getItem(h) ?? null;
    } catch {
      return null;
    }
  }
  function F(a, h, g) {
    try {
      if (g === null)
        a?.removeItem(h);
      else
        a?.setItem(h, g);
    } catch {}
  }
  function Ne(a, h, g) {
    let w = oe(g, "airplan-color-mode");
    if (w === null) {
      let A = oe(g, "airplan-theme");
      if (w = A === "light" || A === "dark" ? A : "system", w !== "system")
        F(g, "airplan-color-mode", w);
    }
    let S = ot(w) ? w : "system", M = new Set(a.themes.map((A) => A.id)), f = oe(g, "airplan-light-theme"), p = oe(g, "airplan-dark-theme"), d = f !== null && M.has(f) ? f : a.defaultLight, x = p !== null && M.has(p) ? p : a.defaultDark;
    return xe(a, S, d, x, h);
  }
  function xe(a, h, g, w, S) {
    let M = new Map(a.themes.map((_) => [_.id, _])), f = M.has(g) ? g : a.defaultLight, p = M.has(w) ? w : a.defaultDark, d = h === "system" ? S ? "dark" : "light" : h, x = d === "light" ? f : p, A = M.get(x)?.variant ?? d;
    return { mode: h, resolvedMode: d, lightTheme: f, darkTheme: p, theme: x, variant: A };
  }
  function qe(a, h) {
    if (h === "system")
      F(a, "airplan-color-mode", null), F(a, "airplan-theme", null);
    else
      F(a, "airplan-color-mode", h), F(a, "airplan-theme", h);
  }
  function Ve(a, h, g) {
    F(a, h === "light" ? "airplan-light-theme" : "airplan-dark-theme", g);
  }
  function Ue(a) {
    return oe(a, "airplan-fixed-navbar") !== "false";
  }
  function De(a, h) {
    F(a, "airplan-fixed-navbar", h ? null : "false");
  }
  function Pe(a) {
    return {
      mode: a.mode,
      resolvedMode: a.resolvedMode,
      theme: a.theme,
      variant: a.variant
    };
  }

  (function() {
    let a = document, h = a.documentElement;
    a.querySelectorAll(".js-only").forEach((l) => {
      l.hidden = !1;
    });
    let g = window.__AIRPLAN_THEME_CATALOG__;
    if (!g)
      return;
    let w = g, S = window.matchMedia("(prefers-color-scheme: dark)"), M;
    try {
      M = window.localStorage;
    } catch {}
    let f = window.__airplanThemeState ?? Ne(w, S.matches, M), p = a.querySelector("[data-airplan-appearance-trigger]"), d = a.querySelector("[data-airplan-appearance-panel]"), x = a.querySelector('select[data-airplan-theme-slot="light"]'), A = a.querySelector('select[data-airplan-theme-slot="dark"]'), _ = a.querySelector("input[data-airplan-fixed-navbar]"), X = Array.from(a.querySelectorAll("[data-airplan-color-mode]"));
    if (d)
      a.body.appendChild(d);
    function U(l) {
      if (!l || l.options.length > 0)
        return;
      for (let [u, Z] of [
        ["light", "Light themes"],
        ["dark", "Dark themes"]
      ]) {
        let T = a.createElement("optgroup");
        T.label = Z;
        for (let C of w.themes) {
          if (C.variant !== u)
            continue;
          let I = a.createElement("option");
          I.value = C.id, I.textContent = C.name, T.append(I);
        }
        if (T.children.length > 0)
          l.append(T);
      }
    }
    U(x), U(A);
    function J(l, u = !0) {
      if (f = l, window.__airplanThemeState = f, h.dataset.airplanMode = f.mode, h.dataset.airplanResolvedMode = f.resolvedMode, h.dataset.airplanTheme = f.theme, h.dataset.airplanThemeVariant = f.variant, X.forEach((Z) => {
        let T = Z.dataset.airplanColorMode === f.mode;
        Z.classList.toggle("active", T), Z.setAttribute("aria-pressed", String(T));
      }), x)
        x.value = f.lightTheme;
      if (A)
        A.value = f.darkTheme;
      if (u)
        window.dispatchEvent(new CustomEvent("airplan:themechange", { detail: Pe(f) }));
    }
    function ee(l = {}) {
      J(xe(w, l.mode ?? f.mode, l.lightTheme ?? f.lightTheme, l.darkTheme ?? f.darkTheme, S.matches));
    }
    function te(l, u = !1) {
      if (!d || !p)
        return;
      if (l)
        j();
      if (d.hidden = !l, p.setAttribute("aria-expanded", String(l)), l)
        d.querySelector("button,select,input")?.focus();
      else if (u)
        p.focus();
    }
    function j() {
      if (!d || !p)
        return;
      let l = p.getBoundingClientRect(), u = p.closest(".toolbar")?.getBoundingClientRect(), Z = a.documentElement.clientWidth, T = Math.min(304, Z - 32), C = Math.max(16, Z - l.right), I = (u?.bottom ?? l.bottom) + 8;
      d.style.setProperty("--airplan-appearance-top", `${Math.max(16, I)}px`), d.style.setProperty("--airplan-appearance-right", `${Math.min(C, Math.max(16, Z - T - 16))}px`);
    }
    p?.addEventListener("click", () => te(Boolean(d?.hidden ?? !0))), X.forEach((l) => l.addEventListener("click", () => {
      let u = l.dataset.airplanColorMode;
      if (!u)
        return;
      qe(M, u), ee({ mode: u });
    }));
    function le(l, u) {
      Ve(M, l, u.value), window.dispatchEvent(new CustomEvent("airplan:themeprepare", { detail: { theme: u.value } })), ee(l === "light" ? { lightTheme: u.value } : { darkTheme: u.value });
    }
    if (x?.addEventListener("change", () => le("light", x)), A?.addEventListener("change", () => le("dark", A)), _?.addEventListener("change", () => {
      let l = _.checked;
      De(M, l), h.dataset.airplanFixedNavbar = String(l), window.dispatchEvent(new CustomEvent("airplan:navbarchange", { detail: { fixed: l } })), j();
    }), S.addEventListener("change", () => {
      if (f.mode === "system")
        ee();
    }), a.addEventListener("keydown", (l) => {
      if (l.key === "Escape" && d && !d.hidden)
        l.preventDefault(), te(!1, !0);
    }), a.addEventListener("pointerdown", (l) => {
      if (!d || d.hidden || !p)
        return;
      let u = l.target;
      if (!(u instanceof Node) || d.contains(u) || p.contains(u))
        return;
      let T = (u instanceof Element ? u : u.parentElement)?.closest('a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"])'), C = d.contains(a.activeElement) && !T;
      if (te(!1), C)
        setTimeout(() => {
          if (a.activeElement === a.body || d.contains(a.activeElement))
            p.focus();
        });
    }), window.addEventListener("resize", () => {
      if (d && !d.hidden)
        j();
    }), window.addEventListener("scroll", () => {
      if (d && !d.hidden)
        j();
    }), _)
      _.checked = Ue(M);
    J(f, !1);
  })();

  var Ie = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.749.749 0 0 1 1.275.326.749.749 0 0 1-.215.734L9.06 8l3.22 3.22a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215L8 9.06l-3.22 3.22a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z"/></svg>';
  var Oe = '<svg class="icon icon-check" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M13.78 4.22a.75.75 0 0 1 0 1.06l-7.25 7.25a.75.75 0 0 1-1.06 0L2.22 9.28a.751.751 0 0 1 .018-1.042.751.751 0 0 1 1.042-.018L6 10.94l6.72-6.72a.75.75 0 0 1 1.06 0Z"/></svg>', $e = '<svg class="icon icon-copy" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M0 6.75C0 5.784.784 5 1.75 5h1.5a.75.75 0 0 1 0 1.5h-1.5a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h7.5a.25.25 0 0 0 .25-.25v-1.5a.75.75 0 0 1 1.5 0v1.5A1.75 1.75 0 0 1 9.25 16h-7.5A1.75 1.75 0 0 1 0 14.25Z"/><path d="M5 1.75C5 .784 5.784 0 6.75 0h7.5C15.216 0 16 .784 16 1.75v7.5A1.75 1.75 0 0 1 14.25 11h-7.5A1.75 1.75 0 0 1 5 9.25Zm1.75-.25a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h7.5a.25.25 0 0 0 .25-.25v-7.5a.25.25 0 0 0-.25-.25Z"/></svg>';
  var ze = '<svg class="icon icon-x" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.749.749 0 0 1 1.275.326.749.749 0 0 1-.215.734L9.06 8l3.22 3.22a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215L8 9.06l-3.22 3.22a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z"/></svg>';
  var Ke = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M5.75 2.5h8.5a.75.75 0 0 1 0 1.5h-8.5a.75.75 0 0 1 0-1.5Zm0 5h8.5a.75.75 0 0 1 0 1.5h-8.5a.75.75 0 0 1 0-1.5Zm0 5h8.5a.75.75 0 0 1 0 1.5h-8.5a.75.75 0 0 1 0-1.5ZM2 14a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm1-6a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM2 4a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z"/></svg>';

  (function() {
    var a = document, h = 4194304;
    let g = a.getElementById("rendered");
    if (!g)
      return;
    let w = g;
    var S = a.querySelector('meta[name="airplan-versions"]'), M = a.querySelector('meta[name="airplan-revision-chain"]'), f = a.querySelector('meta[name="airplan-page-path"]'), p = a.querySelector('meta[name="airplan-entrypoint"]'), d = S ? new URL(S.content, window.location.href) : null, x = d ? new URL("./", d) : null, A = x ? x.pathname.split("/").filter(Boolean) : [], _ = A.slice(0, -1);
    function X(e, t) {
      if (typeof e !== "string")
        return null;
      try {
        var r = new URL(e);
        if (r.origin !== window.location.origin || r.username || r.password || r.search || r.hash)
          return null;
        var i = r.pathname.split("/").filter(Boolean);
        if (i.length !== _.length + 2 || !_.every(function(s, o) {
          return i[o] === s;
        }) || !/^[a-z2-7]{26}$/.test(i[i.length - 2]))
          return null;
        var n = i[i.length - 1];
        if (t ? n !== ".airplan-changes.diff" : !n.endsWith(".html"))
          return null;
        return r.href;
      } catch {
        return null;
      }
    }
    function U(e) {
      if (typeof e !== "string" || e === "" || e.startsWith("/") || e.includes("\\"))
        return !1;
      var t = e.split("/");
      return t.every(function(r) {
        var i = r.toLowerCase(), n = Array.from(r).some(function(s) {
          var o = s.codePointAt(0) || 0;
          return o < 32 || o === 127;
        });
        if (!r || r === "." || r === ".." || i.startsWith(".airplan-") || i === ".airplan.json" || n || /[. ]$/.test(r) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(r))
          return !1;
        return !0;
      });
    }
    function J(e, t) {
      if (!U(t))
        return null;
      var r = String(t).split("/").map(function(n) {
        return encodeURIComponent(n);
      }).join("/"), i = new URL(r, e);
      if (i.origin !== e.origin || i.username || i.password || i.search || i.hash || !i.pathname.startsWith(e.pathname))
        return null;
      return i.href;
    }
    async function ee(e) {
      if (!e.ok)
        throw Error("marker request failed");
      var t = e.headers.get("content-length");
      if (t && /^\d+$/.test(t) && Number(t) > h) {
        if (e.body)
          await e.body.cancel("marker is too large");
        throw Error("marker is too large");
      }
      if (!e.body || typeof e.body.getReader !== "function")
        throw Error("bounded marker stream is unavailable");
      var r = e.body.getReader(), i = [], n = 0;
      try {
        for (;; ) {
          var s = await r.read();
          if (s.done)
            break;
          if (n += s.value.byteLength, n > h)
            throw await r.cancel("marker is too large"), Error("marker is too large");
          i.push(s.value);
        }
      } finally {
        r.releaseLock();
      }
      var o = new Uint8Array(n), b = 0;
      i.forEach(function(R) {
        o.set(R, b), b += R.byteLength;
      });
      var L = new TextDecoder("utf-8", { fatal: !0 }).decode(o);
      return te(L), JSON.parse(L);
    }
    function te(e) {
      var t = 0;
      function r() {
        while (/\s/.test(e[t] || ""))
          t += 1;
      }
      function i() {
        if (e[t] !== '"')
          throw Error("JSON string is invalid");
        var s = t++;
        while (t < e.length) {
          var o = e[t++];
          if (o === '"')
            return JSON.parse(e.slice(s, t));
          if (o === "\\")
            t += 1;
        }
        throw Error("JSON string is incomplete");
      }
      function n() {
        if (r(), e[t] === "{") {
          t += 1, r();
          var s = new Set;
          if (e[t] === "}") {
            t += 1;
            return;
          }
          for (;; ) {
            r();
            var o = i();
            if (s.has(o))
              throw Error("JSON object has a duplicate field");
            if (s.add(o), r(), e[t++] !== ":")
              throw Error("JSON object is invalid");
            n(), r();
            var b = e[t++];
            if (b === "}")
              return;
            if (b !== ",")
              throw Error("JSON object is invalid");
          }
        }
        if (e[t] === "[") {
          if (t += 1, r(), e[t] === "]") {
            t += 1;
            return;
          }
          for (;; ) {
            n(), r();
            var b = e[t++];
            if (b === "]")
              return;
            if (b !== ",")
              throw Error("JSON array is invalid");
          }
        }
        if (e[t] === '"') {
          i();
          return;
        }
        var L = e.slice(t).match(/^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/);
        if (!L)
          throw Error("JSON value is invalid");
        t += L[0].length;
      }
      if (n(), r(), t !== e.length)
        throw Error("JSON has trailing content");
    }
    function j(e, t, r, i) {
      if (!C(e))
        throw Error("marker is invalid");
      var n = e, s = t.pathname.split("/").filter(Boolean), o = s[s.length - 1] || "";
      if (n.schema !== "airplan-upload" || n.version !== 6 && n.version !== 7 || n.kind !== "document" || n.directory !== o || !/^[a-z2-7]{26}$/.test(n.directory) || !We(n.created_at) || n.format !== "md" || !I(n.slug) || n.entrypoint !== n.slug + ".html" || !C(n.producer) || n.producer.name !== "airplan" || typeof n.producer.version !== "string" || n.producer.version.trim() !== n.producer.version || n.producer.version === "" || !l(n.render) || !C(n.revision) || n.revision.number !== r.number || n.revision.chain_id !== i || (n.revision.number === 1 ? n.revision.previous_url !== void 0 : typeof n.revision.previous_url !== "string" || !je(n.revision.previous_url)) || !Array.isArray(n.objects) || !Array.isArray(n.pages) || n.pages.length === 0)
        throw Error("marker identity is invalid");
      var b = J(t, n.entrypoint);
      if (b !== r.safeURL)
        throw Error("marker entrypoint is invalid");
      if (n.title !== void 0 && typeof n.title !== "string" || n.repo !== void 0 && !Fe(n.repo) || n.objects.length === 0)
        throw Error("marker shape is invalid");
      var L = Ye(n), R = new Set, z = new Set, P = new Set, K = new Map;
      if (n.pages.forEach(function(c, v) {
        if (!C(c) || !U(c.path) || R.has(c.path) || z.has(c.path.toLowerCase()) || c.format !== "md" && c.format !== "txt" || typeof c.lang !== "string" || c.title !== void 0 && typeof c.title !== "string" || !U(c.page) || !U(c.source))
          throw Error("marker page descriptor is invalid");
        var N = le(c.path, c.format), V = c.path;
        if (v === 0) {
          if (N = n.entrypoint, V = n.slug + ".md", c.format !== n.format)
            throw Error("marker entry format is invalid");
        }
        if (c.page !== N || c.source !== V)
          throw Error("marker generated page mapping is invalid");
        var k = J(t, c.page);
        if (!k || P.has(k))
          throw Error("marker page object is invalid");
        if (!J(t, c.source))
          throw Error("marker source object is invalid");
        if (L.get(c.page) !== "page" || L.get(c.source) !== "source")
          throw Error("marker page object relationship is invalid");
        var H = n.objects.find(function(W) {
          return W.name === c.source;
        }).content_type;
        if (c.format === "md" && H !== "text/markdown; charset=utf-8" || c.format === "txt" && H !== "text/plain; charset=utf-8")
          throw Error("marker source content type is invalid");
        R.add(c.path), z.add(c.path.toLowerCase()), P.add(k), K.set(c.path, k);
      }), Z(z))
        throw Error("marker page paths conflict");
      if (!R.has(n.pages[0].path) || K.get(n.pages[0].path) !== b)
        throw Error("marker entry page is invalid");
      if (P.size !== n.pages.length || Array.from(L.values()).filter(function(c) {
        return c === "source";
      }).length !== n.pages.length)
        throw Error("marker page inventory is invalid");
      return K;
    }
    function le(e, t) {
      if (t !== "md")
        return e + ".html";
      var r = e.lastIndexOf("/"), i = e.lastIndexOf(".");
      return (i > r ? e.slice(0, i) : e) + ".html";
    }
    function l(e) {
      if (!C(e) || !C(e.template) || !C(e.themes) || !Number.isInteger(e.generation) || e.generation <= 0 || typeof e.indexable !== "boolean" || typeof e.no_external_assets !== "boolean" || !e.template || e.template.kind !== "builtin" && e.template.kind !== "custom" || e.mermaid_url !== void 0 && !Ge(e.mermaid_url) || !e.themes)
        return !1;
      if (e.template.kind === "builtin" && e.template.sha256 !== void 0 || e.template.kind === "custom" && !T(e.template.sha256))
        return !1;
      return u(e.themes.default_light) && u(e.themes.default_dark) && T(e.themes.catalog_sha256);
    }
    function u(e) {
      return typeof e === "string" && new TextEncoder().encode(e).byteLength <= 48 && /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(e);
    }
    function Z(e) {
      for (var t of e) {
        var r = t.indexOf("/");
        while (r >= 0) {
          if (e.has(t.slice(0, r)))
            return !0;
          r = t.indexOf("/", r + 1);
        }
      }
      return !1;
    }
    function T(e) {
      return typeof e === "string" && /^[0-9a-f]{64}$/.test(e);
    }
    function C(e) {
      return !!e && typeof e === "object" && !Array.isArray(e);
    }
    function I(e) {
      return typeof e === "string" && e.length <= 64 && /^[a-z0-9-]+$/.test(e);
    }
    function We(e) {
      if (typeof e !== "string")
        return !1;
      var t = e.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:[.,]\d+)?(Z|[+-]00:00)$/);
      if (!t)
        return !1;
      var r = Number(t[1]), i = Number(t[2]), n = Number(t[3]), s = Number(t[4]), o = Number(t[5]), b = Number(t[6]), L = r % 4 === 0 && (r % 100 !== 0 || r % 400 === 0), R = [31, L ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
      return i >= 1 && i <= 12 && n >= 1 && n <= R[i - 1] && s <= 23 && o <= 59 && b <= 59;
    }
    function Fe(e) {
      if (typeof e !== "string" || e === "" || e.trim() !== e)
        return !1;
      try {
        var t = new URL(e);
        if (t.protocol !== "https:" || t.username || t.password || t.port || t.search || t.hash)
          return !1;
        var r = t.pathname.replace(/^\/+|\/+$/g, "").split("/");
        if (r.length !== 2)
          return !1;
        var i = r[0], n = r[1].replace(/\.git$/, "");
        if (!i || !n || i === "." || i === ".." || n === "." || n === ".." || /[?#@:\\]/.test(i + n))
          return !1;
        return e === "https://" + t.hostname.toLowerCase() + "/" + i + "/" + n;
      } catch {
        return !1;
      }
    }
    function Je(e) {
      return typeof e === "string" && /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+(?:; [a-z0-9!#$&^_.+-]+=(?:[a-z0-9!#$&^_.+-]+|"(?:[^"\\\r\n]|\\.)*"))*$/.test(e);
    }
    function je(e) {
      try {
        var t = new URL(e);
        return (t.protocol === "https:" || t.protocol === "http:") && !t.username && !t.password && !t.search && !t.hash && t.pathname.endsWith(".html");
      } catch {
        return !1;
      }
    }
    function Ge(e) {
      if (typeof e !== "string")
        return !1;
      try {
        var t = new URL(e);
        return t.protocol === "https:" && !!t.host && !t.username && !t.password && !t.hash;
      } catch {
        return !1;
      }
    }
    function Ye(e) {
      var t = new Map, r = new Set, i = 0, n = 0, s = 0;
      if (e.objects.forEach(function(o) {
        if (!C(o) || !U(o.name) && o.name !== ".airplan-changes.diff" || t.has(o.name) || r.has(o.name.toLowerCase()) || !Number.isSafeInteger(o.bytes) || o.bytes < 0 || !T(o.sha256) || !Je(o.content_type))
          throw Error("marker object inventory is invalid");
        if (o.role === "page") {
          if (n += 1, o.bytes <= 0 || o.content_type !== "text/html; charset=utf-8")
            throw Error("marker page object is invalid");
        } else if (o.role === "source") {
          if (s += 1, o.bytes <= 0)
            throw Error("marker source object is invalid");
        } else if (o.role === "asset")
          ;
        else if (o.role === "diff") {
          if (i += 1, o.name !== ".airplan-changes.diff" || o.bytes <= 0 || o.content_type !== "text/plain; charset=utf-8")
            throw Error("marker diff object is invalid");
        } else
          throw Error("marker object role is invalid");
        t.set(o.name, o.role), r.add(o.name.toLowerCase());
      }), Z(r))
        throw Error("marker object paths conflict");
      if (n !== e.pages.length || s !== e.pages.length || (e.revision.number === 1 ? i !== 0 : i !== 1))
        throw Error("marker object counts are invalid");
      return t;
    }
    function Qe(e, t) {
      var r = window.location.hash;
      if (r === "#airplan-all-changes")
        return e + r;
      if (!t)
        return e;
      return t + (r && r !== "#airplan-all-changes" ? r : "");
    }
    function Xe(e) {
      var t = a.querySelector('meta[name="airplan-revision"]'), r = t ? Number(t.content) : Number(e.current_revision);
      if (!Number.isInteger(r) || r <= 0 || e.current_revision !== r || !Number.isInteger(e.latest_revision) || !Number.isInteger(e.last_assigned_revision) || !Array.isArray(e.revisions) || e.revisions.length === 0 || e.last_assigned_revision !== e.revisions.length || !/^[a-z2-7]{26}$/.test(e.chain_id) || M && M.content !== e.chain_id)
        throw Error("revision identity is invalid");
      var i = !1, n = 0, s = e.revisions.filter(function(v) {
        if (!v || !Number.isInteger(v.number) || v.number !== n + 1)
          return i = !0, !1;
        if (n = v.number, v.deleted)
          return !1;
        if (v.safeURL = X(v.url, !1), !v.safeURL)
          return i = !0, !1;
        if (v.number > 1) {
          var N = X(v.diff_url, !0);
          if (!N || new URL(N).pathname.replace(/[^/]+$/, "") !== new URL(v.safeURL).pathname.replace(/[^/]+$/, ""))
            return i = !0, !1;
        }
        return !0;
      });
      if (i || e.revisions[0].number !== 1 || !s.some(function(v) {
        return v.number === r;
      }))
        throw Error("revision entries are invalid");
      var o = s.find(function(v) {
        return v.number === r;
      }), b = new URL(window.location.href);
      if (b.search = "", b.hash = "", !o || !x || new URL(o.safeURL || "").pathname.replace(/[^/]+$/, "") !== x.pathname || !b.pathname.startsWith(x.pathname))
        throw Error("current revision URL is invalid");
      var L = Math.max.apply(null, s.map(function(v) {
        return v.number;
      }));
      if (L !== e.latest_revision)
        throw Error("latest is invalid");
      var R = Array.from(a.querySelectorAll("[data-revision-controls]")), z = Array.from(a.querySelectorAll("[data-revision-heading]"));
      if (z.length === 0) {
        if (R.length === 0)
          throw Error("revision controls are unavailable");
        var P = a.createElement("p");
        P.className = "revision-heading", P.setAttribute("data-revision-heading", ""), R[0].appendChild(P), z.push(P);
      }
      R.forEach(function(v) {
        v.hidden = !1;
      });
      var K = r < L, c = K ? "Revision " + r + " of " + L : "Revision " + r + " (Latest)";
      z.forEach(function(v) {
        var N = a.createElement("span");
        N.className = "revision-picker-label", N.textContent = c, N.setAttribute("aria-hidden", "true");
        var V = a.createElement("select");
        V.setAttribute("aria-label", "Document revision"), s.forEach(function(k) {
          var H = a.createElement("option");
          H.value = k.safeURL || "", H.textContent = k.number === L ? "Revision " + k.number + " (Latest)" : "Revision " + k.number + " of " + L, H.selected = k.number === r, V.appendChild(H);
        }), V.addEventListener("change", function() {
          var k = V.selectedIndex;
          if (k < 0 || k >= s.length)
            return;
          var H = s[k], W = H.safeURL || "";
          if (window.location.hash === "#airplan-all-changes") {
            window.location.assign(W + (H.number > 1 ? "#airplan-all-changes" : ""));
            return;
          }
          var at = p ? new URL(p.content, window.location.href).href : "";
          if (!f || b.href === at || !M) {
            window.location.assign(W);
            return;
          }
          v.setAttribute("aria-busy", "true"), V.disabled = !0;
          var He = new URL("./", W), _e = new URL(".airplan.json", He);
          _e.searchParams.set("_airplan", Date.now().toString(36) + Math.random().toString(36).slice(2)), fetch(_e, { cache: "no-store", credentials: "same-origin" }).then(ee).then(function(nt) {
            var it = j(nt, He, H, M.content);
            window.location.assign(Qe(W, it.get(f.content) || null));
          }).catch(function() {
            console.warn("airplan: selected revision page map is unavailable or invalid"), window.location.assign(W);
          });
        }), v.replaceChildren(N, V), v.classList.add("is-picker"), v.classList.toggle("is-stale", K);
      }), a.body.classList.toggle("airplan-stale-revision", K);
    }
    if (S) {
      var Ce = new URL(S.content, window.location.href);
      Ce.searchParams.set("_airplan", Date.now().toString(36) + Math.random().toString(36).slice(2)), fetch(Ce, { cache: "no-store", credentials: "same-origin" }).then(function(e) {
        if (e.status === 404)
          return null;
        if (!e.ok)
          throw Error("metadata request failed");
        return e.json();
      }).then(function(e) {
        if (e === null)
          return;
        if (!e || e.schema !== "airplan-versions" || e.version !== 1 || !Array.isArray(e.revisions) || e.revisions.length < 2)
          throw Error("metadata is invalid");
        Xe(e), window.dispatchEvent(new CustomEvent("airplan:versions", {
          detail: e
        }));
      }).catch(function() {
        console.warn("airplan: revision metadata is unavailable or invalid");
      });
    }
    var se = a.createElement("div");
    se.className = "sr-status", se.setAttribute("aria-live", "polite"), a.body.appendChild(se);
    var G = null;
    function et() {
      if (G !== null)
        return;
      G = Array.from(a.querySelectorAll("details:not([open])")), G.forEach(function(e) {
        e.open = !0;
      });
    }
    function tt() {
      if (G === null)
        return;
      G.forEach(function(e) {
        e.open = !1;
      }), G = null;
    }
    window.addEventListener("beforeprint", et), window.addEventListener("afterprint", tt);
    function pe(e, t, r) {
      se.textContent = t;
      var i = e.querySelector(".action-label"), n = i ? i.textContent : "";
      if (i)
        i.textContent = r ? "Copied" : "Failed";
      e.classList.add(r ? "is-copied" : "is-failed"), e.disabled = !0, setTimeout(function() {
        if (e.classList.remove("is-copied", "is-failed"), e.disabled = !1, i)
          i.textContent = n;
      }, 1200);
    }
    function Ae(e, t) {
      if (!navigator.clipboard) {
        pe(t, "Copy failed", !1);
        return;
      }
      navigator.clipboard.writeText(e).then(function() {
        pe(t, "Copied!", !0);
      }, function() {
        pe(t, "Copy failed", !1);
      });
    }
    var Te = a.getElementById("pages"), B = a.querySelector(".pages-trigger"), y = null, ge = window.matchMedia("(max-width: 78rem)"), q = function() {};
    function we() {
      return y ? y.matches(":popover-open") : !1;
    }
    function re(e) {
      if (!y || !we())
        return;
      if (y.hidePopover(), e && B && ge.matches)
        setTimeout(function() {
          B.focus();
        }, 0);
    }
    if (Te && B) {
      var ke = Te.querySelector(".pages-list");
      if (ke) {
        var ye = a.createElement("div");
        if ("popover" in ye && typeof ye.showPopover === "function") {
          let e = function() {
            if (!B || !y)
              return;
            var t = B.getBoundingClientRect(), r = B.closest(".toolbar"), i = r ? r.getBoundingClientRect().bottom : t.bottom;
            y.style.setProperty("--pages-left", Math.max(16, t.left) + "px"), y.style.setProperty("--pages-top", i + "px"), y.style.setProperty("--pages-width", Math.min(480, window.innerWidth - Math.max(16, t.left) - 16) + "px");
          };
          y = ye, y.className = "pages-popover", y.id = "pages-popover", y.setAttribute("popover", "auto");
          var ae = a.createElement("nav");
          ae.className = "pages-popover-nav", ae.setAttribute("aria-label", "Pages"), ae.appendChild(ke.cloneNode(!0)), y.appendChild(ae), B.setAttribute("popovertarget", y.id), B.popoverTargetElement = y, y.addEventListener("beforetoggle", function(t) {
            if (t.newState !== "open")
              return;
            q(), e();
          }), y.addEventListener("toggle", function(t) {
            var r = t.newState === "open";
            if (B.setAttribute("aria-expanded", r ? "true" : "false"), a.body.classList.toggle("pages-popover-open", r), r) {
              var i = y.querySelector('[aria-current="page"]');
              if (i)
                i.scrollIntoView({ block: "nearest" });
            }
            O();
          }), ae.querySelectorAll("a").forEach(function(t) {
            t.addEventListener("click", function() {
              re(!1);
            });
          }), ge.addEventListener("change", function() {
            if (!ge.matches)
              re(!1);
          }), window.addEventListener("resize", function() {
            if (we())
              e();
          }), B.hidden = !1, B.setAttribute("aria-expanded", "false"), a.body.appendChild(y), a.body.classList.add("pages-popover-ready");
        }
      }
    }
    var Y = a.getElementById("source"), ce = a.getElementById("changes"), de = a.querySelector("[data-airplan-all-changes]"), D = a.getElementById("toc"), E = null, m = null, Ze = window.matchMedia("(max-width: 78rem)");
    q = function() {
      if (m && m.open)
        m.close();
    };
    function O() {
      if (!D || !E || !m)
        return;
      var e = Ze.matches && !w.hidden && !m.open && !we();
      if (E.classList.toggle("is-visible", e), E.tabIndex = e ? 0 : -1, E.setAttribute("aria-hidden", e ? "false" : "true"), m.open && (!Ze.matches || w.hidden))
        q();
    }
    function Se(e) {
      if (re(!1), q(), w.hidden = e !== "rendered", Y)
        Y.hidden = e !== "source";
      if (ce)
        ce.hidden = e !== "changes";
      if (D)
        D.hidden = e !== "rendered";
      a.querySelectorAll(".viewtoggle button").forEach(function(t) {
        var r = t.dataset.view === e;
        t.classList.toggle("active", r), t.setAttribute("aria-pressed", r ? "true" : "false");
      }), O();
    }
    a.querySelectorAll(".viewtoggle button").forEach(function(e) {
      e.addEventListener("click", function() {
        Se(e.dataset.view || "rendered");
      });
    });
    var Me = !1;
    a.querySelectorAll('.all-changes-link[href$="#airplan-all-changes"]').forEach(function(e) {
      e.addEventListener("click", function() {
        Me = new URL(e.href).pathname === window.location.pathname;
      });
    });
    function Re() {
      var e = window.location.hash === "#airplan-all-changes" && !!de;
      if (re(!1), q(), a.body.classList.toggle("all-changes-active", e), de)
        de.hidden = !e;
      if (e) {
        if (w.hidden = !0, Y)
          Y.hidden = !0;
        if (ce)
          ce.hidden = !0;
        if (D)
          D.hidden = !0;
        if (Me)
          de.querySelector("h1")?.focus();
      } else
        Se("rendered");
      Me = !1, O();
    }
    if (window.addEventListener("hashchange", Re), Re(), D) {
      let e = function() {
        if (ne.length === 0) {
          O();
          return;
        }
        var r = 0;
        if (rt.forEach(function(n, s) {
          if (n && n.getBoundingClientRect().top <= 128)
            r = s;
        }), window.scrollY <= 128)
          r = 0;
        else if (window.innerHeight + window.scrollY >= a.documentElement.scrollHeight - 2)
          r = ne.length - 1;
        var i = ne[r].getAttribute("href");
        be.forEach(function(n) {
          var s = n.getAttribute("href") === i;
          if (n.classList.toggle("active", s), s)
            n.setAttribute("aria-current", "location");
          else
            n.removeAttribute("aria-current");
        }), O();
      }, t = function() {
        if (Ee)
          return;
        Ee = !0, window.requestAnimationFrame(function() {
          Ee = !1, e();
        });
      };
      var ne = Array.from(D.querySelectorAll('a[href^="#"]')), Be = D.querySelector(".toc-list");
      if (Be)
        if (m = a.createElement("dialog"), typeof m.showModal === "function") {
          m.className = "toc-dialog", m.id = "toc-dialog", m.setAttribute("aria-labelledby", "toc-dialog-title");
          var he = a.createElement("div");
          he.className = "toc-dialog-panel";
          var ue = a.createElement("div");
          ue.className = "toc-dialog-header";
          var ve = a.createElement("h2");
          ve.className = "toc-dialog-title", ve.id = "toc-dialog-title", ve.textContent = "Contents";
          var Q = a.createElement("button");
          Q.className = "toc-dialog-close", Q.type = "button", Q.setAttribute("aria-label", "Close table of contents"), Q.innerHTML = Ie, ue.appendChild(ve), ue.appendChild(Q);
          var ie = a.createElement("nav");
          ie.className = "toc-dialog-nav", ie.setAttribute("aria-label", "Table of contents"), ie.appendChild(Be.cloneNode(!0)), he.appendChild(ue), he.appendChild(ie), m.appendChild(he), E = a.createElement("button"), E.className = "toc-trigger", E.type = "button", E.tabIndex = -1, E.setAttribute("aria-label", "Open table of contents"), E.setAttribute("aria-controls", "toc-dialog"), E.setAttribute("aria-haspopup", "dialog"), E.setAttribute("aria-hidden", "true"), E.innerHTML = Ke, a.body.appendChild(E), a.body.appendChild(m), a.body.classList.add("toc-dialog-ready"), E.addEventListener("click", function() {
            re(!1), m.showModal(), a.body.classList.add("toc-dialog-open"), O();
            var r = m.querySelector("a.active");
            if (r)
              r.scrollIntoView({ block: "nearest" });
          }), Q.addEventListener("click", q), m.addEventListener("click", function(r) {
            if (r.target === m)
              q();
          }), m.addEventListener("keydown", function(r) {
            if (r.key === "Escape")
              r.preventDefault(), q();
          }), m.addEventListener("close", function() {
            if (a.body.classList.remove("toc-dialog-open"), O(), E.classList.contains("is-visible"))
              setTimeout(function() {
                E.focus();
              }, 50);
          }), ie.querySelectorAll("a").forEach(function(r) {
            r.addEventListener("click", q);
          });
        } else
          m = null;
      var be = ne.slice();
      if (m)
        be = be.concat(Array.from(m.querySelectorAll('a[href^="#"]')));
      var rt = ne.map(function(r) {
        return a.getElementById((r.getAttribute("href") || "").slice(1));
      }), Ee = !1;
      a.addEventListener("scroll", t, { passive: !0 }), window.addEventListener("resize", e), e();
    }
    var fe = a.querySelector(".top-controls");
    function me() {
      var e = a.documentElement.dataset.airplanFixedNavbar !== "false", t = e && fe ? fe.getBoundingClientRect().height : 0;
      a.documentElement.style.setProperty("--airplan-sticky-height", t + "px");
    }
    if (fe) {
      if (typeof ResizeObserver === "function")
        new ResizeObserver(me).observe(fe);
      window.addEventListener("resize", me), window.addEventListener("airplan:navbarchange", me), me();
    }
    let Le = a.querySelector(".copy-source");
    if (Le && Y)
      Le.addEventListener("click", function() {
        var e = Y.querySelector("pre");
        Ae(e ? e.textContent : "", Le);
      });
    w.querySelectorAll("pre").forEach(function(e) {
      if (e.classList.contains("mermaid"))
        return;
      var t = a.createElement("div");
      t.className = "codewrap", e.parentNode?.insertBefore(t, e), t.appendChild(e);
      var r = a.createElement("button");
      r.className = "codecopy", r.type = "button", r.setAttribute("aria-label", "Copy code"), r.title = "Copy code", r.innerHTML = $e + Oe + ze, r.addEventListener("click", function() {
        var i = e.querySelector("code");
        Ae((i || e).textContent, r);
      }), t.appendChild(r);
    });
  })();
})();
