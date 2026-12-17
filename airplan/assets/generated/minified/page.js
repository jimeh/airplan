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
      let L = le(o, "airplan-theme");
      if (u = L === "light" || L === "dark" ? L : "system", u !== "system")
        X(o, "airplan-color-mode", u);
    }
    let g = lt(u) ? u : "system", v = new Set(t.themes.map((L) => L.id)), c = le(o, "airplan-light-theme"), y = le(o, "airplan-dark-theme"), h = c !== null && v.has(c) ? c : t.defaultLight, M = y !== null && v.has(y) ? y : t.defaultDark;
    return Te(t, g, h, M, l);
  }
  function Te(t, l, o, u, g) {
    let v = new Map(t.themes.map((H) => [H.id, H])), c = v.has(o) ? o : t.defaultLight, y = v.has(u) ? u : t.defaultDark, h = l === "system" ? g ? "dark" : "light" : l, M = h === "light" ? c : y, L = v.get(M)?.variant ?? h;
    return { mode: l, resolvedMode: h, lightTheme: c, darkTheme: y, theme: M, variant: L };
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
  function Oe(t, l) {
    X(t, "airplan-fixed-navbar", l ? null : "false");
  }
  function Ie(t) {
    return {
      mode: t.mode,
      resolvedMode: t.resolvedMode,
      theme: t.theme,
      variant: t.variant
    };
  }

  (function() {
    let t = document, l = t.documentElement;
    t.querySelectorAll(".js-only").forEach((s) => {
      s.hidden = !1;
    });
    let o = window.__AIRPLAN_THEME_CATALOG__;
    if (!o)
      return;
    let u = o, g = window.matchMedia("(prefers-color-scheme: dark)"), v;
    try {
      v = window.localStorage;
    } catch {}
    let c = window.__airplanThemeState ?? Ne(u, g.matches, v), y = t.querySelector("[data-airplan-appearance-trigger]"), h = t.querySelector("[data-airplan-appearance-panel]"), M = t.querySelector('select[data-airplan-theme-slot="light"]'), L = t.querySelector('select[data-airplan-theme-slot="dark"]'), H = t.querySelector("input[data-airplan-fixed-navbar]"), J = Array.from(t.querySelectorAll("[data-airplan-color-mode]"));
    if (h)
      t.body.appendChild(h);
    function Z(s) {
      if (!s || s.options.length > 0)
        return;
      for (let [p, A] of [
        ["light", "Light themes"],
        ["dark", "Dark themes"]
      ]) {
        let x = t.createElement("optgroup");
        x.label = A;
        for (let E of u.themes) {
          if (E.variant !== p)
            continue;
          let D = t.createElement("option");
          D.value = E.id, D.textContent = E.name, x.append(D);
        }
        if (x.children.length > 0)
          s.append(x);
      }
    }
    Z(M), Z(L);
    function q(s, p = !0) {
      if (c = s, window.__airplanThemeState = c, l.dataset.airplanMode = c.mode, l.dataset.airplanResolvedMode = c.resolvedMode, l.dataset.airplanTheme = c.theme, l.dataset.airplanThemeVariant = c.variant, J.forEach((A) => {
        let x = A.dataset.airplanColorMode === c.mode;
        A.classList.toggle("active", x), A.setAttribute("aria-pressed", String(x));
      }), M)
        M.value = c.lightTheme;
      if (L)
        L.value = c.darkTheme;
      if (p)
        window.dispatchEvent(new CustomEvent("airplan:themechange", { detail: Ie(c) }));
    }
    function V(s = {}) {
      q(Te(u, s.mode ?? c.mode, s.lightTheme ?? c.lightTheme, s.darkTheme ?? c.darkTheme, g.matches));
    }
    function z(s, p = !1) {
      if (!h || !y)
        return;
      if (s)
        U();
      if (h.hidden = !s, y.setAttribute("aria-expanded", String(s)), s)
        h.querySelector("button,select,input")?.focus();
      else if (p)
        y.focus();
    }
    function U() {
      if (!h || !y)
        return;
      let s = y.getBoundingClientRect(), p = y.closest(".toolbar")?.getBoundingClientRect(), A = t.documentElement.clientWidth, x = Math.min(304, A - 32), E = Math.max(16, A - s.right), D = (p?.bottom ?? s.bottom) + 8;
      h.style.setProperty("--airplan-appearance-top", `${Math.max(16, D)}px`), h.style.setProperty("--airplan-appearance-right", `${Math.min(E, Math.max(16, A - x - 16))}px`);
    }
    y?.addEventListener("click", () => z(Boolean(h?.hidden ?? !0))), J.forEach((s) => s.addEventListener("click", () => {
      let p = s.dataset.airplanColorMode;
      if (!p)
        return;
      qe(v, p), V({ mode: p });
    }));
    function K(s, p) {
      Ue(v, s, p.value), window.dispatchEvent(new CustomEvent("airplan:themeprepare", { detail: { theme: p.value } })), V(s === "light" ? { lightTheme: p.value } : { darkTheme: p.value });
    }
    if (M?.addEventListener("change", () => K("light", M)), L?.addEventListener("change", () => K("dark", L)), H?.addEventListener("change", () => {
      let s = H.checked;
      Oe(v, s), l.dataset.airplanFixedNavbar = String(s), window.dispatchEvent(new CustomEvent("airplan:navbarchange", { detail: { fixed: s } })), U();
    }), g.addEventListener("change", () => {
      if (c.mode === "system")
        V();
    }), t.addEventListener("keydown", (s) => {
      if (s.key === "Escape" && h && !h.hidden)
        s.preventDefault(), z(!1, !0);
    }), t.addEventListener("pointerdown", (s) => {
      if (!h || h.hidden || !y)
        return;
      let p = s.target;
      if (!(p instanceof Node) || h.contains(p) || y.contains(p))
        return;
      let x = (p instanceof Element ? p : p.parentElement)?.closest('a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"])'), E = h.contains(t.activeElement) && !x;
      if (z(!1), E)
        setTimeout(() => {
          if (t.activeElement === t.body || h.contains(t.activeElement))
            y.focus();
        });
    }), window.addEventListener("resize", () => {
      if (h && !h.hidden)
        U();
    }), window.addEventListener("scroll", () => {
      if (h && !h.hidden)
        U();
    }), H)
      H.checked = De(v);
    q(c, !1);
  })();

  function st(t) {
    let l = Math.max(0, t.maxScroll), o = (y) => Math.min(Math.max(y, 0), l), u = t.saved === null ? 0 : o(t.saved), g = t.previousTop ?? t.entryTop, v = t.nextBottom ?? t.entryBottom, c = v - g;
    if (c <= t.clientHeight) {
      if (g >= u - 1 && v <= u + t.clientHeight + 1)
        return u;
      return o(g + c / 2 - t.clientHeight / 2);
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
    let c = o, y = u, h = v, M = Array.from(c.querySelectorAll(".pages-page > a")), L = M.indexOf(y), H = L > 0 ? M[L - 1] : void 0, J = L >= 0 ? M[L + 1] : void 0, Z;
    try {
      Z = window.sessionStorage;
    } catch {}
    function q() {
      if (c.clientHeight <= 0)
        return !1;
      let s = getComputedStyle(c).overflowY;
      return s === "auto" || s === "scroll";
    }
    function V() {
      let s = c.getBoundingClientRect(), p = y.getBoundingClientRect(), A = H?.getBoundingClientRect(), x = J?.getBoundingClientRect(), E = s.top + c.clientTop - c.scrollTop, D = st({
        saved: ht(Z, h),
        entryTop: p.top - E,
        entryBottom: p.bottom - E,
        previousTop: A && A.top - E,
        nextBottom: x && x.bottom - E,
        clientHeight: c.clientHeight,
        maxScroll: c.scrollHeight - c.clientHeight
      });
      if (Math.abs(D - c.scrollTop) >= 0.5)
        c.scrollTo({ top: D, behavior: "instant" });
    }
    function z() {
      if (q())
        ft(Z, h, c.scrollTop);
    }
    let U = q();
    if (U)
      V();
    if (typeof ResizeObserver === "function")
      new ResizeObserver(function() {
        let s = q();
        if (s && !U)
          V();
        U = s;
      }).observe(c);
    let K = !1;
    c.addEventListener("scroll", function() {
      if (K)
        return;
      K = !0, window.requestAnimationFrame(function() {
        K = !1, z();
      });
    }, { passive: !0 }), window.addEventListener("pagehide", z);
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
    var g = t.querySelector('meta[name="airplan-versions"]'), v = t.querySelector('meta[name="airplan-revision-chain"]'), c = t.querySelector('meta[name="airplan-page-path"]'), y = t.querySelector('meta[name="airplan-entrypoint"]'), h = g ? new URL(g.content, window.location.href) : null, M = h ? new URL("./", h) : null, L = M ? M.pathname.split("/").filter(Boolean) : [], H = L.slice(0, -1);
    function J(e, n) {
      if (typeof e !== "string")
        return null;
      try {
        var r = new URL(e);
        if (r.origin !== window.location.origin || r.username || r.password || r.search || r.hash)
          return null;
        var i = r.pathname.split("/").filter(Boolean);
        if (i.length !== H.length + 2 || !H.every(function(f, d) {
          return i[d] === f;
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
    function Z(e) {
      if (typeof e !== "string" || e === "" || e.startsWith("/") || e.includes("\\"))
        return !1;
      var n = e.split("/");
      return n.every(function(r) {
        var i = r.toLowerCase(), a = Array.from(r).some(function(f) {
          var d = f.codePointAt(0) || 0;
          return d < 32 || d === 127;
        });
        if (!r || r === "." || r === ".." || i.startsWith(".airplan-") || i === ".airplan.json" || a || /[. ]$/.test(r) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(r))
          return !1;
        return !0;
      });
    }
    function q(e, n) {
      if (!Z(n))
        return null;
      var r = String(n).split("/").map(function(a) {
        return encodeURIComponent(a);
      }).join("/"), i = new URL(r, e);
      if (i.origin !== e.origin || i.username || i.password || i.search || i.hash || !i.pathname.startsWith(e.pathname))
        return null;
      return i.href;
    }
    async function V(e) {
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
      var d = new Uint8Array(a), C = 0;
      i.forEach(function(B) {
        d.set(B, C), C += B.byteLength;
      });
      var S = new TextDecoder("utf-8", { fatal: !0 }).decode(d);
      return z(S), JSON.parse(S);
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
          var d = e[n++];
          if (d === '"')
            return JSON.parse(e.slice(f, n));
          if (d === "\\")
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
            var d = i();
            if (f.has(d))
              throw Error("JSON object has a duplicate field");
            if (f.add(d), r(), e[n++] !== ":")
              throw Error("JSON object is invalid");
            a(), r();
            var C = e[n++];
            if (C === "}")
              return;
            if (C !== ",")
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
            var C = e[n++];
            if (C === "]")
              return;
            if (C !== ",")
              throw Error("JSON array is invalid");
          }
        }
        if (e[n] === '"') {
          i();
          return;
        }
        var S = e.slice(n).match(/^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/);
        if (!S)
          throw Error("JSON value is invalid");
        n += S[0].length;
      }
      if (a(), r(), n !== e.length)
        throw Error("JSON has trailing content");
    }
    function U(e, n, r, i) {
      if (!E(e))
        throw Error("marker is invalid");
      var a = e, f = n.pathname.split("/").filter(Boolean), d = f[f.length - 1] || "";
      if (a.schema !== "airplan-upload" || a.version !== 6 && a.version !== 7 || a.kind !== "document" || a.directory !== d || !/^[a-z2-7]{26}$/.test(a.directory) || !We(a.created_at) || a.format !== "md" || !D(a.slug) || a.entrypoint !== a.slug + ".html" || !E(a.producer) || a.producer.name !== "airplan" || typeof a.producer.version !== "string" || a.producer.version.trim() !== a.producer.version || a.producer.version === "" || !s(a.render) || !E(a.revision) || a.revision.number !== r.number || a.revision.chain_id !== i || (a.revision.number === 1 ? a.revision.previous_url !== void 0 : typeof a.revision.previous_url !== "string" || !Ge(a.revision.previous_url)) || !Array.isArray(a.objects) || !Array.isArray(a.pages) || a.pages.length === 0)
        throw Error("marker identity is invalid");
      var C = q(n, a.entrypoint);
      if (C !== r.safeURL)
        throw Error("marker entrypoint is invalid");
      if (a.title !== void 0 && typeof a.title !== "string" || a.repo !== void 0 && !Je(a.repo) || a.objects.length === 0)
        throw Error("marker shape is invalid");
      var S = Qe(a), B = new Set, G = new Set, W = new Set, Y = new Map;
      if (a.pages.forEach(function(m, w) {
        if (!E(m) || !Z(m.path) || B.has(m.path) || G.has(m.path.toLowerCase()) || m.format !== "md" && m.format !== "txt" || typeof m.lang !== "string" || m.title !== void 0 && typeof m.title !== "string" || !Z(m.page) || !Z(m.source))
          throw Error("marker page descriptor is invalid");
        var O = K(m.path, m.format), P = m.path;
        if (w === 0) {
          if (O = a.entrypoint, P = a.slug + ".md", m.format !== a.format)
            throw Error("marker entry format is invalid");
        }
        if (m.page !== O || m.source !== P)
          throw Error("marker generated page mapping is invalid");
        var R = q(n, m.page);
        if (!R || W.has(R))
          throw Error("marker page object is invalid");
        if (!q(n, m.source))
          throw Error("marker source object is invalid");
        if (S.get(m.page) !== "page" || S.get(m.source) !== "source")
          throw Error("marker page object relationship is invalid");
        var N = a.objects.find(function(Q) {
          return Q.name === m.source;
        }).content_type;
        if (m.format === "md" && N !== "text/markdown; charset=utf-8" || m.format === "txt" && N !== "text/plain; charset=utf-8")
          throw Error("marker source content type is invalid");
        B.add(m.path), G.add(m.path.toLowerCase()), W.add(R), Y.set(m.path, R);
      }), A(G))
        throw Error("marker page paths conflict");
      if (!B.has(a.pages[0].path) || Y.get(a.pages[0].path) !== C)
        throw Error("marker entry page is invalid");
      if (W.size !== a.pages.length || Array.from(S.values()).filter(function(m) {
        return m === "source";
      }).length !== a.pages.length)
        throw Error("marker page inventory is invalid");
      return Y;
    }
    function K(e, n) {
      if (n !== "md")
        return e + ".html";
      var r = e.lastIndexOf("/"), i = e.lastIndexOf(".");
      return (i > r ? e.slice(0, i) : e) + ".html";
    }
    function s(e) {
      if (!E(e) || !E(e.template) || !E(e.themes) || !Number.isInteger(e.generation) || e.generation <= 0 || typeof e.indexable !== "boolean" || typeof e.no_external_assets !== "boolean" || !e.template || e.template.kind !== "builtin" && e.template.kind !== "custom" || e.mermaid_url !== void 0 && !Ye(e.mermaid_url) || !e.themes)
        return !1;
      if (e.template.kind === "builtin" && e.template.sha256 !== void 0 || e.template.kind === "custom" && !x(e.template.sha256))
        return !1;
      return p(e.themes.default_light) && p(e.themes.default_dark) && x(e.themes.catalog_sha256);
    }
    function p(e) {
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
    function x(e) {
      return typeof e === "string" && /^[0-9a-f]{64}$/.test(e);
    }
    function E(e) {
      return !!e && typeof e === "object" && !Array.isArray(e);
    }
    function D(e) {
      return typeof e === "string" && e.length <= 64 && /^[a-z0-9-]+$/.test(e);
    }
    function We(e) {
      if (typeof e !== "string")
        return !1;
      var n = e.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:[.,]\d+)?(Z|[+-]00:00)$/);
      if (!n)
        return !1;
      var r = Number(n[1]), i = Number(n[2]), a = Number(n[3]), f = Number(n[4]), d = Number(n[5]), C = Number(n[6]), S = r % 4 === 0 && (r % 100 !== 0 || r % 400 === 0), B = [31, S ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
      return i >= 1 && i <= 12 && a >= 1 && a <= B[i - 1] && f <= 23 && d <= 59 && C <= 59;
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
      if (e.objects.forEach(function(d) {
        if (!E(d) || !Z(d.name) && d.name !== ".airplan-changes.diff" || n.has(d.name) || r.has(d.name.toLowerCase()) || !Number.isSafeInteger(d.bytes) || d.bytes < 0 || !x(d.sha256) || !je(d.content_type))
          throw Error("marker object inventory is invalid");
        if (d.role === "page") {
          if (a += 1, d.bytes <= 0 || d.content_type !== "text/html; charset=utf-8")
            throw Error("marker page object is invalid");
        } else if (d.role === "source") {
          if (f += 1, d.bytes <= 0)
            throw Error("marker source object is invalid");
        } else if (d.role === "asset")
          ;
        else if (d.role === "diff") {
          if (i += 1, d.name !== ".airplan-changes.diff" || d.bytes <= 0 || d.content_type !== "text/plain; charset=utf-8")
            throw Error("marker diff object is invalid");
        } else
          throw Error("marker object role is invalid");
        n.set(d.name, d.role), r.add(d.name.toLowerCase());
      }), A(r))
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
      if (!Number.isInteger(r) || r <= 0 || e.current_revision !== r || !Number.isInteger(e.latest_revision) || !Number.isInteger(e.last_assigned_revision) || !Array.isArray(e.revisions) || e.revisions.length === 0 || e.last_assigned_revision !== e.revisions.length || !/^[a-z2-7]{26}$/.test(e.chain_id) || v && v.content !== e.chain_id)
        throw Error("revision identity is invalid");
      var i = !1, a = 0, f = e.revisions.filter(function(w) {
        if (!w || !Number.isInteger(w.number) || w.number !== a + 1)
          return i = !0, !1;
        if (a = w.number, w.deleted)
          return !1;
        if (w.safeURL = J(w.url, !1), !w.safeURL)
          return i = !0, !1;
        if (w.number > 1) {
          var O = J(w.diff_url, !0);
          if (!O || new URL(O).pathname.replace(/[^/]+$/, "") !== new URL(w.safeURL).pathname.replace(/[^/]+$/, ""))
            return i = !0, !1;
        }
        return !0;
      });
      if (i || e.revisions[0].number !== 1 || !f.some(function(w) {
        return w.number === r;
      }))
        throw Error("revision entries are invalid");
      var d = f.find(function(w) {
        return w.number === r;
      }), C = new URL(window.location.href);
      if (C.search = "", C.hash = "", !d || !M || new URL(d.safeURL || "").pathname.replace(/[^/]+$/, "") !== M.pathname || !C.pathname.startsWith(M.pathname))
        throw Error("current revision URL is invalid");
      var S = Math.max.apply(null, f.map(function(w) {
        return w.number;
      }));
      if (S !== e.latest_revision)
        throw Error("latest is invalid");
      var B = Array.from(t.querySelectorAll("[data-revision-controls]")), G = Array.from(t.querySelectorAll("[data-revision-heading]"));
      if (G.length === 0) {
        if (B.length === 0)
          throw Error("revision controls are unavailable");
        var W = t.createElement("p");
        W.className = "revision-heading", W.setAttribute("data-revision-heading", ""), B[0].appendChild(W), G.push(W);
      }
      B.forEach(function(w) {
        w.hidden = !1;
      });
      var Y = r < S, m = Y ? "Revision " + r + " of " + S : "Revision " + r + " (Latest)";
      G.forEach(function(w) {
        var O = t.createElement("span");
        O.className = "revision-picker-label", O.textContent = m, O.setAttribute("aria-hidden", "true");
        var P = t.createElement("select");
        P.setAttribute("aria-label", "Document revision"), f.forEach(function(R) {
          var N = t.createElement("option");
          N.value = R.safeURL || "", N.textContent = R.number === S ? "Revision " + R.number + " (Latest)" : "Revision " + R.number + " of " + S, N.selected = R.number === r, P.appendChild(N);
        }), P.addEventListener("change", function() {
          var R = P.selectedIndex;
          if (R < 0 || R >= f.length)
            return;
          var N = f[R], Q = N.safeURL || "";
          if (window.location.hash === "#airplan-all-changes") {
            window.location.assign(Q + (N.number > 1 ? "#airplan-all-changes" : ""));
            return;
          }
          var at = y ? new URL(y.content, window.location.href).href : "";
          if (!c || C.href === at || !v) {
            window.location.assign(Q);
            return;
          }
          w.setAttribute("aria-busy", "true"), P.disabled = !0;
          var Be = new URL("./", Q), _e = new URL(".airplan.json", Be);
          _e.searchParams.set("_airplan", Date.now().toString(36) + Math.random().toString(36).slice(2)), fetch(_e, { cache: "no-store", credentials: "same-origin" }).then(V).then(function(it) {
            var ot = U(it, Be, N, v.content);
            window.location.assign(Xe(Q, ot.get(c.content) || null));
          }).catch(function() {
            console.warn("airplan: selected revision page map is unavailable or invalid"), window.location.assign(Q);
          });
        }), w.replaceChildren(O, P), w.classList.add("is-picker"), w.classList.toggle("is-stale", Y);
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
    var ke = t.getElementById("pages"), _ = t.querySelector(".pages-trigger"), T = null, ge = window.matchMedia("(max-width: 78rem)"), I = function() {};
    function we() {
      return T ? T.matches(":popover-open") : !1;
    }
    function re(e) {
      if (!T || !we())
        return;
      if (T.hidePopover(), e && _ && ge.matches)
        setTimeout(function() {
          _.focus();
        }, 0);
    }
    if (ke && _) {
      var Se = ke.querySelector(".pages-list");
      if (Se) {
        var ye = t.createElement("div");
        if ("popover" in ye && typeof ye.showPopover === "function") {
          let e = function() {
            if (!_ || !T)
              return;
            var n = _.getBoundingClientRect(), r = _.closest(".toolbar"), i = r ? r.getBoundingClientRect().bottom : n.bottom;
            T.style.setProperty("--pages-left", Math.max(16, n.left) + "px"), T.style.setProperty("--pages-top", i + "px"), T.style.setProperty("--pages-width", Math.min(480, window.innerWidth - Math.max(16, n.left) - 16) + "px");
          };
          T = ye, T.className = "pages-popover", T.id = "pages-popover", T.setAttribute("popover", "auto");
          var ae = t.createElement("nav");
          ae.className = "pages-popover-nav", ae.setAttribute("aria-label", "Pages"), ae.appendChild(Se.cloneNode(!0)), T.appendChild(ae), _.setAttribute("popovertarget", T.id), _.popoverTargetElement = T, T.addEventListener("beforetoggle", function(n) {
            if (n.newState !== "open")
              return;
            I(), e();
          }), T.addEventListener("toggle", function(n) {
            var r = n.newState === "open";
            if (_.setAttribute("aria-expanded", r ? "true" : "false"), t.body.classList.toggle("pages-popover-open", r), r) {
              var i = T.querySelector('[aria-current="page"]');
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
          }), _.hidden = !1, _.setAttribute("aria-expanded", "false"), t.body.appendChild(T), t.body.classList.add("pages-popover-ready");
        }
      }
    }
    var te = t.getElementById("source"), ce = t.getElementById("changes"), de = t.querySelector("[data-airplan-all-changes]"), F = t.getElementById("toc"), k = null, b = null, Ae = window.matchMedia("(max-width: 78rem)");
    I = function() {
      if (b && b.open)
        b.close();
    };
    function j() {
      if (!F || !k || !b)
        return;
      var e = Ae.matches && !u.hidden && !b.open && !we();
      if (k.classList.toggle("is-visible", e), k.tabIndex = e ? 0 : -1, k.setAttribute("aria-hidden", e ? "false" : "true"), b.open && (!Ae.matches || u.hidden))
        I();
    }
    function Re(e) {
      if (re(!1), I(), u.hidden = e !== "rendered", te)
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
      if (re(!1), I(), t.body.classList.toggle("all-changes-active", e), de)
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
          }), ne.addEventListener("click", I), b.addEventListener("click", function(r) {
            if (r.target === b)
              I();
          }), b.addEventListener("keydown", function(r) {
            if (r.key === "Escape")
              r.preventDefault(), I();
          }), b.addEventListener("close", function() {
            if (t.body.classList.remove("toc-dialog-open"), j(), k.classList.contains("is-visible"))
              setTimeout(function() {
                k.focus();
              }, 50);
          }), oe.querySelectorAll("a").forEach(function(r) {
            r.addEventListener("click", I);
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
