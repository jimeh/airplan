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
      let T = le(o, "airplan-theme");
      if (u = T === "light" || T === "dark" ? T : "system", u !== "system")
        X(o, "airplan-color-mode", u);
    }
    let g = lt(u) ? u : "system", v = new Set(t.themes.map((T) => T.id)), s = le(o, "airplan-light-theme"), w = le(o, "airplan-dark-theme"), f = s !== null && v.has(s) ? s : t.defaultLight, L = w !== null && v.has(w) ? w : t.defaultDark;
    return Te(t, g, f, L, l);
  }
  function Te(t, l, o, u, g) {
    let v = new Map(t.themes.map((H) => [H.id, H])), s = v.has(o) ? o : t.defaultLight, w = v.has(u) ? u : t.defaultDark, f = l === "system" ? g ? "dark" : "light" : l, L = f === "light" ? s : w, T = v.get(L)?.variant ?? f;
    return { mode: l, resolvedMode: f, lightTheme: s, darkTheme: w, theme: L, variant: T };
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
    let u = o, g = window.matchMedia("(prefers-color-scheme: dark)"), v;
    try {
      v = window.localStorage;
    } catch {}
    let s = window.__airplanThemeState ?? Ne(u, g.matches, v), w = t.querySelector("[data-airplan-appearance-trigger]"), f = t.querySelector("[data-airplan-appearance-panel]"), L = t.querySelector('select[data-airplan-theme-slot="light"]'), T = t.querySelector('select[data-airplan-theme-slot="dark"]'), H = t.querySelector("input[data-airplan-fixed-navbar]"), I = Array.from(t.querySelectorAll("[data-airplan-color-mode]"));
    if (f)
      t.body.appendChild(f);
    function _(d) {
      if (!d || d.options.length > 0)
        return;
      for (let [h, A] of [
        ["light", "Light themes"],
        ["dark", "Dark themes"]
      ]) {
        let M = t.createElement("optgroup");
        M.label = A;
        for (let R of u.themes) {
          if (R.variant !== h)
            continue;
          let J = t.createElement("option");
          J.value = R.id, J.textContent = R.name, M.append(J);
        }
        if (M.children.length > 0)
          d.append(M);
      }
    }
    _(L), _(T);
    function O(d, h = !0) {
      if (s = d, window.__airplanThemeState = s, l.dataset.airplanMode = s.mode, l.dataset.airplanResolvedMode = s.resolvedMode, l.dataset.airplanTheme = s.theme, l.dataset.airplanThemeVariant = s.variant, I.forEach((A) => {
        let M = A.dataset.airplanColorMode === s.mode;
        A.classList.toggle("active", M), A.setAttribute("aria-pressed", String(M));
      }), L)
        L.value = s.lightTheme;
      if (T)
        T.value = s.darkTheme;
      if (h)
        window.dispatchEvent(new CustomEvent("airplan:themechange", { detail: Oe(s) }));
    }
    function P(d = {}) {
      O(Te(u, d.mode ?? s.mode, d.lightTheme ?? s.lightTheme, d.darkTheme ?? s.darkTheme, g.matches));
    }
    function V(d, h = !1) {
      if (!f || !w)
        return;
      if (d)
        S();
      if (f.hidden = !d, w.setAttribute("aria-expanded", String(d)), d)
        f.querySelector("button,select,input")?.focus();
      else if (h)
        w.focus();
    }
    function S() {
      if (!f || !w)
        return;
      let d = w.getBoundingClientRect(), h = w.closest(".toolbar")?.getBoundingClientRect(), A = t.documentElement.clientWidth, M = Math.min(304, A - 32), R = Math.max(16, A - d.right), J = (h?.bottom ?? d.bottom) + 8;
      f.style.setProperty("--airplan-appearance-top", `${Math.max(16, J)}px`), f.style.setProperty("--airplan-appearance-right", `${Math.min(R, Math.max(16, A - M - 16))}px`);
    }
    w?.addEventListener("click", () => V(Boolean(f?.hidden ?? !0))), I.forEach((d) => d.addEventListener("click", () => {
      let h = d.dataset.airplanColorMode;
      if (!h)
        return;
      qe(v, h), P({ mode: h });
    }));
    function U(d, h) {
      Ue(v, d, h.value), window.dispatchEvent(new CustomEvent("airplan:themeprepare", { detail: { theme: h.value } })), P(d === "light" ? { lightTheme: h.value } : { darkTheme: h.value });
    }
    if (L?.addEventListener("change", () => U("light", L)), T?.addEventListener("change", () => U("dark", T)), H?.addEventListener("change", () => {
      let d = H.checked;
      Ie(v, d), l.dataset.airplanFixedNavbar = String(d), window.dispatchEvent(new CustomEvent("airplan:navbarchange", { detail: { fixed: d } })), S();
    }), g.addEventListener("change", () => {
      if (s.mode === "system")
        P();
    }), t.addEventListener("keydown", (d) => {
      if (d.key === "Escape" && f && !f.hidden)
        d.preventDefault(), V(!1, !0);
    }), t.addEventListener("pointerdown", (d) => {
      if (!f || f.hidden || !w)
        return;
      let h = d.target;
      if (!(h instanceof Node) || f.contains(h) || w.contains(h))
        return;
      let M = (h instanceof Element ? h : h.parentElement)?.closest('a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"])'), R = f.contains(t.activeElement) && !M;
      if (V(!1), R)
        setTimeout(() => {
          if (t.activeElement === t.body || f.contains(t.activeElement))
            w.focus();
        });
    }), window.addEventListener("resize", () => {
      if (f && !f.hidden)
        S();
    }), window.addEventListener("scroll", () => {
      if (f && !f.hidden)
        S();
    }), H)
      H.checked = De(v);
    O(s, !1);
  })();

  function st(t) {
    let l = Math.max(0, t.maxScroll), o = (w) => Math.min(Math.max(w, 0), l), u = t.saved === null ? 0 : o(t.saved), { entryTop: g, entryBottom: v } = t;
    for (let w of t.neighbors)
      g = Math.min(g, w.top), v = Math.max(v, w.bottom);
    let s = v - g;
    if (s <= t.clientHeight) {
      if (g >= u - 1 && v <= u + t.clientHeight + 1)
        return u;
      return o(g + s / 2 - t.clientHeight / 2);
    }
    return ct(t, u, o);
  }
  function ct(t, l, o) {
    let u = t.entryBottom - t.entryTop, g = Math.min(u, Math.max(0, (t.clientHeight - u) / 2));
    if (t.entryTop >= l + g - 1 && t.entryBottom <= l + t.clientHeight - g + 1)
      return l;
    if (u > t.clientHeight)
      return o(t.entryTop);
    return o(t.entryTop + u / 2 - t.clientHeight / 2);
  }
  function dt(t) {
    let l = 3735928559, o = 1103547991;
    for (let u = 0;u < t.length; u++) {
      let g = t.charCodeAt(u);
      l = Math.imul(l ^ g, 2654435761), o = Math.imul(o ^ g, 1597334677);
    }
    return l = Math.imul(l ^ l >>> 16, 2246822507), l ^= Math.imul(o ^ o >>> 13, 3266489909), o = Math.imul(o ^ o >>> 16, 2246822507), o ^= Math.imul(l ^ l >>> 13, 3266489909), 4294967296 * (2097151 & o) + (l >>> 0);
  }
  function ut(t, l) {
    let o;
    try {
      o = new URL(t, l);
    } catch {
      return null;
    }
    return o.hash = "", o.search = "", dt(o.href).toString(36);
  }
  function ht(t, l) {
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
    let { bundle: g, top: v } = u;
    if (g !== l)
      return null;
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0)
      return null;
    return v;
  }
  function ft(t, l, o) {
    if (!Number.isFinite(o) || o < 0)
      return;
    try {
      t?.setItem("airplan-pages-rail", JSON.stringify({ bundle: l, top: o }));
    } catch {}
  }
  function Pe(t) {
    let l = t.querySelector(".page-shell > nav.pages-nav#pages"), o = l?.querySelector(".pages-list"), u = o?.querySelector('a[aria-current="page"]'), g = l?.dataset.airplanEntrypoint;
    if (!o || !u || !g)
      return;
    let v = ut(g, window.location.href);
    if (v === null)
      return;
    let s = o, w = u, f = v, L = Array.from(s.querySelectorAll(".pages-page > a")), T = [];
    for (let S of ["previous", "next"]) {
      let U = t.querySelector(`#rendered > nav.page-sequence:last-child > a.page-sequence-${S}[href]`), d = U && L.find((h) => h.href === U.href);
      if (d && d !== w)
        T.push(d);
    }
    let H;
    try {
      H = window.sessionStorage;
    } catch {}
    function I() {
      if (s.clientHeight <= 0 || s.scrollHeight <= s.clientHeight)
        return !1;
      let S = getComputedStyle(s).overflowY;
      return S === "auto" || S === "scroll";
    }
    function _() {
      let S = s.getBoundingClientRect(), U = w.getBoundingClientRect(), d = T.map((M) => M.getBoundingClientRect()), h = S.top + s.clientTop - s.scrollTop, A = st({
        saved: ht(H, f),
        entryTop: U.top - h,
        entryBottom: U.bottom - h,
        neighbors: d.map((M) => ({
          top: M.top - h,
          bottom: M.bottom - h
        })),
        clientHeight: s.clientHeight,
        maxScroll: s.scrollHeight - s.clientHeight
      });
      if (Math.abs(A - s.scrollTop) >= 0.5)
        s.scrollTo({ top: A, behavior: "instant" });
    }
    function O() {
      if (I())
        ft(H, f, s.scrollTop);
    }
    let P = I();
    if (P)
      _();
    if (typeof ResizeObserver === "function")
      new ResizeObserver(function() {
        let S = I();
        if (S && !P)
          _();
        P = S;
      }).observe(s);
    let V = !1;
    s.addEventListener("scroll", function() {
      if (V)
        return;
      V = !0, window.requestAnimationFrame(function() {
        V = !1, O();
      });
    }, { passive: !0 }), window.addEventListener("pagehide", O);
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
    try {
      Pe(t);
    } catch {}
    var g = t.querySelector('meta[name="airplan-versions"]'), v = t.querySelector('meta[name="airplan-revision-chain"]'), s = t.querySelector('meta[name="airplan-page-path"]'), w = t.querySelector('meta[name="airplan-entrypoint"]'), f = g ? new URL(g.content, window.location.href) : null, L = f ? new URL("./", f) : null, T = L ? L.pathname.split("/").filter(Boolean) : [], H = T.slice(0, -1);
    function I(e, n) {
      if (typeof e !== "string")
        return null;
      try {
        var r = new URL(e);
        if (r.origin !== window.location.origin || r.username || r.password || r.search || r.hash)
          return null;
        var i = r.pathname.split("/").filter(Boolean);
        if (i.length !== H.length + 2 || !H.every(function(m, c) {
          return i[c] === m;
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
    function _(e) {
      if (typeof e !== "string" || e === "" || e.startsWith("/") || e.includes("\\"))
        return !1;
      var n = e.split("/");
      return n.every(function(r) {
        var i = r.toLowerCase(), a = Array.from(r).some(function(m) {
          var c = m.codePointAt(0) || 0;
          return c < 32 || c === 127;
        });
        if (!r || r === "." || r === ".." || i.startsWith(".airplan-") || i === ".airplan.json" || a || /[. ]$/.test(r) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(r))
          return !1;
        return !0;
      });
    }
    function O(e, n) {
      if (!_(n))
        return null;
      var r = String(n).split("/").map(function(a) {
        return encodeURIComponent(a);
      }).join("/"), i = new URL(r, e);
      if (i.origin !== e.origin || i.username || i.password || i.search || i.hash || !i.pathname.startsWith(e.pathname))
        return null;
      return i.href;
    }
    async function P(e) {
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
          var m = await r.read();
          if (m.done)
            break;
          if (a += m.value.byteLength, a > l)
            throw await r.cancel("marker is too large"), Error("marker is too large");
          i.push(m.value);
        }
      } finally {
        r.releaseLock();
      }
      var c = new Uint8Array(a), x = 0;
      i.forEach(function(B) {
        c.set(B, x), x += B.byteLength;
      });
      var C = new TextDecoder("utf-8", { fatal: !0 }).decode(c);
      return V(C), JSON.parse(C);
    }
    function V(e) {
      var n = 0;
      function r() {
        while (/\s/.test(e[n] || ""))
          n += 1;
      }
      function i() {
        if (e[n] !== '"')
          throw Error("JSON string is invalid");
        var m = n++;
        while (n < e.length) {
          var c = e[n++];
          if (c === '"')
            return JSON.parse(e.slice(m, n));
          if (c === "\\")
            n += 1;
        }
        throw Error("JSON string is incomplete");
      }
      function a() {
        if (r(), e[n] === "{") {
          n += 1, r();
          var m = new Set;
          if (e[n] === "}") {
            n += 1;
            return;
          }
          for (;; ) {
            r();
            var c = i();
            if (m.has(c))
              throw Error("JSON object has a duplicate field");
            if (m.add(c), r(), e[n++] !== ":")
              throw Error("JSON object is invalid");
            a(), r();
            var x = e[n++];
            if (x === "}")
              return;
            if (x !== ",")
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
            var x = e[n++];
            if (x === "]")
              return;
            if (x !== ",")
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
    function S(e, n, r, i) {
      if (!R(e))
        throw Error("marker is invalid");
      var a = e, m = n.pathname.split("/").filter(Boolean), c = m[m.length - 1] || "";
      if (a.schema !== "airplan-upload" || a.version !== 6 && a.version !== 7 || a.kind !== "document" || a.directory !== c || !/^[a-z2-7]{26}$/.test(a.directory) || !We(a.created_at) || a.format !== "md" || !J(a.slug) || a.entrypoint !== a.slug + ".html" || !R(a.producer) || a.producer.name !== "airplan" || typeof a.producer.version !== "string" || a.producer.version.trim() !== a.producer.version || a.producer.version === "" || !d(a.render) || !R(a.revision) || a.revision.number !== r.number || a.revision.chain_id !== i || (a.revision.number === 1 ? a.revision.previous_url !== void 0 : typeof a.revision.previous_url !== "string" || !Ge(a.revision.previous_url)) || !Array.isArray(a.objects) || !Array.isArray(a.pages) || a.pages.length === 0)
        throw Error("marker identity is invalid");
      var x = O(n, a.entrypoint);
      if (x !== r.safeURL)
        throw Error("marker entrypoint is invalid");
      if (a.title !== void 0 && typeof a.title !== "string" || a.repo !== void 0 && !Je(a.repo) || a.objects.length === 0)
        throw Error("marker shape is invalid");
      var C = Qe(a), B = new Set, G = new Set, W = new Set, Y = new Map;
      if (a.pages.forEach(function(p, y) {
        if (!R(p) || !_(p.path) || B.has(p.path) || G.has(p.path.toLowerCase()) || p.format !== "md" && p.format !== "txt" || typeof p.lang !== "string" || p.title !== void 0 && typeof p.title !== "string" || !_(p.page) || !_(p.source))
          throw Error("marker page descriptor is invalid");
        var D = U(p.path, p.format), K = p.path;
        if (y === 0) {
          if (D = a.entrypoint, K = a.slug + ".md", p.format !== a.format)
            throw Error("marker entry format is invalid");
        }
        if (p.page !== D || p.source !== K)
          throw Error("marker generated page mapping is invalid");
        var Z = O(n, p.page);
        if (!Z || W.has(Z))
          throw Error("marker page object is invalid");
        if (!O(n, p.source))
          throw Error("marker source object is invalid");
        if (C.get(p.page) !== "page" || C.get(p.source) !== "source")
          throw Error("marker page object relationship is invalid");
        var q = a.objects.find(function(Q) {
          return Q.name === p.source;
        }).content_type;
        if (p.format === "md" && q !== "text/markdown; charset=utf-8" || p.format === "txt" && q !== "text/plain; charset=utf-8")
          throw Error("marker source content type is invalid");
        B.add(p.path), G.add(p.path.toLowerCase()), W.add(Z), Y.set(p.path, Z);
      }), A(G))
        throw Error("marker page paths conflict");
      if (!B.has(a.pages[0].path) || Y.get(a.pages[0].path) !== x)
        throw Error("marker entry page is invalid");
      if (W.size !== a.pages.length || Array.from(C.values()).filter(function(p) {
        return p === "source";
      }).length !== a.pages.length)
        throw Error("marker page inventory is invalid");
      return Y;
    }
    function U(e, n) {
      if (n !== "md")
        return e + ".html";
      var r = e.lastIndexOf("/"), i = e.lastIndexOf(".");
      return (i > r ? e.slice(0, i) : e) + ".html";
    }
    function d(e) {
      if (!R(e) || !R(e.template) || !R(e.themes) || !Number.isInteger(e.generation) || e.generation <= 0 || typeof e.indexable !== "boolean" || typeof e.no_external_assets !== "boolean" || !e.template || e.template.kind !== "builtin" && e.template.kind !== "custom" || e.mermaid_url !== void 0 && !Ye(e.mermaid_url) || !e.themes)
        return !1;
      if (e.template.kind === "builtin" && e.template.sha256 !== void 0 || e.template.kind === "custom" && !M(e.template.sha256))
        return !1;
      return h(e.themes.default_light) && h(e.themes.default_dark) && M(e.themes.catalog_sha256);
    }
    function h(e) {
      return typeof e === "string" && new TextEncoder().encode(e).byteLength <= 48 && /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(e);
    }
    function A(e) {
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
    function M(e) {
      return typeof e === "string" && /^[0-9a-f]{64}$/.test(e);
    }
    function R(e) {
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
      var r = Number(n[1]), i = Number(n[2]), a = Number(n[3]), m = Number(n[4]), c = Number(n[5]), x = Number(n[6]), C = r % 4 === 0 && (r % 100 !== 0 || r % 400 === 0), B = [31, C ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
      return i >= 1 && i <= 12 && a >= 1 && a <= B[i - 1] && m <= 23 && c <= 59 && x <= 59;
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
      var n = new Map, r = new Set, i = 0, a = 0, m = 0;
      if (e.objects.forEach(function(c) {
        if (!R(c) || !_(c.name) && c.name !== ".airplan-changes.diff" || n.has(c.name) || r.has(c.name.toLowerCase()) || !Number.isSafeInteger(c.bytes) || c.bytes < 0 || !M(c.sha256) || !je(c.content_type))
          throw Error("marker object inventory is invalid");
        if (c.role === "page") {
          if (a += 1, c.bytes <= 0 || c.content_type !== "text/html; charset=utf-8")
            throw Error("marker page object is invalid");
        } else if (c.role === "source") {
          if (m += 1, c.bytes <= 0)
            throw Error("marker source object is invalid");
        } else if (c.role === "asset")
          ;
        else if (c.role === "diff") {
          if (i += 1, c.name !== ".airplan-changes.diff" || c.bytes <= 0 || c.content_type !== "text/plain; charset=utf-8")
            throw Error("marker diff object is invalid");
        } else
          throw Error("marker object role is invalid");
        n.set(c.name, c.role), r.add(c.name.toLowerCase());
      }), A(r))
        throw Error("marker object paths conflict");
      if (a !== e.pages.length || m !== e.pages.length || (e.revision.number === 1 ? i !== 0 : i !== 1))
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
      if (!Number.isInteger(r) || r <= 0 || e.current_revision !== r || !Number.isInteger(e.latest_revision) || !Number.isInteger(e.last_assigned_revision) || !Array.isArray(e.revisions) || e.revisions.length === 0 || e.last_assigned_revision !== e.revisions.length || !/^[a-z2-7]{26}$/.test(e.chain_id) || v && v.content !== e.chain_id)
        throw Error("revision identity is invalid");
      var i = !1, a = 0, m = e.revisions.filter(function(y) {
        if (!y || !Number.isInteger(y.number) || y.number !== a + 1)
          return i = !0, !1;
        if (a = y.number, y.deleted)
          return !1;
        if (y.safeURL = I(y.url, !1), !y.safeURL)
          return i = !0, !1;
        if (y.number > 1) {
          var D = I(y.diff_url, !0);
          if (!D || new URL(D).pathname.replace(/[^/]+$/, "") !== new URL(y.safeURL).pathname.replace(/[^/]+$/, ""))
            return i = !0, !1;
        }
        return !0;
      });
      if (i || e.revisions[0].number !== 1 || !m.some(function(y) {
        return y.number === r;
      }))
        throw Error("revision entries are invalid");
      var c = m.find(function(y) {
        return y.number === r;
      }), x = new URL(window.location.href);
      if (x.search = "", x.hash = "", !c || !L || new URL(c.safeURL || "").pathname.replace(/[^/]+$/, "") !== L.pathname || !x.pathname.startsWith(L.pathname))
        throw Error("current revision URL is invalid");
      var C = Math.max.apply(null, m.map(function(y) {
        return y.number;
      }));
      if (C !== e.latest_revision)
        throw Error("latest is invalid");
      var B = Array.from(t.querySelectorAll("[data-revision-controls]")), G = Array.from(t.querySelectorAll("[data-revision-heading]"));
      if (G.length === 0) {
        if (B.length === 0)
          throw Error("revision controls are unavailable");
        var W = t.createElement("p");
        W.className = "revision-heading", W.setAttribute("data-revision-heading", ""), B[0].appendChild(W), G.push(W);
      }
      B.forEach(function(y) {
        y.hidden = !1;
      });
      var Y = r < C, p = Y ? "Revision " + r + " of " + C : "Revision " + r + " (Latest)";
      G.forEach(function(y) {
        var D = t.createElement("span");
        D.className = "revision-picker-label", D.textContent = p, D.setAttribute("aria-hidden", "true");
        var K = t.createElement("select");
        K.setAttribute("aria-label", "Document revision"), m.forEach(function(Z) {
          var q = t.createElement("option");
          q.value = Z.safeURL || "", q.textContent = Z.number === C ? "Revision " + Z.number + " (Latest)" : "Revision " + Z.number + " of " + C, q.selected = Z.number === r, K.appendChild(q);
        }), K.addEventListener("change", function() {
          var Z = K.selectedIndex;
          if (Z < 0 || Z >= m.length)
            return;
          var q = m[Z], Q = q.safeURL || "";
          if (window.location.hash === "#airplan-all-changes") {
            window.location.assign(Q + (q.number > 1 ? "#airplan-all-changes" : ""));
            return;
          }
          var at = w ? new URL(w.content, window.location.href).href : "";
          if (!s || x.href === at || !v) {
            window.location.assign(Q);
            return;
          }
          y.setAttribute("aria-busy", "true"), K.disabled = !0;
          var Be = new URL("./", Q), _e = new URL(".airplan.json", Be);
          _e.searchParams.set("_airplan", Date.now().toString(36) + Math.random().toString(36).slice(2)), fetch(_e, { cache: "no-store", credentials: "same-origin" }).then(P).then(function(it) {
            var ot = S(it, Be, q, v.content);
            window.location.assign(Xe(Q, ot.get(s.content) || null));
          }).catch(function() {
            console.warn("airplan: selected revision page map is unavailable or invalid"), window.location.assign(Q);
          });
        }), y.replaceChildren(D, K), y.classList.add("is-picker"), y.classList.toggle("is-stale", Y);
      }), t.body.classList.toggle("airplan-stale-revision", Y);
    }
    if (g) {
      var xe = new URL(g.content, window.location.href);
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
    function ke(e, n) {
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
    var Ce = t.getElementById("pages"), N = t.querySelector(".pages-trigger"), E = null, ge = window.matchMedia("(max-width: 78rem)"), z = function() {};
    function we() {
      return E ? E.matches(":popover-open") : !1;
    }
    function re(e) {
      if (!E || !we())
        return;
      if (E.hidePopover(), e && N && ge.matches)
        setTimeout(function() {
          N.focus();
        }, 0);
    }
    if (Ce && N) {
      var Se = Ce.querySelector(".pages-list");
      if (Se) {
        var ye = t.createElement("div");
        if ("popover" in ye && typeof ye.showPopover === "function") {
          let e = function() {
            if (!N || !E)
              return;
            var n = N.getBoundingClientRect(), r = N.closest(".toolbar"), i = r ? r.getBoundingClientRect().bottom : n.bottom;
            E.style.setProperty("--pages-left", Math.max(16, n.left) + "px"), E.style.setProperty("--pages-top", i + "px"), E.style.setProperty("--pages-width", Math.min(480, window.innerWidth - Math.max(16, n.left) - 16) + "px");
          };
          E = ye, E.className = "pages-popover", E.id = "pages-popover", E.setAttribute("popover", "auto");
          var ae = t.createElement("nav");
          ae.className = "pages-popover-nav", ae.setAttribute("aria-label", "Pages"), ae.appendChild(Se.cloneNode(!0)), E.appendChild(ae), N.setAttribute("popovertarget", E.id), N.popoverTargetElement = E, E.addEventListener("beforetoggle", function(n) {
            if (n.newState !== "open")
              return;
            z(), e();
          }), E.addEventListener("toggle", function(n) {
            var r = n.newState === "open";
            if (N.setAttribute("aria-expanded", r ? "true" : "false"), t.body.classList.toggle("pages-popover-open", r), r) {
              var i = E.querySelector('[aria-current="page"]');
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
          }), N.hidden = !1, N.setAttribute("aria-expanded", "false"), t.body.appendChild(E), t.body.classList.add("pages-popover-ready");
        }
      }
    }
    var te = t.getElementById("source"), ce = t.getElementById("changes"), de = t.querySelector("[data-airplan-all-changes]"), F = t.getElementById("toc"), k = null, b = null, Ae = window.matchMedia("(max-width: 78rem)");
    z = function() {
      if (b && b.open)
        b.close();
    };
    function j() {
      if (!F || !k || !b)
        return;
      var e = Ae.matches && !u.hidden && !b.open && !we();
      if (k.classList.toggle("is-visible", e), k.tabIndex = e ? 0 : -1, k.setAttribute("aria-hidden", e ? "false" : "true"), b.open && (!Ae.matches || u.hidden))
        z();
    }
    function Re(e) {
      if (re(!1), z(), u.hidden = e !== "rendered", te)
        te.hidden = e !== "source";
      if (ce)
        ce.hidden = e !== "changes";
      if (F)
        F.hidden = e !== "rendered";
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
    function He() {
      var e = window.location.hash === "#airplan-all-changes" && !!de;
      if (re(!1), z(), t.body.classList.toggle("all-changes-active", e), de)
        de.hidden = !e;
      if (e) {
        if (u.hidden = !0, te)
          te.hidden = !0;
        if (ce)
          ce.hidden = !0;
        if (F)
          F.hidden = !0;
        if (be)
          de.querySelector("h1")?.focus();
      } else
        Re("rendered");
      be = !1, j();
    }
    if (window.addEventListener("hashchange", He), He(), F) {
      let e = function() {
        if (ie.length === 0) {
          j();
          return;
        }
        var r = 0;
        if (rt.forEach(function(a, m) {
          if (a && a.getBoundingClientRect().top <= 128)
            r = m;
        }), window.scrollY <= 128)
          r = 0;
        else if (window.innerHeight + window.scrollY >= t.documentElement.scrollHeight - 2)
          r = ie.length - 1;
        var i = ie[r].getAttribute("href");
        Me.forEach(function(a) {
          var m = a.getAttribute("href") === i;
          if (a.classList.toggle("active", m), m)
            a.setAttribute("aria-current", "location");
          else
            a.removeAttribute("aria-current");
        }), j();
      }, n = function() {
        if (Ee)
          return;
        Ee = !0, window.requestAnimationFrame(function() {
          Ee = !1, e();
        });
      };
      var ie = Array.from(F.querySelectorAll('a[href^="#"]')), Ze = F.querySelector(".toc-list");
      if (Ze)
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
          oe.className = "toc-dialog-nav", oe.setAttribute("aria-label", "Table of contents"), oe.appendChild(Ze.cloneNode(!0)), ue.appendChild(he), ue.appendChild(oe), b.appendChild(ue), k = t.createElement("button"), k.className = "toc-trigger", k.type = "button", k.tabIndex = -1, k.setAttribute("aria-label", "Open table of contents"), k.setAttribute("aria-controls", "toc-dialog"), k.setAttribute("aria-haspopup", "dialog"), k.setAttribute("aria-hidden", "true"), k.innerHTML = Fe, t.body.appendChild(k), t.body.appendChild(b), t.body.classList.add("toc-dialog-ready"), k.addEventListener("click", function() {
            re(!1), b.showModal(), t.body.classList.add("toc-dialog-open"), j();
            var r = b.querySelector("a.active");
            if (r)
              r.scrollIntoView({ block: "nearest" });
          }), ne.addEventListener("click", z), b.addEventListener("click", function(r) {
            if (r.target === b)
              z();
          }), b.addEventListener("keydown", function(r) {
            if (r.key === "Escape")
              r.preventDefault(), z();
          }), b.addEventListener("close", function() {
            if (t.body.classList.remove("toc-dialog-open"), j(), k.classList.contains("is-visible"))
              setTimeout(function() {
                k.focus();
              }, 50);
          }), oe.querySelectorAll("a").forEach(function(r) {
            r.addEventListener("click", z);
          });
        } else
          b = null;
      var Me = ie.slice();
      if (b)
        Me = Me.concat(Array.from(b.querySelectorAll('a[href^="#"]')));
      var rt = ie.map(function(r) {
        return t.getElementById((r.getAttribute("href") || "").slice(1));
      }), Ee = !1;
      t.addEventListener("scroll", n, { passive: !0 }), window.addEventListener("resize", e), e();
    }
    var me = t.querySelector(".top-controls");
    function ve() {
      var e = t.documentElement.dataset.airplanFixedNavbar !== "false", n = e && me ? me.getBoundingClientRect().height : 0;
      t.documentElement.style.setProperty("--airplan-sticky-height", n + "px");
    }
    if (me) {
      if (typeof ResizeObserver === "function")
        new ResizeObserver(ve).observe(me);
      window.addEventListener("resize", ve), window.addEventListener("airplan:navbarchange", ve), ve();
    }
    let Le = t.querySelector(".copy-source");
    if (Le && te)
      Le.addEventListener("click", function() {
        var e = te.querySelector("pre");
        ke(e ? e.textContent : "", Le);
      });
    u.querySelectorAll("pre").forEach(function(e) {
      if (e.classList.contains("mermaid"))
        return;
      var n = t.createElement("div");
      n.className = "codewrap", e.parentNode?.insertBefore(n, e), n.appendChild(e);
      var r = t.createElement("button");
      r.className = "codecopy", r.type = "button", r.setAttribute("aria-label", "Copy code"), r.title = "Copy code", r.innerHTML = ze + Ve + Ke, r.addEventListener("click", function() {
        var i = e.querySelector("code");
        ke((i || e).textContent, r);
      }), n.appendChild(r);
    });
  })();
})();
