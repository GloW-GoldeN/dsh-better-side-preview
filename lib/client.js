/* dsh-turn-questions — client half (v2, pure client plugin, 0.3.x slot API)
 *
 * 在左侧轮次导轨旁挂一块「提问清单」面板：一屏十条、只显示用户提问、顶部搜索、玻璃底、
 * 指针方向光、放大镜指针（搜索框内变 I 形）。
 * 数据：Chat 快照的 navigation.items()（已加载轮次）+ turnOutline 投影（全部轮次）。
 * 跳转：驱动官方导轨（滚动其滚动容器到目标索引再点那一格），官方负责分页加载与定位。
 */
window.__ModuleLoader__.load({
  id: "dsh-turn-questions",
  factory: function (require) {
    var React = require("react");
    var h = React.createElement;
    var useState = React.useState;
    var useEffect = React.useEffect;
    var useRef = React.useRef;
    var useMemo = React.useMemo;
    var useCallback = React.useCallback;

    var PANEL_H = 435;
    var ROW_PX = 36;
    var ROW_GAP = 3;
    var TURN_SPACING_PX = 10;
    var RAIL_INSET_PX = 6;

    var CSS = [
      // ---- panel ----
      ".tq2-panel,.tq2-panel *{cursor:none !important}",
      ".tq2-lightbox{position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;border-radius:14px;pointer-events:none;z-index:9001}",
      ".tq2-glow{position:absolute;inset:0;pointer-events:none;opacity:1;",
      "backdrop-filter:brightness(1.55) saturate(1.15);-webkit-backdrop-filter:brightness(1.55) saturate(1.15);",
      "background:radial-gradient(circle 420px at var(--tq-gx,50%) var(--tq-gy,50%),rgba(255,255,255,.075) 0%,rgba(255,255,255,.035) 40%,transparent 72%);",
      "mask-image:radial-gradient(circle 480px at var(--tq-gx,50%) var(--tq-gy,50%),rgba(0,0,0,.95) 0%,rgba(0,0,0,.62) 32%,rgba(0,0,0,.3) 58%,rgba(0,0,0,.1) 80%,transparent 100%);",
      "-webkit-mask-image:radial-gradient(circle 480px at var(--tq-gx,50%) var(--tq-gy,50%),rgba(0,0,0,.95) 0%,rgba(0,0,0,.62) 32%,rgba(0,0,0,.3) 58%,rgba(0,0,0,.1) 80%,transparent 100%)}",
      ".tq2-shade{position:absolute;inset:0;pointer-events:none;",
      "background:radial-gradient(circle 560px at var(--tq-gx,50%) var(--tq-gy,50%),transparent 0%,transparent 42%,rgba(0,0,0,.20) 82%,rgba(0,0,0,.30) 100%)}",
      ".tq2-cursor{position:fixed;left:0;top:0;width:28px;height:28px;margin:-8px 0 0 -8px;pointer-events:none;opacity:0;z-index:9002;transform-origin:8px 8px;",
      "transition:opacity .12s ease,transform .14s cubic-bezier(.2,.8,.2,1)}",
      ".tq2-cursor:before{content:\"\";position:absolute;left:0;top:0;width:16px;height:16px;border-radius:50%;",
      "border:1.8px solid color-mix(in srgb,var(--dsw-alias-label-primary) 80%,transparent);",
      "background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 12%,transparent);",
      "box-shadow:0 0 10px 1px color-mix(in srgb,var(--dsw-alias-state-business-primary) 40%,transparent)}",
      ".tq2-cursor:after{content:\"\";position:absolute;left:14px;top:14px;width:10px;height:2px;border-radius:2px;",
      "background:color-mix(in srgb,var(--dsw-alias-label-primary) 80%,transparent);transform:rotate(45deg);transform-origin:left center}",
      ".tq2-panel:has(.tq2-row:hover) .tq2-cursor{transform:scale(1.12)}",
      ".tq2-cursor[data-beam]{transform:translateY(-6px) scale(.92)}",
      ".tq2-cursor[data-beam]:before{left:13px;top:3px;width:2px;height:22px;border:0;border-radius:1px;",
      "background:var(--dsw-alias-label-primary);box-shadow:0 0 6px color-mix(in srgb,var(--dsw-alias-label-primary) 35%,transparent)}",
      ".tq2-cursor[data-beam]:after{left:8px;top:3px;width:12px;height:2px;border-radius:1px;transform:none;",
      "background:var(--dsw-alias-label-primary);box-shadow:0 20px 0 0 var(--dsw-alias-label-primary)}",
      ".tq2-panel{position:fixed;pointer-events:auto;z-index:9000;display:flex;box-sizing:border-box;flex-direction:column;",
      "width:min(460px,calc(100vw - 120px));height:min(calc(100vh - 180px),435px);max-height:min(calc(100vh - 180px),435px);",
      "padding:5px;border:1px solid color-mix(in srgb,var(--dsw-alias-border-l2) 70%,transparent);border-radius:14px;",
      "color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-specific-menu,#303136a3) 28%,transparent);",
      "backdrop-filter:blur(10px) saturate(140%) brightness(1.06);-webkit-backdrop-filter:blur(10px) saturate(140%) brightness(1.06);",
      "box-shadow:var(--dsw-elevation-prominent),inset 0 1px 0 color-mix(in srgb,#fff 12%,transparent)}",
      ".tq2-search{flex:0 0 auto;width:100%;box-sizing:border-box;height:32px;margin:0 0 6px;padding:0 10px;",
      "border:1px solid color-mix(in srgb,var(--dsw-alias-border-l2) 80%,transparent);border-radius:8px;outline:none;",
      "color:var(--dsw-alias-label-primary);background:color-mix(in srgb,#fff 6%,transparent);font:13px/16px var(--dsw-font-family)}",
      ".tq2-search::placeholder{color:var(--dsw-alias-label-caption)}",
      ".tq2-search:focus{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 60%,transparent)}",
      ".tq2-empty{padding:14px 10px;color:var(--dsw-alias-label-caption);font:13px/18px var(--dsw-font-family)}",
      ".tq2-list{display:flex;flex:1 1 auto;min-height:0;flex-direction:column;gap:3px;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}",
      ".tq2-row{display:block;flex:0 0 auto;box-sizing:border-box;width:100%;height:36px;min-height:36px;margin:0;",
      "padding:7px 10px;overflow:hidden;border:0;border-radius:8px;color:var(--dsw-alias-label-secondary);background:transparent;",
      "font:15px/22px var(--dsw-font-family);text-align:left}",
      ".tq2-rowText{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".tq2-row:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}",
      ".tq2-row:focus-visible{outline:none;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover);box-shadow:inset 2px 0 0 var(--dsw-alias-state-business-primary)}",
      // 隐藏官方悬停卡片（只在我们接管的那根导轨上）
      "nav[data-tq-rail] [role=\"tooltip\"]{display:none !important}",
    ].join("");

    var STYLE_ID = "dsh-turn-questions-css";
    function injectStyle() {
      var el = document.getElementById(STYLE_ID);
      if (el) { el.textContent = CSS; return; }
      el = document.createElement("style");
      el.id = STYLE_ID;
      el.textContent = CSS;
      document.head.appendChild(el);
    }

    // ------------------------------------------------------------ store
    function createStore(initial) {
      var value = initial;
      var listeners = new Set();
      return {
        getSnapshot: function () { return value; },
        subscribe: function (listener) {
          listeners.add(listener);
          return function () { listeners.delete(listener); };
        },
        set: function (next) {
          value = next;
          listeners.forEach(function (l) { try { l(); } catch (e) { /* ignore */ } });
        },
      };
    }

    // ------------------------------------------------------------ data
    function outlineEntries(outline) {
      if (!Array.isArray(outline)) return [];
      return outline.filter(function (e) {
        return e && typeof e === "object" && typeof e.turn === "number" && Number.isSafeInteger(e.turn);
      });
    }

    function mergeItems(loaded, outline) {
      var byTurn = new Map();
      outlineEntries(outline).forEach(function (entry) {
        byTurn.set(entry.turn, {
          turn: entry.turn,
          prompt: typeof entry.prompt === "string" ? entry.prompt : "",
          response: typeof entry.response === "string" ? entry.response : "",
          seq: entry.seq,
        });
      });
      (loaded || []).forEach(function (item) {
        if (!item || typeof item.turn !== "number") return;
        var prev = byTurn.get(item.turn);
        byTurn.set(item.turn, {
          turn: item.turn,
          prompt: item.prompt ? item.prompt : (prev ? prev.prompt : ""),
          response: item.response ? item.response : (prev ? prev.response : ""),
          seq: prev ? prev.seq : undefined,
          anchorKey: item.anchorKey,
        });
      });
      var out = Array.from(byTurn.values());
      out.sort(function (a, b) { return a.turn - b.turn; });
      return out;
    }

    // ------------------------------------------------------------ dom helpers
    function findContent(sessionId) {
      if (sessionId) {
        var exact = document.querySelector('[data-conversation-content][data-conversation-session="' + cssEscape(sessionId) + '"]');
        if (exact) return exact;
      }
      var all = document.querySelectorAll('[data-conversation-content][data-conversation-session]');
      var main = null;
      for (var i = 0; i < all.length; i += 1) {
        var el = all[i];
        if (el.getAttribute("data-conversation-variant") === "main") return el;
        if (main === null) main = el;
      }
      return main;
    }

    function cssEscape(value) {
      if (typeof CSS !== "undefined" && CSS.escape) return CSS.escape(value);
      return String(value).replace(/["\\]/g, "\\$&");
    }

    function findRail(sessionId) {
      var content = findContent(sessionId);
      if (!content) return null;
      var btn = content.querySelector("button[data-index]");
      return btn ? btn.closest("nav") : null;
    }

    function currentSessionId() {
      var content = findContent(null);
      return content ? content.getAttribute("data-conversation-session") : null;
    }

    // ------------------------------------------------------------ component
    function Panel(props) {
      var useTq = props.useTq;
      var jump = props.jump;
      var state = useTq(function (s) { return s; });

      var openState = useState(false);
      var open = openState[0], setOpen = openState[1];
      var queryState = useState("");
      var query = queryState[0], setQuery = queryState[1];
      var posState = useState({ left: 80, top: 120 });
      var pos = posState[0], setPos = posState[1];
      var panelRef = useRef(null);
      var lightboxRef = useRef(null);
      var glowRef = useRef(null);
      var cursorRef = useRef(null);
      var searchRef = useRef(null);
      var closeTimer = useRef(null);
      var navRef = useRef(null);
      var insidePanel = useRef(false);
      var insideNav = useRef(false);

      var items = state.items || [];

      var asked = useMemo(function () {
        return items.filter(function (item) { return String(item.prompt || "").trim() !== ""; });
      }, [items]);

      var shown = useMemo(function () {
        var q = query.trim().toLowerCase();
        if (q === "") return asked;
        return asked.filter(function (item) { return String(item.prompt || "").toLowerCase().indexOf(q) !== -1; });
      }, [asked, query]);

      var cancelClose = useCallback(function () {
        if (closeTimer.current !== null) {
          clearTimeout(closeTimer.current);
          closeTimer.current = null;
        }
      }, []);

      var place = useCallback(function () {
        var nav = navRef.current;
        if (!nav) return;
        var rect = nav.getBoundingClientRect();
        var top = rect.top + rect.height / 2 - PANEL_H / 2;
        top = Math.max(8, Math.min(window.innerHeight - PANEL_H - 8, top));
        var left = rect.right + 10;
        var maxLeft = window.innerWidth - 460 - 12;
        if (left > maxLeft) left = Math.max(12, maxLeft);
        setPos({ left: left, top: top });
      }, []);

      var scheduleClose = useCallback(function () {
        cancelClose();
        closeTimer.current = setTimeout(function () {
          closeTimer.current = null;
          if (insidePanel.current || insideNav.current) return;
          setOpen(false);
        }, 240);
      }, [cancelClose]);

      var openNow = useCallback(function () {
        cancelClose();
        place();
        setOpen(true);
      }, [cancelClose, place]);

      // attach to the official rail (it may render after we mount -> keep looking)
      useEffect(function () {
        var attached = null;
        var onEnter = function () { insideNav.current = true; openNow(); };
        var onLeave = function () { insideNav.current = false; scheduleClose(); };
        var detach = function () {
          if (!attached) return;
          attached.removeEventListener("pointerenter", onEnter);
          attached.removeEventListener("pointerleave", onLeave);
          attached.removeAttribute("data-tq-rail");
          if (navRef.current === attached) navRef.current = null;
          attached = null;
        };
        var look = function () {
          var nav = findRail(state.sessionId);
          if (nav === attached) return;
          detach();
          if (!nav) return;
          attached = nav;
          navRef.current = nav;
          nav.setAttribute("data-tq-rail", "1");
          nav.addEventListener("pointerenter", onEnter);
          nav.addEventListener("pointerleave", onLeave);
        };
        look();
        var timer = setInterval(look, 400);
        return function () {
          clearInterval(timer);
          detach();
        };
      }, [state.sessionId, openNow, scheduleClose]);

      // keep position while open (scroll/resize)
      useEffect(function () {
        if (!open) return;
        place();
        var on = function () { place(); };
        window.addEventListener("resize", on);
        window.addEventListener("scroll", on, true);
        var timer = setInterval(place, 400);
        return function () {
          window.removeEventListener("resize", on);
          window.removeEventListener("scroll", on, true);
          clearInterval(timer);
        };
      }, [open, place]);

      // sync lightbox to the panel rect (and spotlight vars)
      useEffect(function () {
        if (!open) return;
        var sync = function () {
          var panel = panelRef.current;
          var box = lightboxRef.current;
          if (!panel || !box) return;
          var r = panel.getBoundingClientRect();
          box.style.left = r.left + "px";
          box.style.top = r.top + "px";
          box.style.width = r.width + "px";
          box.style.height = r.height + "px";
        };
        sync();
        var timer = setInterval(sync, 300);
        return function () { clearInterval(timer); };
      }, [open, pos]);

      // Esc / Ctrl+F
      useEffect(function () {
        var onKey = function (e) {
          if (e.key === "Escape" && open) {
            setOpen(false);
          } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && String(e.key).toLowerCase() === "f") {
            var nav = navRef.current || findRail(state.sessionId);
            if (!nav) return;
            navRef.current = nav;
            e.preventDefault();
            cancelClose();
            place();
            setOpen(true);
            setTimeout(function () { if (searchRef.current) searchRef.current.focus(); }, 30);
          }
        };
        document.addEventListener("keydown", onKey, true);
        return function () { document.removeEventListener("keydown", onKey, true); };
      }, [open, state.sessionId, cancelClose, place]);

      useEffect(function () { return function () { cancelClose(); }; }, [cancelClose]);

      var aim = function (e) {
        var c = cursorRef.current;
        var box = lightboxRef.current;
        if (c) {
          c.style.left = e.clientX + "px";
          c.style.top = e.clientY + "px";
          c.style.opacity = "1";
        }
        if (box && glowRef.current) {
          var r = box.getBoundingClientRect();
          box.style.setProperty("--tq-gx", (e.clientX - r.left) + "px");
          box.style.setProperty("--tq-gy", (e.clientY - r.top) + "px");
        }
      };

      if (!open) return null;

      var rows = shown.map(function (item) {
        return h(
          "button",
          {
            key: item.turn,
            type: "button",
            className: "tq2-row",
            onClick: function () {
              setOpen(false);
              setQuery("");
              if (jump) jump(state.sessionId, item.turn);
            },
          },
          h("span", { className: "tq2-rowText" }, item.prompt)
        );
      });

      if (shown.length === 0) {
        rows = [h("div", { key: "empty", className: "tq2-empty" }, asked.length === 0 ? "还没有提问" : "没有匹配的提问")];
      }

      return h(
        React.Fragment,
        null,
        h(
          "div",
          {
            className: "tq2-panel",
            ref: panelRef,
            style: { left: pos.left + "px", top: pos.top + "px" },
            onPointerMove: function (e) { insidePanel.current = true; aim(e); },
            onPointerEnter: function () { insidePanel.current = true; cancelClose(); },
            onPointerLeave: function () { insidePanel.current = false; scheduleClose(); },
          },
          h("input", {
            ref: searchRef,
            type: "text",
            className: "tq2-search",
            placeholder: "搜索你问过的话…",
            value: query,
            autoComplete: "off",
            spellCheck: false,
            onChange: function (e) { setQuery(e.target.value); },
            onPointerEnter: function () { if (cursorRef.current) cursorRef.current.setAttribute("data-beam", "1"); },
            onPointerLeave: function () { if (cursorRef.current) cursorRef.current.removeAttribute("data-beam"); },
            onKeyDown: function (e) {
              if (e.key === "Escape") { setQuery(""); e.currentTarget.blur(); }
              else if (e.key === "Enter" && shown.length > 0) {
                var first = shown[0];
                setOpen(false);
                setQuery("");
                if (jump) jump(state.sessionId, first.turn);
              }
            },
          }),
          h("div", { className: "tq2-list" }, rows)
        ),
        h(
          "div",
          { className: "tq2-lightbox", ref: lightboxRef },
          h("div", { className: "tq2-glow", ref: glowRef }),
          h("div", { className: "tq2-shade" })
        ),
        h("div", { className: "tq2-cursor", ref: cursorRef })
      );
    }

    // ------------------------------------------------------------ apply
    function apply(ctx) {
      injectStyle();
      var slots = ctx.get ? ctx.get("slots") : ctx.slots;
      var sessions = ctx.get ? ctx.get("sessions") : ctx.sessions;
      var uiConversation = ctx.get ? ctx.get("uiConversation") : ctx.uiConversation;
      if (!slots || typeof slots.inject !== "function" || !sessions || !uiConversation) return;

      var store = createStore({ sessionId: null, items: [] });
      var wired = null; // { sessionId, chatTarget, outlineFace, offChat, offOutline }
      var timer = null;

      function unwire() {
        if (!wired) return;
        try { if (typeof wired.offChat === "function") wired.offChat(); } catch (e) { /* ignore */ }
        try { if (typeof wired.offOutline === "function") wired.offOutline(); } catch (e) { /* ignore */ }
        wired = null;
      }

      function publish(sessionId, chatTarget, outlineFace) {
        var snapshot = null;
        try { snapshot = chatTarget.getSnapshot(); } catch (e) { snapshot = null; }
        var loaded = snapshot && snapshot.navigation && typeof snapshot.navigation.items === "function"
          ? snapshot.navigation.items()
          : [];
        var outline = [];
        try { outline = outlineFace ? outlineFace.getSnapshot() : []; } catch (e) { outline = []; }
        store.set({ sessionId: sessionId, items: mergeItems(loaded, outline) });
      }

      function wire() {
        var sessionId = currentSessionId();
        if (!sessionId) {
          if (wired) { unwire(); store.set({ sessionId: null, items: [] }); }
          return;
        }
        if (wired && wired.sessionId === sessionId) return;
        unwire();
        try {
          var binding = sessions.binding(sessionId);
          if (!binding) return;
          var target = uiConversation.binding(binding).target("chat");
          var outlineFace = binding.session.projections.faceOf("turnOutline");
          var refresh = function () { publish(sessionId, target, outlineFace); };
          var offChat = target.subscribe(refresh);
          var offOutline = outlineFace && typeof outlineFace.subscribe === "function" ? outlineFace.subscribe(refresh) : null;
          wired = { sessionId: sessionId, chatTarget: target, outlineFace: outlineFace, offChat: offChat, offOutline: offOutline };
          refresh();
        } catch (e) {
          /* fail-open：数据拿不到就什么都不显示 */
          wired = null;
        }
      }

      // jump: drive the native rail (handles history paging + landing)
      function jump(sessionId, turn) {
        var nav = findRail(sessionId);
        if (!nav) return;
        var content = findContent(sessionId);
        var mark = content ? content.querySelector("button[data-index]") : null;
        if (!mark) return;
        // index in the rail's own item list (same merge order)
        var items = store.getSnapshot().items || [];
        var index = -1;
        for (var i = 0; i < items.length; i += 1) {
          if (items[i].turn === turn) { index = i; break; }
        }
        if (index < 0) return;
        var scroller = nav.firstElementChild;
        if (!scroller) return;
        var top = index * TURN_SPACING_PX + RAIL_INSET_PX - (scroller.clientHeight || 0) / 2 + 5;
        scroller.scrollTop = Math.max(0, top);
        var tries = 0;
        var clickTarget = function () {
          tries += 1;
          var btn = nav.querySelector('button[data-index="' + index + '"]');
          if (btn) { btn.click(); return; }
          if (tries < 6) requestAnimationFrame(clickTarget);
        };
        requestAnimationFrame(function () { requestAnimationFrame(clickTarget); });
      }

      var disposeOverlay = slots.inject("shell.overlay", function () {
        return slots.register(
          {
            name: "shell.overlay",
            id: "turn-questions",
            inject: function () {
              return { hooks: { tq: store }, jump: jump };
            },
          },
          Panel
        );
      });

      wire();
      timer = setInterval(wire, 500);

      return function () {
        if (timer !== null) clearInterval(timer);
        unwire();
        if (typeof disposeOverlay === "function") disposeOverlay();
      };
    }

    return { name: "dsh-turn-questions", inject: ["slots", "sessions", "uiConversation"], apply: apply };
  },
});
