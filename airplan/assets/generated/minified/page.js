(() => {
  function lt(t) {
    return t === "system" || t === "light" || t === "dark";
  }
  function le(t, l) {
    try {
      return t?.getItem(l) ?? null;
    } catch {
      return null;
    }
  }
  function X(t, l, o) {
    try {
      if (o === null)
        t?.removeItem(l);
      else
        t?.setItem(l, o);
    } catch {}
  }
  function Ne(t, l, o) {
    let u = le(o, "airplan-color-mode");
    if (u === null) {
      let M = le(o, "airplan-theme");
      if (u = M === "light" || M === "dark" ? M : "system", u !== "system")
        X(o, "airplan-color-mode", u);
    }
    let w = lt(u) ? u : "system", m = new Set(t.themes.map((M) => M.id)), c = le(o, "airplan-light-theme"), y = le(o, "airplan-dark-theme"), h = c !== null && m.has(c) ? c : t.defaultLight, E = y !== null && m.has(y) ? y : t.defaultDark;
    return Te(t, w, h, E, l);
  }
  function Te(t, l, o, u, w) {
    let m = new Map(t.themes.map((R) => [R.id, R])), c = m.has(o) ? o : t.defaultLight, y = m.has(u) ? u : t.defaultDark, h = l === "system" ? w ? "dark" : "light" : l, E = h === "light" ? c : y, M = m.get(E)?.variant ?? h;
    return { mode: l, resolvedMode: h, lightTheme: c, darkTheme: y, theme: E, variant: M };
  }
  function qe(t, l) {
    if (l === "system")
      X(t, "airplan-color-mode", null), X(t, "airplan-theme", null);
    else
      X(t, "airplan-color-mode", l), X(t, "airplan-theme", l);
  }
  function Ue(t, l, o) {
    X(t, l === "light" ? "airplan-light-theme" : "airplan-dark-theme", o);
  }
  function De(t) {
    return le(t, "airplan-fixed-navbar") !== "false";
  }
  function Ie(t, l) {
    X(t, "airplan-fixed-navbar", l ? null : "false");
  }
  function Oe(t) {
    return {
      mode: t.mode,
      resolvedMode: t.resolvedMode,
      theme: t.theme,
      variant: t.variant
    };
  }

  (function() {
    let t = document, l = t.documentElement;
    t.querySelectorAll(".js-only").forEach((d) => {
      d.hidden = !1;
    });
    let o = window.__AIRPLAN_THEME_CATALOG__;
    if (!o)
      return;
    let u = o, w = window.matchMedia("(prefers-color-scheme: dark)"), m;
    try {
      m = window.localStorage;
    } catch {}
    let c = window.__airplanThemeState ?? Ne(u, w.matches, m), y = t.querySelector("[data-airplan-appearance-trigger]"), h = t.querySelector("[data-airplan-appearance-panel]"), E = t.querySelector('select[data-airplan-theme-slot="light"]'), M = t.querySelector('select[data-airplan-theme-slot="dark"]'), R = t.querySelector("input[data-airplan-fixed-navbar]"), V = Array.from(t.querySelectorAll("[data-airplan-color-mode]"));
    if (h)
      t.body.appendChild(h);
    function B(d) {
      if (!d || d.options.length > 0)
        return;
      for (let [p, H] of [
        ["light", "Light themes"],
        ["dark", "Dark themes"]
      ]) {
        let S = t.createElement("optgroup");
        S.label = H;
        for (let k of u.themes) {
          if (k.variant !== p)
            continue;
          let J = t.createElement("option");
          J.value = k.id, J.textContent = k.name, S.append(J);
        }
        if (S.children.length > 0)
          d.append(S);
      }
    }
    B(E), B(M);
    function U(d, p = !0) {
      if (c = d, window.__airplanThemeState = c, l.dataset.airplanMode = c.mode, l.dataset.airplanResolvedMode = c.resolvedMode, l.dataset.airplanTheme = c.theme, l.dataset.airplanThemeVariant = c.variant, V.forEach((H) => {
        let S = H.dataset.airplanColorMode === c.mode;
        H.classList.toggle("active", S), H.setAttribute("aria-pressed", String(S));
      }), E)
        E.value = c.lightTheme;
      if (M)
        M.value = c.darkTheme;
      if (p)
        window.dispatchEvent(new CustomEvent("airplan:themechange", { detail: Oe(c) }));
    }
    function Z(d = {}) {
      U(Te(u, d.mode ?? c.mode, d.lightTheme ?? c.lightTheme, d.darkTheme ?? c.darkTheme, w.matches));
    }
    function z(d, p = !1) {
      if (!h || !y)
        return;
      if (d)
        I();
      if (h.hidden = !d, y.setAttribute("aria-expanded", String(d)), d)
        h.querySelector("button,select,input")?.focus();
      else if (p)
        y.focus();
    }
    function I() {
      if (!h || !y)
        return;
      let d = y.getBoundingClientRect(), p = y.closest(".toolbar")?.getBoundingClientRect(), H = t.documentElement.clientWidth, S = Math.min(304, H - 32), k = Math.max(16, H - d.right), J = (p?.bottom ?? d.bottom) + 8;
      h.style.setProperty("--airplan-appearance-top", `${Math.max(16, J)}px`), h.style.setProperty("--airplan-appearance-right", `${Math.min(k, Math.max(16, H - S - 16))}px`);
    }
    y?.addEventListener("click", () => z(Boolean(h?.hidden ?? !0))), V.forEach((d) => d.addEventListener("click", () => {
      let p = d.dataset.airplanColorMode;
      if (!p)
        return;
      qe(m, p), Z({ mode: p });
    }));
    function W(d, p) {
      Ue(m, d, p.value), window.dispatchEvent(new CustomEvent("airplan:themeprepare", { detail: { theme: p.value } })), Z(d === "light" ? { lightTheme: p.value } : { darkTheme: p.value });
    }
    if (E?.addEventListener("change", () => W("light", E)), M?.addEventListener("change", () => W("dark", M)), R?.addEventListener("change", () => {
      let d = R.checked;
      Ie(m, d), l.dataset.airplanFixedNavbar = String(d), window.dispatchEvent(new CustomEvent("airplan:navbarchange", { detail: { fixed: d } })), I();
    }), w.addEventListener("change", () => {
      if (c.mode === "system")
        Z();
    }), t.addEventListener("keydown", (d) => {
      if (d.key === "Escape" && h && !h.hidden)
        d.preventDefault(), z(!1, !0);
    }), t.addEventListener("pointerdown", (d) => {
      if (!h || h.hidden || !y)
        return;
      let p = d.target;
      if (!(p instanceof Node) || h.contains(p) || y.contains(p))
        return;
      let S = (p instanceof Element ? p : p.parentElement)?.closest('a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"])'), k = h.contains(t.activeElement) && !S;
      if (z(!1), k)
        setTimeout(() => {
          if (t.activeElement === t.body || h.contains(t.activeElement))
            y.focus();
        });
    }), window.addEventListener("resize", () => {
      if (h && !h.hidden)
        I();
    }), window.addEventListener("scroll", () => {
      if (h && !h.hidden)
        I();
    }), R)
      R.checked = De(m);
    U(c, !1);
  })();

  function st(t) {
    let l = Math.max(0, t.maxScroll), o = (c) => Math.min(Math.max(c, 0), l), u = t.saved === null ? 0 : o(t.saved), w = t.entryBottom - t.entryTop, m = Math.min(w, Math.max(0, (t.clientHeight - w) / 2));
    if (t.entryTop >= u + m - 1 && t.entryBottom <= u + t.clientHeight - m + 1)
      return u;
    if (w > t.clientHeight)
      return o(t.entryTop);
    return o(t.entryTop + w / 2 - t.clientHeight / 2);
  }
  function ct(t) {
    let l = 3735928559, o = 1103547991;
    for (let u = 0;u < t.length; u++) {
      let w = t.charCodeAt(u);
      l = Math.imul(l ^ w, 2654435761), o = Math.imul(o ^ w, 1597334677);
    }
    return l = Math.imul(l ^ l >>> 16, 2246822507), l ^= Math.imul(o ^ o >>> 13, 3266489909), o = Math.imul(o ^ o >>> 16, 2246822507), o ^= Math.imul(l ^ l >>> 13, 3266489909), 4294967296 * (2097151 & o) + (l >>> 0);
  }
  function dt(t, l) {
    let o;
    try {
      o = new URL(t, l);
    } catch {
      return null;
    }
    return o.hash = "", o.search = "", ct(o.href).toString(36);
  }
  function ut(t, l) {
    let o;
    try {
      o = t?.getItem("airplan-pages-rail") ?? null;
    } catch {
      return null;
    }
    if (o === null)
      return null;
    let u;
    try {
      u = JSON.parse(o);
    } catch {
      return null;
    }
    if (typeof u !== "object" || u === null)
      return null;
    let { bundle: w, top: m } = u;
    if (w !== l)
      return null;
    if (typeof m !== "number" || !Number.isFinite(m) || m < 0)
      return null;
    return m;
  }
  function ht(t, l, o) {
    if (!Number.isFinite(o) || o < 0)
      return;
    try {
      t?.setItem("airplan-pages-rail", JSON.stringify({ bundle: l, top: o }));
    } catch {}
  }
  function Pe(t) {
    let l = t.querySelector(".page-shell > nav.pages-nav#pages"), o = l?.querySelector(".pages-list"), u = o?.querySelector('a[aria-current="page"]'), w = l?.dataset.airplanEntrypoint;
    if (!o || !u || !w)
      return;
    let m = dt(w, window.location.href);
    if (m === null)
      return;
    let c = o, y = u, h = m, E;
    try {
      E = window.sessionStorage;
    } catch {}
    function M() {
      if (c.clientHeight <= 0)
        return !1;
      let Z = getComputedStyle(c).overflowY;
      return Z === "auto" || Z === "scroll";
    }
    function R() {
      let Z = c.getBoundingClientRect(), z = y.getBoundingClientRect(), I = Z.top + c.clientTop - c.scrollTop, W = st({
        saved: ut(E, h),
        entryTop: z.top - I,
        entryBottom: z.bottom - I,
        clientHeight: c.clientHeight,
        maxScroll: c.scrollHeight - c.clientHeight
      });
      if (Math.abs(W - c.scrollTop) >= 0.5)
        c.scrollTo({ top: W, behavior: "instant" });
    }
    function V() {
      if (M())
        ht(E, h, c.scrollTop);
    }
    let B = M();
    if (B)
      R();
    if (typeof ResizeObserver === "function")
      new ResizeObserver(function() {
        let Z = M();
        if (Z && !B)
          R();
        B = Z;
      }).observe(c);
    let U = !1;
    c.addEventListener("scroll", function() {
      if (U)
        return;
      U = !0, window.requestAnimationFrame(function() {
        U = !1, V();
      });
    }, { passive: !0 }), window.addEventListener("pagehide", V);
  }

  var $e = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.749.749 0 0 1 1.275.326.749.749 0 0 1-.215.734L9.06 8l3.22 3.22a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215L8 9.06l-3.22 3.22a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z"/></svg>', Ve = '<svg class="icon icon-check" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M13.78 4.22a.75.75 0 0 1 0 1.06l-7.25 7.25a.75.75 0 0 1-1.06 0L2.22 9.28a.751.751 0 0 1 .018-1.042.751.751 0 0 1 1.042-.018L6 10.94l6.72-6.72a.75.75 0 0 1 1.06 0Z"/></svg>', ze = '<svg class="icon icon-copy" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M0 6.75C0 5.784.784 5 1.75 5h1.5a.75.75 0 0 1 0 1.5h-1.5a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h7.5a.25.25 0 0 0 .25-.25v-1.5a.75.75 0 0 1 1.5 0v1.5A1.75 1.75 0 0 1 9.25 16h-7.5A1.75 1.75 0 0 1 0 14.25Z"/><path d="M5 1.75C5 .784 5.784 0 6.75 0h7.5C15.216 0 16 .784 16 1.75v7.5A1.75 1.75 0 0 1 14.25 11h-7.5A1.75 1.75 0 0 1 5 9.25Zm1.75-.25a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h7.5a.25.25 0 0 0 .25-.25v-7.5a.25.25 0 0 0-.25-.25Z"/></svg>';
  var Ke = '<svg class="icon icon-x" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.749.749 0 0 1 1.275.326.749.749 0 0 1-.215.734L9.06 8l3.22 3.22a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215L8 9.06l-3.22 3.22a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z"/></svg>';
  var Fe = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M5.75 2.5h8.5a.75.75 0 0 1 0 1.5h-8.5a.75.75 0 0 1 0-1.5Zm0 5h8.5a.75.75 0 0 1 0 1.5h-8.5a.75.75 0 0 1 0-1.5Zm0 5h8.5a.75.75 0 0 1 0 1.5h-8.5a.75.75 0 0 1 0-1.5ZM2 14a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm1-6a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM2 4a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z"/></svg>';

  (function() {
    var t = document, l = 4194304;
    let o = t.getElementById("rendered");
    if (!o)
      return;
    let u = o;
    Pe(t);
    var w = t.querySelector('meta[name="airplan-versions"]'), m = t.querySelector('meta[name="airplan-revision-chain"]'), c = t.querySelector('meta[name="airplan-page-path"]'), y = t.querySelector('meta[name="airplan-entrypoint"]'), h = w ? new URL(w.content, window.location.href) : null, E = h ? new URL("./", h) : null, M = E ? E.pathname.split("/").filter(Boolean) : [], R = M.slice(0, -1);
    function V(e, n) {
      if (typeof e !== "string")
        return null;
      try {
        var r = new URL(e);
        if (r.origin !== window.location.origin || r.username || r.password || r.search || r.hash)
          return null;
        var i = r.pathname.split("/").filter(Boolean);
        if (i.length !== R.length + 2 || !R.every(function(f, s) {
          return i[s] === f;
        }) || !/^[a-z2-7]{26}$/.test(i[i.length - 2]))
          return null;
        var a = i[i.length - 1];
        if (n ? a !== ".airplan-changes.diff" : !a.endsWith(".html"))
          return null;
        return r.href;
      } catch {
        return null;
      }
    }
    function B(e) {
      if (typeof e !== "string" || e === "" || e.startsWith("/") || e.includes("\\"))
        return !1;
      var n = e.split("/");
      return n.every(function(r) {
        var i = r.toLowerCase(), a = Array.from(r).some(function(f) {
          var s = f.codePointAt(0) || 0;
          return s < 32 || s === 127;
        });
        if (!r || r === "." || r === ".." || i.startsWith(".airplan-") || i === ".airplan.json" || a || /[. ]$/.test(r) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(r))
          return !1;
        return !0;
      });
    }
    function U(e, n) {
      if (!B(n))
        return null;
      var r = String(n).split("/").map(function(a) {
        return encodeURIComponent(a);
      }).join("/"), i = new URL(r, e);
      if (i.origin !== e.origin || i.username || i.password || i.search || i.hash || !i.pathname.startsWith(e.pathname))
        return null;
      return i.href;
    }
    async function Z(e) {
      if (!e.ok)
        throw Error("marker request failed");
      var n = e.headers.get("content-length");
      if (n && /^\d+$/.test(n) && Number(n) > l) {
        if (e.body)
          await e.body.cancel("marker is too large");
        throw Error("marker is too large");
      }
      if (!e.body || typeof e.body.getReader !== "function")
        throw Error("bounded marker stream is unavailable");
      var r = e.body.getReader(), i = [], a = 0;
      try {
        for (;; ) {
          var f = await r.read();
          if (f.done)
            break;
          if (a += f.value.byteLength, a > l)
            throw await r.cancel("marker is too large"), Error("marker is too large");
          i.push(f.value);
        }
      } finally {
        r.releaseLock();
      }
      var s = new Uint8Array(a), T = 0;
      i.forEach(function(_) {
        s.set(_, T), T += _.byteLength;
      });
      var C = new TextDecoder("utf-8", { fatal: !0 }).decode(s);
      return z(C), JSON.parse(C);
    }
    function z(e) {
      var n = 0;
      function r() {
        while (/\s/.test(e[n] || ""))
          n += 1;
      }
      function i() {
        if (e[n] !== '"')
          throw Error("JSON string is invalid");
        var f = n++;
        while (n < e.length) {
          var s = e[n++];
          if (s === '"')
            return JSON.parse(e.slice(f, n));
          if (s === "\\")
            n += 1;
        }
        throw Error("JSON string is incomplete");
      }
      function a() {
        if (r(), e[n] === "{") {
          n += 1, r();
          var f = new Set;
          if (e[n] === "}") {
            n += 1;
            return;
          }
          for (;; ) {
            r();
            var s = i();
            if (f.has(s))
              throw Error("JSON object has a duplicate field");
            if (f.add(s), r(), e[n++] !== ":")
              throw Error("JSON object is invalid");
            a(), r();
            var T = e[n++];
            if (T === "}")
              return;
            if (T !== ",")
              throw Error("JSON object is invalid");
          }
        }
        if (e[n] === "[") {
          if (n += 1, r(), e[n] === "]") {
            n += 1;
            return;
          }
          for (;; ) {
            a(), r();
            var T = e[n++];
            if (T === "]")
              return;
            if (T !== ",")
              throw Error("JSON array is invalid");
          }
        }
        if (e[n] === '"') {
          i();
          return;
        }
        var C = e.slice(n).match(/^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/);
        if (!C)
          throw Error("JSON value is invalid");
        n += C[0].length;
      }
      if (a(), r(), n !== e.length)
        throw Error("JSON has trailing content");
    }
    function I(e, n, r, i) {
      if (!k(e))
        throw Error("marker is invalid");
      var a = e, f = n.pathname.split("/").filter(Boolean), s = f[f.length - 1] || "";
      if (a.schema !== "airplan-upload" || a.version !== 6 && a.version !== 7 || a.kind !== "document" || a.directory !== s || !/^[a-z2-7]{26}$/.test(a.directory) || !We(a.created_at) || a.format !== "md" || !J(a.slug) || a.entrypoint !== a.slug + ".html" || !k(a.producer) || a.producer.name !== "airplan" || typeof a.producer.version !== "string" || a.producer.version.trim() !== a.producer.version || a.producer.version === "" || !d(a.render) || !k(a.revision) || a.revision.number !== r.number || a.revision.chain_id !== i || (a.revision.number === 1 ? a.revision.previous_url !== void 0 : typeof a.revision.previous_url !== "string" || !Ge(a.revision.previous_url)) || !Array.isArray(a.objects) || !Array.isArray(a.pages) || a.pages.length === 0)
        throw Error("marker identity is invalid");
      var T = U(n, a.entrypoint);
      if (T !== r.safeURL)
        throw Error("marker entrypoint is invalid");
      if (a.title !== void 0 && typeof a.title !== "string" || a.repo !== void 0 && !Je(a.repo) || a.objects.length === 0)
        throw Error("marker shape is invalid");
      var C = Qe(a), _ = new Set, G = new Set, F = new Set, Y = new Map;
      if (a.pages.forEach(function(v, g) {
        if (!k(v) || !B(v.path) || _.has(v.path) || G.has(v.path.toLowerCase()) || v.format !== "md" && v.format !== "txt" || typeof v.lang !== "string" || v.title !== void 0 && typeof v.title !== "string" || !B(v.page) || !B(v.source))
          throw Error("marker page descriptor is invalid");
        var D = W(v.path, v.format), P = v.path;
        if (g === 0) {
          if (D = a.entrypoint, P = a.slug + ".md", v.format !== a.format)
            throw Error("marker entry format is invalid");
        }
        if (v.page !== D || v.source !== P)
          throw Error("marker generated page mapping is invalid");
        var A = U(n, v.page);
        if (!A || F.has(A))
          throw Error("marker page object is invalid");
        if (!U(n, v.source))
          throw Error("marker source object is invalid");
        if (C.get(v.page) !== "page" || C.get(v.source) !== "source")
          throw Error("marker page object relationship is invalid");
        var q = a.objects.find(function(Q) {
          return Q.name === v.source;
        }).content_type;
        if (v.format === "md" && q !== "text/markdown; charset=utf-8" || v.format === "txt" && q !== "text/plain; charset=utf-8")
          throw Error("marker source content type is invalid");
        _.add(v.path), G.add(v.path.toLowerCase()), F.add(A), Y.set(v.path, A);
      }), H(G))
        throw Error("marker page paths conflict");
      if (!_.has(a.pages[0].path) || Y.get(a.pages[0].path) !== T)
        throw Error("marker entry page is invalid");
      if (F.size !== a.pages.length || Array.from(C.values()).filter(function(v) {
        return v === "source";
      }).length !== a.pages.length)
        throw Error("marker page inventory is invalid");
      return Y;
    }
    function W(e, n) {
      if (n !== "md")
        return e + ".html";
      var r = e.lastIndexOf("/"), i = e.lastIndexOf(".");
      return (i > r ? e.slice(0, i) : e) + ".html";
    }
    function d(e) {
      if (!k(e) || !k(e.template) || !k(e.themes) || !Number.isInteger(e.generation) || e.generation <= 0 || typeof e.indexable !== "boolean" || typeof e.no_external_assets !== "boolean" || !e.template || e.template.kind !== "builtin" && e.template.kind !== "custom" || e.mermaid_url !== void 0 && !Ye(e.mermaid_url) || !e.themes)
        return !1;
      if (e.template.kind === "builtin" && e.template.sha256 !== void 0 || e.template.kind === "custom" && !S(e.template.sha256))
        return !1;
      return p(e.themes.default_light) && p(e.themes.default_dark) && S(e.themes.catalog_sha256);
    }
    function p(e) {
      return typeof e === "string" && new TextEncoder().encode(e).byteLength <= 48 && /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(e);
    }
    function H(e) {
      for (var n of e) {
        var r = n.indexOf("/");
        while (r >= 0) {
          if (e.has(n.slice(0, r)))
            return !0;
          r = n.indexOf("/", r + 1);
        }
      }
      return !1;
    }
    function S(e) {
      return typeof e === "string" && /^[0-9a-f]{64}$/.test(e);
    }
    function k(e) {
      return !!e && typeof e === "object" && !Array.isArray(e);
    }
    function J(e) {
      return typeof e === "string" && e.length <= 64 && /^[a-z0-9-]+$/.test(e);
    }
    function We(e) {
      if (typeof e !== "string")
        return !1;
      var n = e.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:[.,]\d+)?(Z|[+-]00:00)$/);
      if (!n)
        return !1;
      var r = Number(n[1]), i = Number(n[2]), a = Number(n[3]), f = Number(n[4]), s = Number(n[5]), T = Number(n[6]), C = r % 4 === 0 && (r % 100 !== 0 || r % 400 === 0), _ = [31, C ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
      return i >= 1 && i <= 12 && a >= 1 && a <= _[i - 1] && f <= 23 && s <= 59 && T <= 59;
    }
    function Je(e) {
      if (typeof e !== "string" || e === "" || e.trim() !== e)
        return !1;
      try {
        var n = new URL(e);
        if (n.protocol !== "https:" || n.username || n.password || n.port || n.search || n.hash)
          return !1;
        var r = n.pathname.replace(/^\/+|\/+$/g, "").split("/");
        if (r.length !== 2)
          return !1;
        var i = r[0], a = r[1].replace(/\.git$/, "");
        if (!i || !a || i === "." || i === ".." || a === "." || a === ".." || /[?#@:\\]/.test(i + a))
          return !1;
        return e === "https://" + n.hostname.toLowerCase() + "/" + i + "/" + a;
      } catch {
        return !1;
      }
    }
    function je(e) {
      return typeof e === "string" && /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+(?:; [a-z0-9!#$&^_.+-]+=(?:[a-z0-9!#$&^_.+-]+|"(?:[^"\\\r\n]|\\.)*"))*$/.test(e);
    }
    function Ge(e) {
      try {
        var n = new URL(e);
        return (n.protocol === "https:" || n.protocol === "http:") && !n.username && !n.password && !n.search && !n.hash && n.pathname.endsWith(".html");
      } catch {
        return !1;
      }
    }
    function Ye(e) {
      if (typeof e !== "string")
        return !1;
      try {
        var n = new URL(e);
        return n.protocol === "https:" && !!n.host && !n.username && !n.password && !n.hash;
      } catch {
        return !1;
      }
    }
    function Qe(e) {
      var n = new Map, r = new Set, i = 0, a = 0, f = 0;
      if (e.objects.forEach(function(s) {
        if (!k(s) || !B(s.name) && s.name !== ".airplan-changes.diff" || n.has(s.name) || r.has(s.name.toLowerCase()) || !Number.isSafeInteger(s.bytes) || s.bytes < 0 || !S(s.sha256) || !je(s.content_type))
          throw Error("marker object inventory is invalid");
        if (s.role === "page") {
          if (a += 1, s.bytes <= 0 || s.content_type !== "text/html; charset=utf-8")
            throw Error("marker page object is invalid");
        } else if (s.role === "source") {
          if (f += 1, s.bytes <= 0)
            throw Error("marker source object is invalid");
        } else if (s.role === "asset")
          ;
        else if (s.role === "diff") {
          if (i += 1, s.name !== ".airplan-changes.diff" || s.bytes <= 0 || s.content_type !== "text/plain; charset=utf-8")
            throw Error("marker diff object is invalid");
        } else
          throw Error("marker object role is invalid");
        n.set(s.name, s.role), r.add(s.name.toLowerCase());
      }), H(r))
        throw Error("marker object paths conflict");
      if (a !== e.pages.length || f !== e.pages.length || (e.revision.number === 1 ? i !== 0 : i !== 1))
        throw Error("marker object counts are invalid");
      return n;
    }
    function Xe(e, n) {
      var r = window.location.hash;
      if (r === "#airplan-all-changes")
        return e + r;
      if (!n)
        return e;
      return n + (r && r !== "#airplan-all-changes" ? r : "");
    }
    function et(e) {
      var n = t.querySelector('meta[name="airplan-revision"]'), r = n ? Number(n.content) : Number(e.current_revision);
      if (!Number.isInteger(r) || r <= 0 || e.current_revision !== r || !Number.isInteger(e.latest_revision) || !Number.isInteger(e.last_assigned_revision) || !Array.isArray(e.revisions) || e.revisions.length === 0 || e.last_assigned_revision !== e.revisions.length || !/^[a-z2-7]{26}$/.test(e.chain_id) || m && m.content !== e.chain_id)
        throw Error("revision identity is invalid");
      var i = !1, a = 0, f = e.revisions.filter(function(g) {
        if (!g || !Number.isInteger(g.number) || g.number !== a + 1)
          return i = !0, !1;
        if (a = g.number, g.deleted)
          return !1;
        if (g.safeURL = V(g.url, !1), !g.safeURL)
          return i = !0, !1;
        if (g.number > 1) {
          var D = V(g.diff_url, !0);
          if (!D || new URL(D).pathname.replace(/[^/]+$/, "") !== new URL(g.safeURL).pathname.replace(/[^/]+$/, ""))
            return i = !0, !1;
        }
        return !0;
      });
      if (i || e.revisions[0].number !== 1 || !f.some(function(g) {
        return g.number === r;
      }))
        throw Error("revision entries are invalid");
      var s = f.find(function(g) {
        return g.number === r;
      }), T = new URL(window.location.href);
      if (T.search = "", T.hash = "", !s || !E || new URL(s.safeURL || "").pathname.replace(/[^/]+$/, "") !== E.pathname || !T.pathname.startsWith(E.pathname))
        throw Error("current revision URL is invalid");
      var C = Math.max.apply(null, f.map(function(g) {
        return g.number;
      }));
      if (C !== e.latest_revision)
        throw Error("latest is invalid");
      var _ = Array.from(t.querySelectorAll("[data-revision-controls]")), G = Array.from(t.querySelectorAll("[data-revision-heading]"));
      if (G.length === 0) {
        if (_.length === 0)
          throw Error("revision controls are unavailable");
        var F = t.createElement("p");
        F.className = "revision-heading", F.setAttribute("data-revision-heading", ""), _[0].appendChild(F), G.push(F);
      }
      _.forEach(function(g) {
        g.hidden = !1;
      });
      var Y = r < C, v = Y ? "Revision " + r + " of " + C : "Revision " + r + " (Latest)";
      G.forEach(function(g) {
        var D = t.createElement("span");
        D.className = "revision-picker-label", D.textContent = v, D.setAttribute("aria-hidden", "true");
        var P = t.createElement("select");
        P.setAttribute("aria-label", "Document revision"), f.forEach(function(A) {
          var q = t.createElement("option");
          q.value = A.safeURL || "", q.textContent = A.number === C ? "Revision " + A.number + " (Latest)" : "Revision " + A.number + " of " + C, q.selected = A.number === r, P.appendChild(q);
        }), P.addEventListener("change", function() {
          var A = P.selectedIndex;
          if (A < 0 || A >= f.length)
            return;
          var q = f[A], Q = q.safeURL || "";
          if (window.location.hash === "#airplan-all-changes") {
            window.location.assign(Q + (q.number > 1 ? "#airplan-all-changes" : ""));
            return;
          }
          var at = y ? new URL(y.content, window.location.href).href : "";
          if (!c || T.href === at || !m) {
            window.location.assign(Q);
            return;
          }
          g.setAttribute("aria-busy", "true"), P.disabled = !0;
          var Be = new URL("./", Q), _e = new URL(".airplan.json", Be);
          _e.searchParams.set("_airplan", Date.now().toString(36) + Math.random().toString(36).slice(2)), fetch(_e, { cache: "no-store", credentials: "same-origin" }).then(Z).then(function(it) {
            var ot = I(it, Be, q, m.content);
            window.location.assign(Xe(Q, ot.get(c.content) || null));
          }).catch(function() {
            console.warn("airplan: selected revision page map is unavailable or invalid"), window.location.assign(Q);
          });
        }), g.replaceChildren(D, P), g.classList.add("is-picker"), g.classList.toggle("is-stale", Y);
      }), t.body.classList.toggle("airplan-stale-revision", Y);
    }
    if (w) {
      var xe = new URL(w.content, window.location.href);
      xe.searchParams.set("_airplan", Date.now().toString(36) + Math.random().toString(36).slice(2)), fetch(xe, { cache: "no-store", credentials: "same-origin" }).then(function(e) {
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
        et(e), window.dispatchEvent(new CustomEvent("airplan:versions", {
          detail: e
        }));
      }).catch(function() {
        console.warn("airplan: revision metadata is unavailable or invalid");
      });
    }
    var se = t.createElement("div");
    se.className = "sr-status", se.setAttribute("aria-live", "polite"), t.body.appendChild(se);
    var ee = null;
    function tt() {
      if (ee !== null)
        return;
      ee = Array.from(t.querySelectorAll("details:not([open])")), ee.forEach(function(e) {
        e.open = !0;
      });
    }
    function nt() {
      if (ee === null)
        return;
      ee.forEach(function(e) {
        e.open = !1;
      }), ee = null;
    }
    window.addEventListener("beforeprint", tt), window.addEventListener("afterprint", nt);
    function pe(e, n, r) {
      se.textContent = n;
      var i = e.querySelector(".action-label"), a = i ? i.textContent : "";
      if (i)
        i.textContent = r ? "Copied" : "Failed";
      e.classList.add(r ? "is-copied" : "is-failed"), e.disabled = !0, setTimeout(function() {
        if (e.classList.remove("is-copied", "is-failed"), e.disabled = !1, i)
          i.textContent = a;
      }, 1200);
    }
    function Ce(e, n) {
      if (!navigator.clipboard) {
        pe(n, "Copy failed", !1);
        return;
      }
      navigator.clipboard.writeText(e).then(function() {
        pe(n, "Copied!", !0);
      }, function() {
        pe(n, "Copy failed", !1);
      });
    }
    var ke = t.getElementById("pages"), N = t.querySelector(".pages-trigger"), L = null, ge = window.matchMedia("(max-width: 78rem)"), O = function() {};
    function we() {
      return L ? L.matches(":popover-open") : !1;
    }
    function re(e) {
      if (!L || !we())
        return;
      if (L.hidePopover(), e && N && ge.matches)
        setTimeout(function() {
          N.focus();
        }, 0);
    }
    if (ke && N) {
      var Se = ke.querySelector(".pages-list");
      if (Se) {
        var ye = t.createElement("div");
        if ("popover" in ye && typeof ye.showPopover === "function") {
          let e = function() {
            if (!N || !L)
              return;
            var n = N.getBoundingClientRect(), r = N.closest(".toolbar"), i = r ? r.getBoundingClientRect().bottom : n.bottom;
            L.style.setProperty("--pages-left", Math.max(16, n.left) + "px"), L.style.setProperty("--pages-top", i + "px"), L.style.setProperty("--pages-width", Math.min(480, window.innerWidth - Math.max(16, n.left) - 16) + "px");
          };
          L = ye, L.className = "pages-popover", L.id = "pages-popover", L.setAttribute("popover", "auto");
          var ae = t.createElement("nav");
          ae.className = "pages-popover-nav", ae.setAttribute("aria-label", "Pages"), ae.appendChild(Se.cloneNode(!0)), L.appendChild(ae), N.setAttribute("popovertarget", L.id), N.popoverTargetElement = L, L.addEventListener("beforetoggle", function(n) {
            if (n.newState !== "open")
              return;
            O(), e();
          }), L.addEventListener("toggle", function(n) {
            var r = n.newState === "open";
            if (N.setAttribute("aria-expanded", r ? "true" : "false"), t.body.classList.toggle("pages-popover-open", r), r) {
              var i = L.querySelector('[aria-current="page"]');
              if (i)
                i.scrollIntoView({ block: "nearest" });
            }
            j();
          }), ae.querySelectorAll("a").forEach(function(n) {
            n.addEventListener("click", function() {
              re(!1);
            });
          }), ge.addEventListener("change", function() {
            if (!ge.matches)
              re(!1);
          }), window.addEventListener("resize", function() {
            if (we())
              e();
          }), N.hidden = !1, N.setAttribute("aria-expanded", "false"), t.body.appendChild(L), t.body.classList.add("pages-popover-ready");
        }
      }
    }
    var te = t.getElementById("source"), ce = t.getElementById("changes"), de = t.querySelector("[data-airplan-all-changes]"), K = t.getElementById("toc"), x = null, b = null, Ae = window.matchMedia("(max-width: 78rem)");
    O = function() {
      if (b && b.open)
        b.close();
    };
    function j() {
      if (!K || !x || !b)
        return;
      var e = Ae.matches && !u.hidden && !b.open && !we();
      if (x.classList.toggle("is-visible", e), x.tabIndex = e ? 0 : -1, x.setAttribute("aria-hidden", e ? "false" : "true"), b.open && (!Ae.matches || u.hidden))
        O();
    }
    function Re(e) {
      if (re(!1), O(), u.hidden = e !== "rendered", te)
        te.hidden = e !== "source";
      if (ce)
        ce.hidden = e !== "changes";
      if (K)
        K.hidden = e !== "rendered";
      t.querySelectorAll(".viewtoggle button").forEach(function(n) {
        var r = n.dataset.view === e;
        n.classList.toggle("active", r), n.setAttribute("aria-pressed", r ? "true" : "false");
      }), j();
    }
    t.querySelectorAll(".viewtoggle button").forEach(function(e) {
      e.addEventListener("click", function() {
        Re(e.dataset.view || "rendered");
      });
    });
    var be = !1;
    t.querySelectorAll('.all-changes-link[href$="#airplan-all-changes"]').forEach(function(e) {
      e.addEventListener("click", function() {
        be = new URL(e.href).pathname === window.location.pathname;
      });
    });
    function Ze() {
      var e = window.location.hash === "#airplan-all-changes" && !!de;
      if (re(!1), O(), t.body.classList.toggle("all-changes-active", e), de)
        de.hidden = !e;
      if (e) {
        if (u.hidden = !0, te)
          te.hidden = !0;
        if (ce)
          ce.hidden = !0;
        if (K)
          K.hidden = !0;
        if (be)
          de.querySelector("h1")?.focus();
      } else
        Re("rendered");
      be = !1, j();
    }
    if (window.addEventListener("hashchange", Ze), Ze(), K) {
      let e = function() {
        if (ie.length === 0) {
          j();
          return;
        }
        var r = 0;
        if (rt.forEach(function(a, f) {
          if (a && a.getBoundingClientRect().top <= 128)
            r = f;
        }), window.scrollY <= 128)
          r = 0;
        else if (window.innerHeight + window.scrollY >= t.documentElement.scrollHeight - 2)
          r = ie.length - 1;
        var i = ie[r].getAttribute("href");
        Ee.forEach(function(a) {
          var f = a.getAttribute("href") === i;
          if (a.classList.toggle("active", f), f)
            a.setAttribute("aria-current", "location");
          else
            a.removeAttribute("aria-current");
        }), j();
      }, n = function() {
        if (Me)
          return;
        Me = !0, window.requestAnimationFrame(function() {
          Me = !1, e();
        });
      };
      var ie = Array.from(K.querySelectorAll('a[href^="#"]')), He = K.querySelector(".toc-list");
      if (He)
        if (b = t.createElement("dialog"), typeof b.showModal === "function") {
          b.className = "toc-dialog", b.id = "toc-dialog", b.setAttribute("aria-labelledby", "toc-dialog-title");
          var ue = t.createElement("div");
          ue.className = "toc-dialog-panel";
          var he = t.createElement("div");
          he.className = "toc-dialog-header";
          var fe = t.createElement("h2");
          fe.className = "toc-dialog-title", fe.id = "toc-dialog-title", fe.textContent = "Contents";
          var ne = t.createElement("button");
          ne.className = "toc-dialog-close", ne.type = "button", ne.setAttribute("aria-label", "Close table of contents"), ne.innerHTML = $e, he.appendChild(fe), he.appendChild(ne);
          var oe = t.createElement("nav");
          oe.className = "toc-dialog-nav", oe.setAttribute("aria-label", "Table of contents"), oe.appendChild(He.cloneNode(!0)), ue.appendChild(he), ue.appendChild(oe), b.appendChild(ue), x = t.createElement("button"), x.className = "toc-trigger", x.type = "button", x.tabIndex = -1, x.setAttribute("aria-label", "Open table of contents"), x.setAttribute("aria-controls", "toc-dialog"), x.setAttribute("aria-haspopup", "dialog"), x.setAttribute("aria-hidden", "true"), x.innerHTML = Fe, t.body.appendChild(x), t.body.appendChild(b), t.body.classList.add("toc-dialog-ready"), x.addEventListener("click", function() {
            re(!1), b.showModal(), t.body.classList.add("toc-dialog-open"), j();
            var r = b.querySelector("a.active");
            if (r)
              r.scrollIntoView({ block: "nearest" });
          }), ne.addEventListener("click", O), b.addEventListener("click", function(r) {
            if (r.target === b)
              O();
          }), b.addEventListener("keydown", function(r) {
            if (r.key === "Escape")
              r.preventDefault(), O();
          }), b.addEventListener("close", function() {
            if (t.body.classList.remove("toc-dialog-open"), j(), x.classList.contains("is-visible"))
              setTimeout(function() {
                x.focus();
              }, 50);
          }), oe.querySelectorAll("a").forEach(function(r) {
            r.addEventListener("click", O);
          });
        } else
          b = null;
      var Ee = ie.slice();
      if (b)
        Ee = Ee.concat(Array.from(b.querySelectorAll('a[href^="#"]')));
      var rt = ie.map(function(r) {
        return t.getElementById((r.getAttribute("href") || "").slice(1));
      }), Me = !1;
      t.addEventListener("scroll", n, { passive: !0 }), window.addEventListener("resize", e), e();
    }
    var ve = t.querySelector(".top-controls");
    function me() {
      var e = t.documentElement.dataset.airplanFixedNavbar !== "false", n = e && ve ? ve.getBoundingClientRect().height : 0;
      t.documentElement.style.setProperty("--airplan-sticky-height", n + "px");
    }
    if (ve) {
      if (typeof ResizeObserver === "function")
        new ResizeObserver(me).observe(ve);
      window.addEventListener("resize", me), window.addEventListener("airplan:navbarchange", me), me();
    }
    let Le = t.querySelector(".copy-source");
    if (Le && te)
      Le.addEventListener("click", function() {
        var e = te.querySelector("pre");
        Ce(e ? e.textContent : "", Le);
      });
    u.querySelectorAll("pre").forEach(function(e) {
      if (e.classList.contains("mermaid"))
        return;
      var n = t.createElement("div");
      n.className = "codewrap", e.parentNode?.insertBefore(n, e), n.appendChild(e);
      var r = t.createElement("button");
      r.className = "codecopy", r.type = "button", r.setAttribute("aria-label", "Copy code"), r.title = "Copy code", r.innerHTML = ze + Ve + Ke, r.addEventListener("click", function() {
        var i = e.querySelector("code");
        Ce((i || e).textContent, r);
      }), n.appendChild(r);
    });
  })();
})();
