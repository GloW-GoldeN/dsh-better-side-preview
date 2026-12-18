/* dsh-turn-questions — client half (v2.1, pure client plugin, 0.3.x slot API)
 *
 * 在左侧轮次导轨旁挂一块「提问清单」面板：一屏十条、只显示用户提问、顶部搜索、
 * iOS 式毛玻璃、指针方向光、放大镜指针（搜索框内变 I 形）。
 * v2.1：重毛玻璃 + 弹出/收起动画、滑动选中条、命中高亮、当前轮/生成中标记、
 *       打开时自动滚到当前轮、↑↓ 选择、条数显示与清空按钮、跳转后目标轮闪一下。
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
    var ROW_STEP = ROW_PX + ROW_GAP;
    var TURN_SPACING_PX = 10;
    var RAIL_INSET_PX = 6;
    var CLOSE_ANIM_MS = 150;

    var ACCENT = "var(--dsw-alias-state-business-primary)";
    var INK = "var(--dsw-alias-label-primary)";
    function ink(pct) { return "color-mix(in srgb," + INK + " " + pct + "%,transparent)"; }
    function accent(pct) { return "color-mix(in srgb," + ACCENT + " " + pct + "%,transparent)"; }
    var SPRING = "cubic-bezier(.32,.72,0,1)";

    var CSS_TEXT = [
      // ---- panel：iOS 式重毛玻璃 ----
      ".tq2-panel,.tq2-panel *{cursor:none !important}",
      ".tq2-panel{position:fixed;pointer-events:auto;z-index:9000;display:flex;box-sizing:border-box;flex-direction:column;isolation:isolate;",
      "width:min(460px,calc(100vw - 120px));height:min(calc(100vh - 180px),435px);max-height:min(calc(100vh - 180px),435px);",
      "padding:5px;border-radius:16px;color:" + INK + ";",
      "border:1px solid " + ink(11) + ";",
      // 顶部一层很淡的高光 + 带透明度的菜单底色
      "background:linear-gradient(180deg," + ink(6) + " 0%,transparent 42%),color-mix(in srgb,var(--dsw-specific-menu,#303136a3) 84%,transparent);",
      "backdrop-filter:blur(28px) saturate(180%);-webkit-backdrop-filter:blur(28px) saturate(180%);",
      "box-shadow:inset 0 1px 0 color-mix(in srgb,#fff 9%,transparent),0 0 0 .5px rgba(0,0,0,.32),0 30px 70px -20px rgba(0,0,0,.6),0 10px 24px -10px rgba(0,0,0,.35);",
      "transform-origin:0 50%;animation:tq2-in .28s " + SPRING + " both}",
      ".tq2-panel[data-state=closed]{animation:tq2-out .15s ease-in both;pointer-events:none}",
      "@keyframes tq2-in{from{opacity:0;transform:translateX(-8px) scale(.965)}to{opacity:1;transform:none}}",
      "@keyframes tq2-out{from{opacity:1;transform:none}to{opacity:0;transform:translateX(-4px) scale(.985)}}",
      "@keyframes tq2-fade-in{from{opacity:0}to{opacity:1}}",
      "@keyframes tq2-fade-out{from{opacity:1}to{opacity:0}}",

      // ---- 方向光 ----
      ".tq2-lightbox{position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;border-radius:16px;pointer-events:none;z-index:9001;animation:tq2-fade-in .28s ease both}",
      ".tq2-lightbox[data-state=closed]{animation:tq2-fade-out .15s ease-in both}",
      ".tq2-glow{position:absolute;inset:0;pointer-events:none;opacity:1;",
      "backdrop-filter:brightness(1.35) saturate(1.1);-webkit-backdrop-filter:brightness(1.35) saturate(1.1);",
      "background:radial-gradient(circle 420px at var(--tq-gx,50%) var(--tq-gy,50%),rgba(255,255,255,.06) 0%,rgba(255,255,255,.025) 40%,transparent 72%);",
      "mask-image:radial-gradient(circle 420px at var(--tq-gx,50%) var(--tq-gy,50%),rgba(0,0,0,.9) 0%,rgba(0,0,0,.55) 32%,rgba(0,0,0,.25) 58%,rgba(0,0,0,.08) 80%,transparent 100%);",
      "-webkit-mask-image:radial-gradient(circle 420px at var(--tq-gx,50%) var(--tq-gy,50%),rgba(0,0,0,.9) 0%,rgba(0,0,0,.55) 32%,rgba(0,0,0,.25) 58%,rgba(0,0,0,.08) 80%,transparent 100%)}",
      ".tq2-shade{position:absolute;inset:0;pointer-events:none;",
      "background:radial-gradient(circle 560px at var(--tq-gx,50%) var(--tq-gy,50%),transparent 0%,transparent 45%,rgba(0,0,0,.14) 82%,rgba(0,0,0,.22) 100%)}",

      // ---- 放大镜指针 ----
      ".tq2-cursor{position:fixed;left:0;top:0;width:28px;height:28px;margin:-8px 0 0 -8px;pointer-events:none;opacity:0;z-index:9002;transform-origin:8px 8px;",
      "transition:opacity .12s ease,transform .14s cubic-bezier(.2,.8,.2,1)}",
      ".tq2-cursor[data-state=closed]{opacity:0 !important}",
      ".tq2-cursor:before{content:\"\";position:absolute;left:0;top:0;width:16px;height:16px;border-radius:50%;",
      "border:1.8px solid " + ink(80) + ";background:" + accent(12) + ";box-shadow:0 0 10px 1px " + accent(40) + "}",
      ".tq2-cursor:after{content:\"\";position:absolute;left:14px;top:14px;width:10px;height:2px;border-radius:2px;",
      "background:" + ink(80) + ";transform:rotate(45deg);transform-origin:left center}",
      ".tq2-panel:has(.tq2-row:hover) ~ .tq2-cursor{transform:scale(1.12)}",
      ".tq2-cursor[data-beam]{transform:translateY(-6px) scale(.92)}",
      ".tq2-cursor[data-beam]:before{left:13px;top:3px;width:2px;height:22px;border:0;border-radius:1px;",
      "background:" + INK + ";box-shadow:0 0 6px " + ink(35) + "}",
      ".tq2-cursor[data-beam]:after{left:8px;top:3px;width:12px;height:2px;border-radius:1px;transform:none;",
      "background:" + INK + ";box-shadow:0 20px 0 0 " + INK + "}",

      // ---- 搜索栏（iOS 填充式） ----
      ".tq2-searchWrap{position:relative;flex:0 0 auto;height:32px;margin:0 0 6px}",
      ".tq2-search{display:block;width:100%;height:32px;box-sizing:border-box;margin:0;padding:0 70px 0 32px;border:0;border-radius:10px;outline:none;",
      "color:" + INK + ";background:" + ink(8) + ";box-shadow:inset 0 0 0 1px " + ink(6) + ";font:13px/16px var(--dsw-font-family);",
      "transition:background .18s ease,box-shadow .18s ease}",
      ".tq2-search::placeholder{color:var(--dsw-alias-label-caption)}",
      ".tq2-search:focus{background:" + ink(10) + ";box-shadow:inset 0 0 0 1px " + accent(55) + ",0 0 0 3px " + accent(16) + "}",
      ".tq2-searchIcon{position:absolute;left:10px;top:8px;width:16px;height:16px;color:var(--dsw-alias-label-caption);pointer-events:none}",
      ".tq2-meta{position:absolute;right:8px;top:0;height:32px;display:flex;align-items:center;gap:7px;pointer-events:none;",
      "color:var(--dsw-alias-label-caption);font:11px/1 var(--dsw-font-family);font-variant-numeric:tabular-nums}",
      ".tq2-clear{pointer-events:auto;display:grid;place-items:center;width:16px;height:16px;margin:0;padding:0;border:0;border-radius:50%;",
      "color:rgba(0,0,0,.6);background:color-mix(in srgb,var(--dsw-alias-label-caption) 85%,transparent);transition:transform .15s ease,background .15s ease}",
      ".tq2-clear:hover{transform:scale(1.1);background:" + ink(70) + "}",

      // ---- 列表 ----
      ".tq2-list{position:relative;display:flex;flex:1 1 auto;min-height:0;flex-direction:column;gap:" + ROW_GAP + "px;overflow-y:auto;overscroll-behavior:contain;",
      "scrollbar-width:thin;scrollbar-color:" + ink(18) + " transparent}",
      // 只有在还能往上/往下滚时才做边缘淡出（iOS 滚动边缘）
      ".tq2-list[data-fade=top]{mask-image:linear-gradient(to bottom,transparent 0,#000 18px);-webkit-mask-image:linear-gradient(to bottom,transparent 0,#000 18px)}",
      ".tq2-list[data-fade=bottom]{mask-image:linear-gradient(to top,transparent 0,#000 22px);-webkit-mask-image:linear-gradient(to top,transparent 0,#000 22px)}",
      ".tq2-list[data-fade=both]{mask-image:linear-gradient(to bottom,transparent 0,#000 18px,#000 calc(100% - 22px),transparent 100%);",
      "-webkit-mask-image:linear-gradient(to bottom,transparent 0,#000 18px,#000 calc(100% - 22px),transparent 100%)}",
      // 滑动选中条
      ".tq2-pill{position:absolute;left:0;right:0;top:0;height:" + ROW_PX + "px;border-radius:10px;pointer-events:none;z-index:0;",
      "background:" + ink(10) + ";box-shadow:inset 0 0 0 1px " + ink(7) + ",inset 0 1px 0 color-mix(in srgb,#fff 6%,transparent);",
      "transition:transform .3s " + SPRING + ",opacity .15s ease;will-change:transform}",
      ".tq2-row{position:relative;z-index:1;display:flex;align-items:center;gap:8px;flex:0 0 auto;box-sizing:border-box;width:100%;height:" + ROW_PX + "px;min-height:" + ROW_PX + "px;",
      "margin:0;padding:7px 10px;overflow:hidden;border:0;border-radius:10px;color:var(--dsw-alias-label-secondary);background:transparent;",
      "font:15px/22px var(--dsw-font-family);text-align:left;transition:color .15s ease}",
      ".tq2-row[data-sel],.tq2-row[data-current]{color:" + INK + "}",
      ".tq2-row:focus-visible{outline:none;box-shadow:inset 2px 0 0 " + ACCENT + "}",
      ".tq2-dot{flex:0 0 6px;width:6px;height:6px;border-radius:50%;background:transparent;transition:background .2s ease,box-shadow .2s ease}",
      ".tq2-row[data-current] .tq2-dot{background:" + ACCENT + ";box-shadow:0 0 0 3px " + accent(18) + ",0 0 8px " + accent(60) + "}",
      ".tq2-row[data-busy] .tq2-dot{background:" + ACCENT + ";animation:tq2-pulse 1.2s ease-in-out infinite}",
      "@keyframes tq2-pulse{0%,100%{opacity:1;box-shadow:0 0 0 0 " + accent(45) + "}50%{opacity:.55;box-shadow:0 0 0 4px transparent}}",
      ".tq2-rowText{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".tq2-num{flex:0 0 auto;color:var(--dsw-alias-label-caption);font:11px/1 var(--dsw-font-family);font-variant-numeric:tabular-nums;opacity:.55;transition:opacity .15s ease}",
      ".tq2-row[data-sel] .tq2-num{opacity:1}",
      ".tq2-hit{color:" + INK + ";background:" + accent(26) + ";border-radius:3px;box-shadow:0 0 0 1px " + accent(22) + "}",
      ".tq2-empty{display:flex;flex:1 1 auto;flex-direction:column;align-items:center;justify-content:center;gap:8px;",
      "color:var(--dsw-alias-label-caption);font:13px/18px var(--dsw-font-family)}",
      ".tq2-empty svg{width:30px;height:30px;opacity:.45}",

      // ---- 跳转后目标轮闪一下 ----
      "[data-tq-flash]{border-radius:12px;animation:tq2-flash 1.6s cubic-bezier(.2,.8,.2,1)}",
      "@keyframes tq2-flash{0%{background-color:transparent}18%{background-color:" + accent(13) + "}100%{background-color:transparent}}",

      // 隐藏官方悬停卡片（只在我们接管的那根导轨上）
      "nav[data-tq-rail] [role=\"tooltip\"]{display:none !important}",

      "@media (prefers-reduced-motion:reduce){.tq2-panel,.tq2-lightbox,.tq2-pill,.tq2-row,.tq2-dot,[data-tq-flash]{animation:none !important;transition:none !important}}",
    ].join("");

    var STYLE_ID = "dsh-turn-questions-css";
    function injectStyle() {
      var el = document.getElementById(STYLE_ID);
      if (el) { el.textContent = CSS_TEXT; return; }
      el = document.createElement("style");
      el.id = STYLE_ID;
      el.textContent = CSS_TEXT;
      document.head.appendChild(el);
    }

    // ------------------------------------------------------------ icons
    function SearchIcon(props) {
      return h(
        "svg",
        { className: props.className, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", "aria-hidden": "true" },
        h("circle", { cx: 7, cy: 7, r: 4.8 }),
        h("line", { x1: 10.6, y1: 10.6, x2: 14, y2: 14 })
      );
    }
    function ClearIcon() {
      return h(
        "svg",
        { width: 8, height: 8, viewBox: "0 0 8 8", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", "aria-hidden": "true" },
        h("line", { x1: 1.5, y1: 1.5, x2: 6.5, y2: 6.5 }),
        h("line", { x1: 6.5, y1: 1.5, x2: 1.5, y2: 6.5 })
      );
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

    function oneLine(text) {
      return String(text || "").replace(/\s+/g, " ").trim();
    }

    // 把命中的片段包成 <mark>
    function highlight(text, query) {
      if (!query) return text;
      var lower = text.toLowerCase();
      var q = query.toLowerCase();
      var out = [];
      var i = 0;
      var key = 0;
      for (;;) {
        var j = lower.indexOf(q, i);
        if (j === -1) break;
        if (j > i) out.push(text.slice(i, j));
        out.push(h("mark", { key: key++, className: "tq2-hit" }, text.slice(j, j + q.length)));
        i = j + q.length;
      }
      if (i < text.length) out.push(text.slice(i));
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
      if (typeof window.CSS !== "undefined" && window.CSS.escape) return window.CSS.escape(value);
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

    // 当前轮 / 正在生成的轮：优先读官方导轨刻度的 aria-current / aria-busy，
    // 当前轮读不到（刻度被虚拟列表回收）时，按正文里 [data-chat-turn] 的可见位置估算。
    function readRailState(sessionId, items) {
      var res = { active: null, busy: null };
      var nav = findRail(sessionId);
      if (nav) {
        var a = nav.querySelector('button[data-index][aria-current="true"]');
        if (a) {
          var ai = Number(a.getAttribute("data-index"));
          if (items[ai]) res.active = items[ai].turn;
        }
        var b = nav.querySelector('button[data-index][aria-busy="true"]');
        if (b) {
          var bi = Number(b.getAttribute("data-index"));
          if (items[bi]) res.busy = items[bi].turn;
        }
      }
      if (res.active === null) {
        var content = findContent(sessionId);
        if (content) {
          var cr = content.getBoundingClientRect();
          var line = cr.top + cr.height * 0.3;
          var rows = content.querySelectorAll("[data-chat-turn]:not([hidden])");
          for (var i = 0; i < rows.length; i += 1) {
            var r = rows[i].getBoundingClientRect();
            if (r.height === 0) continue;
            if (r.top > line) break;
            var t = Number(rows[i].getAttribute("data-chat-turn"));
            if (Number.isSafeInteger(t)) res.active = t;
          }
        }
      }
      return res;
    }

    function updateFade(list) {
      if (!list) return;
      var top = list.scrollTop > 2;
      var bottom = list.scrollTop + list.clientHeight < list.scrollHeight - 2;
      var v = top && bottom ? "both" : top ? "top" : bottom ? "bottom" : "";
      if (list.getAttribute("data-fade") !== v) {
        if (v) list.setAttribute("data-fade", v);
        else list.removeAttribute("data-fade");
      }
    }

    // ------------------------------------------------------------ component
    function Panel(props) {
      var useTq = props.useTq;
      var jump = props.jump;
      var state = useTq(function (s) { return s; });

      var openState = useState(false);
      var open = openState[0], setOpen = openState[1];
      var mountedState = useState(false);
      var mounted = mountedState[0], setMounted = mountedState[1];
      var queryState = useState("");
      var query = queryState[0], setQuery = queryState[1];
      var posState = useState({ left: 80, top: 120 });
      var pos = posState[0], setPos = posState[1];
      var selState = useState(-1);
      var sel = selState[0], setSel = selState[1];
      var railState = useState({ active: null, busy: null });
      var rail = railState[0], setRail = railState[1];
      var panelRef = useRef(null);
      var listRef = useRef(null);
      var lightboxRef = useRef(null);
      var glowRef = useRef(null);
      var cursorRef = useRef(null);
      var searchRef = useRef(null);
      var closeTimer = useRef(null);
      var navRef = useRef(null);
      var insidePanel = useRef(false);
      var insideNav = useRef(false);
      var byKeyboard = useRef(false);

      var items = state.items || [];

      // 只保留有提问的轮次；n = 在官方导轨里的序号（从 1 开始）
      var asked = useMemo(function () {
        var out = [];
        items.forEach(function (item, index) {
          var text = oneLine(item.prompt);
          if (text !== "") out.push({ turn: item.turn, text: text, n: index + 1 });
        });
        return out;
      }, [items]);

      var q = query.trim();
      var shown = useMemo(function () {
        if (q === "") return asked;
        var ql = q.toLowerCase();
        return asked.filter(function (row) { return row.text.toLowerCase().indexOf(ql) !== -1; });
      }, [asked, q]);

      // 默认选中：没搜索时选当前轮（没有就选最新一条），搜索时选第一条
      var defaultSel = function (list, query0, active) {
        if (list.length === 0) return -1;
        if (query0 !== "") return 0;
        for (var i = 0; i < list.length; i += 1) if (list[i].turn === active) return i;
        return list.length - 1;
      };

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
        setPos(function (prev) { return prev.left === left && prev.top === top ? prev : { left: left, top: top }; });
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

      // 收起动画结束后再卸载
      useEffect(function () {
        if (open) { setMounted(true); return undefined; }
        if (!mounted) return undefined;
        var t = setTimeout(function () { setMounted(false); }, CLOSE_ANIM_MS);
        return function () { clearTimeout(t); };
      }, [open, mounted]);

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

      // keep position + rail state fresh while open
      useEffect(function () {
        if (!open) return undefined;
        place();
        var on = function () { place(); };
        var tick = function () {
          place();
          var next = readRailState(state.sessionId, items);
          setRail(function (prev) { return prev.active === next.active && prev.busy === next.busy ? prev : next; });
        };
        window.addEventListener("resize", on);
        window.addEventListener("scroll", on, true);
        var timer = setInterval(tick, 400);
        return function () {
          window.removeEventListener("resize", on);
          window.removeEventListener("scroll", on, true);
          clearInterval(timer);
        };
      }, [open, place, state.sessionId, items]);

      // 打开那一刻：读当前轮、选中它，并把它滚到列表中间
      useEffect(function () {
        if (!open) return;
        var next = readRailState(state.sessionId, items);
        setRail(next);
        var idx = defaultSel(shown, q, next.active);
        setSel(idx);
        requestAnimationFrame(function () {
          var list = listRef.current;
          if (!list) return;
          if (idx >= 0) list.scrollTop = Math.max(0, idx * ROW_STEP - (list.clientHeight - ROW_PX) / 2);
          updateFade(list);
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [open]);

      // 搜索词变化：重新选默认项并回到顶部
      useEffect(function () {
        if (!open) return;
        setSel(defaultSel(shown, q, rail.active));
        var list = listRef.current;
        if (list && q !== "") list.scrollTop = 0;
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [q]);

      // 键盘移动选中项时，让它保持在可见范围内
      useEffect(function () {
        if (!byKeyboard.current) return;
        byKeyboard.current = false;
        var list = listRef.current;
        if (!list || sel < 0) return;
        var top = sel * ROW_STEP;
        if (top < list.scrollTop) list.scrollTop = top;
        else if (top + ROW_PX > list.scrollTop + list.clientHeight) list.scrollTop = top + ROW_PX - list.clientHeight;
      }, [sel]);

      // 列表内容变了，边缘淡出也要重算
      useEffect(function () {
        if (!open) return;
        var id = requestAnimationFrame(function () { updateFade(listRef.current); });
        return function () { cancelAnimationFrame(id); };
      }, [open, shown]);

      // sync lightbox to the panel rect (and spotlight vars)
      useEffect(function () {
        if (!open) return undefined;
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
        // 弹出动画期间面板在缩放，多同步几帧
        var frames = 0;
        var raf = function () { sync(); if (++frames < 20) rafId = requestAnimationFrame(raf); };
        var rafId = requestAnimationFrame(raf);
        var timer = setInterval(sync, 300);
        return function () { clearInterval(timer); cancelAnimationFrame(rafId); };
      }, [open, pos]);

      // Esc / Ctrl+F
      useEffect(function () {
        var onKey = function (e) {
          if (e.key === "Escape" && open) {
            // 搜索框里有字时，Esc 只清空搜索（交给输入框自己处理），不关面板
            if (searchRef.current && e.target === searchRef.current && searchRef.current.value !== "") return;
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

      var go = function (row) {
        if (!row) return;
        setOpen(false);
        setQuery("");
        if (jump) jump(state.sessionId, row.turn);
      };

      if (!open && !mounted) return null;
      var phase = open ? "open" : "closed";

      var rows = shown.map(function (row, i) {
        return h(
          "button",
          {
            key: row.turn,
            type: "button",
            className: "tq2-row",
            "data-sel": i === sel ? "" : undefined,
            "data-current": row.turn === rail.active ? "" : undefined,
            "data-busy": row.turn === rail.busy ? "" : undefined,
            onPointerEnter: function () { setSel(i); },
            onClick: function () { go(row); },
          },
          h("span", { className: "tq2-dot" }),
          h("span", { className: "tq2-rowText" }, highlight(row.text, q)),
          h("span", { className: "tq2-num" }, "#" + row.n)
        );
      });

      var listChildren;
      if (shown.length === 0) {
        listChildren = [h(
          "div",
          { key: "empty", className: "tq2-empty" },
          h(SearchIcon, null),
          asked.length === 0 ? "还没有提问" : "没有匹配「" + q + "」的提问"
        )];
      } else {
        listChildren = [h("div", {
          key: "pill",
          className: "tq2-pill",
          style: { transform: "translateY(" + Math.max(0, sel) * ROW_STEP + "px)", opacity: sel >= 0 ? 1 : 0 },
        })].concat(rows);
      }

      var meta = [h("span", { key: "count" }, q !== "" ? shown.length + " / " + asked.length : asked.length + " 条")];
      if (query !== "") {
        meta.push(h(
          "button",
          {
            key: "clear",
            type: "button",
            className: "tq2-clear",
            "aria-label": "清空搜索",
            onClick: function () {
              setQuery("");
              if (searchRef.current) searchRef.current.focus();
            },
          },
          h(ClearIcon, null)
        ));
      }

      return h(
        React.Fragment,
        null,
        h(
          "div",
          {
            className: "tq2-panel",
            ref: panelRef,
            "data-state": phase,
            style: { left: pos.left + "px", top: pos.top + "px" },
            onPointerMove: function (e) { insidePanel.current = true; aim(e); },
            onPointerEnter: function () { insidePanel.current = true; cancelClose(); },
            onPointerLeave: function () { insidePanel.current = false; scheduleClose(); },
          },
          h(
            "div",
            { className: "tq2-searchWrap" },
            h(SearchIcon, { className: "tq2-searchIcon" }),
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
                if (e.nativeEvent && e.nativeEvent.isComposing) return; // 输入法选词中
                if (e.key === "Escape") {
                  if (query !== "") { e.stopPropagation(); setQuery(""); }
                  else e.currentTarget.blur();
                } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  if (shown.length === 0) return;
                  byKeyboard.current = true;
                  var step = e.key === "ArrowDown" ? 1 : -1;
                  setSel(function (prev) {
                    var base = prev < 0 ? (step > 0 ? -1 : shown.length) : prev;
                    return Math.max(0, Math.min(shown.length - 1, base + step));
                  });
                } else if (e.key === "Enter") {
                  go(shown[sel] || shown[0]);
                }
              },
            }),
            h("div", { className: "tq2-meta" }, meta)
          ),
          h(
            "div",
            {
              className: "tq2-list",
              ref: listRef,
              onScroll: function (e) { updateFade(e.currentTarget); },
            },
            listChildren
          )
        ),
        h(
          "div",
          { className: "tq2-lightbox", ref: lightboxRef, "data-state": phase },
          h("div", { className: "tq2-glow", ref: glowRef }),
          h("div", { className: "tq2-shade" })
        ),
        h("div", { className: "tq2-cursor", ref: cursorRef, "data-state": phase })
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

      // 跳转落地后，等目标轮停稳（连续几帧位置不变），给它闪一下
      function flashTurn(sessionId, turn) {
        var tries = 0;
        var lastTop = null;
        var stable = 0;
        var tick = function () {
          tries += 1;
          var content = findContent(sessionId);
          var row = content ? content.querySelector('[data-chat-turn="' + turn + '"]') : null;
          if (row) {
            var top = row.getBoundingClientRect().top;
            stable = lastTop !== null && Math.abs(top - lastTop) < 1 ? stable + 1 : 0;
            lastTop = top;
            if (stable >= 2) {
              row.removeAttribute("data-tq-flash");
              void row.offsetWidth; // 重新触发动画
              row.setAttribute("data-tq-flash", "");
              setTimeout(function () { row.removeAttribute("data-tq-flash"); }, 1700);
              return;
            }
          }
          if (tries < 40) setTimeout(tick, 80);
        };
        setTimeout(tick, 120);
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
          if (btn) { btn.click(); flashTurn(sessionId, turn); return; }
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
