# dsh-better-side-preview 设计与实现说明（v2.0.0，DSH 0.3.x）

> 给想读代码的 AI/人：主代码只有一个文件 —— [`lib/client.js`](../lib/client.js)（513 行，纯 JS，无构建步骤）。
> 本文按「为什么这么设计 → 数据从哪来 → 界面怎么做 → 跳转怎么做 → 已知限制」说明。

## 1. 背景：为什么 0.3.x 要重写

- DSH 0.3.x 把轮次导轨挪到了**左侧**（`.SNx2jG_frame{ position:absolute; left:12px }`），悬停预览卡片朝正文方向（右）弹出。
- 整个 DSH 打包进了 `resources/app.asar`（桌面版），0.2.x 那种「用 python 改 `resources/app/.../client.js`」的补丁方式成本变高、升级即丢。
- 0.3.x 的客户端已完整支持**插件 slot**：别的插件（官方会话面板就是）可以直接往 Chat 视图里挂组件。于是 2.0 版改成**纯客户端插件**，不读写 DSH 任何文件。

0.2.x（未打包版）用的 `patch.py` / `rules.json` 仍保留，仅作旧环境备用。

## 2. 关键结论（每一步是为什么）

| 需求 | 走的做法 | 为什么不走别的 |
|---|---|---|
| 面板贴在左侧导轨旁 | 挂到 `shell.overlay`（根级 list slot），用 `position: fixed` 并按导轨的 `getBoundingClientRect()` 定位 | `conversation.chat.aside`（会话级 single slot）已被官方「会话面板」占着，同优先级再注册会抛 `single slot "conversation.chat.aside" already has a registration`；降优先级会顶掉官方面板 |
| 拿到每一轮的提问 | `useChat` 同源的快照：`chatTarget.getSnapshot().navigation.items()`（已加载轮次）+ `binding.session.projections.faceOf('turnOutline')`（全量轮次大纲） | `turnOutline` 只有宿主投影，客户端公开读法就是 session 的 projection face；两者合并后未加载的历史也能列出来 |
| 点一行跳到那一轮 | **驱动官方导轨**：把导轨滚动容器滚到目标索引 → 等虚拟列表渲染出 `button[data-index]` → `click()` | 官方负责跳转的 `useChatNavigation` 是 ui-chat 包内 hook，没有导出；官方按钮的 `onClick` 本来就会处理「已加载直接跳 / 未加载先 loadThrough 分页再落点」 |
| 隐藏官方那张「问题+3行回复」卡片 | 给被接管的导轨 `nav` 打 `data-tq-rail`，CSS 只隐藏它内部的 `[role="tooltip"]` | 不去改组件；只影响我们自己接管的那一根导轨 |

## 3. 文件结构

| 文件 | 作用 |
|---|---|
| `package.json` | v2.0.0；`"dsh": { "bundle": { "patch": "./cordis.patch.yml" }, "client": { "platform": "web", "immediately": true } }`；`exports["./client"] = "./lib/client.js"` |
| `index.js` | **宿主半边（空壳）**：`export const name/inject=[]; export function apply(){}`。它存在的唯一目的，是让这个包成为 cordis 树上的一行，从而被 `dsh-client-modules` 扫到并加载客户端产物。绝不抛错。 |
| `cordis.patch.yml` | bundle patch：`insert: [{id: dsh-turn-questions, name: dsh-turn-questions}]` |
| `lib/client.js` | **全部功能**：客户端插件（`window.__ModuleLoader__.load({id, factory})`） |
| `patch.py` / `rules.json` / `install_profile.py` | 0.2.x 旧版补丁，仅作兼容保留 |

## 4. 加载路径（时序）

```
DSH 启动
 └─ 宿主加载 profile 的 bundle 包 → 读到 package.json 的 dsh.client
     └─ 把 lib/client.js 作为 Web 模块发给浏览器（window.__ModuleLoader__.load）
         └─ 客户端 cordis 调 apply(ctx)，inject = ["slots", "sessions", "uiConversation"]
             ├─ 注入 CSS（style#dsh-turn-questions-css，每次 apply 更新 textContent）
             ├─ 创建 store（{ sessionId, items } 的最小可观察对象）
             ├─ slots.inject("shell.overlay", () => slots.register({name, id, inject}, Panel))
             ├─ wire() 找当前会话、订阅 chat 快照与 turnOutline；每 500ms 重新 wire()（切会话）
             └─ 返回 disposer：清定时器、退订、注销 slot
```

## 5. 数据层（`apply` 内部）

- `createStore(initial)`：`getSnapshot()/subscribe(listener)/set(next)`，配合 `inject: () => ({ hooks: { tq: store }, jump })`，
  slot 渲染器会把 `hooks:{tq}` 变成组件 props 里的 `useTq`。
- **当前会话**：读 DOM `[data-conversation-content][data-conversation-session]`（优先 `data-conversation-variant="main"`）拿到 sessionId；
  `wire()` 每 500ms 调一次 `currentSessionId()`，变化时 `unwire()` 旧订阅再绑新会话（切会话不需要再找别的公开 API）。
- **绑定**：`sessions.binding(sessionId)` → `uiConversation.binding(binding).target("chat")`（有 `getSnapshot()/subscribe()`）；
  大纲：`binding.session.projections.faceOf("turnOutline")`。
- **合并**（`mergeItems(loaded, outline)`）：先按 `turn` 把 outline 条目放进 Map，再用 loaded 覆盖（loaded 的 prompt 非空优先），按 turn 升序返回数组。
- **发布**：两个订阅回调都走 `publish()` → `store.set({ sessionId, items })` → `useTq` 触发组件重渲染。
- **容错**：全程 try/catch（fail-open）：拿不到数据/服务就什么都不显示，不影响 DSH 其它部分。

> `jump()` 里用到的索引，正是这个合并后（未过滤）数组里 `turn` 的位置 —— 必须和官方导轨 items 的顺序一致（官方同为按 turn 升序合并）。

## 6. 界面（`Panel` 组件）

常量：`PANEL_H=435`，`ROW_PX=36`，`ROW_GAP=3`，`TURN_SPACING_PX=10`，`RAIL_INSET_PX=6`（后两个来自 0.3.0-rc.2 的导轨模块，用于跳转定位）。

- **状态**：`items`（来自 useTq）、`open`、`query`、`pos{left,top}`；需要里还有一些 ref：`panelRef/lightboxRef/glowRef/cursorRef/searchRef/closeTimer/navRef/insidePanel/insideNav`。
- **过滤**：
  - `asked = items.filter(i => String(i.prompt||"").trim() !== "")`（只列真正有提问的轮次）
  - `shown = asked` 或按 `query` 不区分大小写 `includes` 过滤
- **导轨附着**（effect，依赖 sessionId + openNow + scheduleClose）：
  - `findRail(sessionId)`：在会话的 `[data-conversation-content]` 里找第一个 `button[data-index]`，取它的 `closest("nav")`。
  - 每 400ms `look()` 一次（导轨可能在组件挂载后才渲染，或重挂）；nav 变化时摘掉旧监听、挂新监听，并打 `data-tq-rail="1"`（CSS 隐藏官方 tooltip）。
  - nav `pointerenter` → `insideNav=true; openNow()`；`pointerleave` → `insideNav=false; scheduleClose()`。
- **打开/关闭**：
  - `openNow()`：取消关闭定时器 → `place()` → `setOpen(true)`。
  - `scheduleClose()`：240ms 后 `setTimeout`；**回调里先检查 `insidePanel.current || insideNav.current`，任一为真就不关**。
    （这是修过的真 bug：指针从导轨移进面板时 `pointerleave(导轨)` 可能后于 `pointerenter(面板)` 触发，只靠 cancelClose 会被顺序坑。）
  - 面板 `onPointerEnter`/`onPointerMove` 都置 `insidePanel=true`（移动时兜底），`onPointerLeave` 置 false 并 `scheduleClose()`。
- **定位** `place()`：`top = navRect.top + navRect.height/2 - 435/2`，夹在 `[8, innerHeight-435-8]`；
  `left = navRect.right + 10`，夹到 `max(12, innerWidth-460-12)`（窄窗口贴右）；open 时监听 `resize`、`scroll`（capture）+ 400ms 轮询重算。
- **样式**（全部通过注入的 `<style>`，类名前缀 `tq2-`，颜色全部取 DSH 主题变量 `--dsw-alias-*` / `--dsw-font-family`）：
  - 面板：`position:fixed; z-index:9000; width:min(460px,100vw-120px); height:min(100vh-180px,435px)`；
    iOS 式重毛玻璃（v2.1）：`background: 顶部 6% 高光渐变 + color-mix(menu 84%)` + `backdrop-filter: blur(28px) saturate(180%)`，
    1px 发丝边框（`label-primary` 11%，深浅主题都适用）+ 内顶高光 + 双层投影，圆角 16px。
  - 动画：打开 `tq2-in`（0.28s，从左侧轻微缩放滑入），关闭 `data-state=closed` 播 `tq2-out`（0.15s）后才卸载（`mounted` 状态）。
  - 搜索栏：iOS 填充式，左侧放大镜图标，右侧显示条数（`n 条` / `命中 / 总数`）和清空按钮。
  - 列表：一块 `.tq2-pill` 选中条按 `sel` 滑动（`translateY(sel×39px)`，弹簧曲线）；鼠标悬停或 ↑↓ 改 `sel`，Enter 跳选中项；
    命中词用 `<mark class=tq2-hit>` 高亮；行右侧 `#序号`；只有能继续滚动的一侧做边缘淡出（`data-fade`）。
  - 当前轮 / 生成中：`readRailState()` 读导轨刻度的 `aria-current` / `aria-busy`（当前轮读不到时按正文 `[data-chat-turn]` 可见位置估算），
    当前轮行首亮点、生成中的轮行首点呼吸；打开面板时自动选中当前轮并滚到列表中间。
  - 跳转后 `flashTurn()` 等目标 `[data-chat-turn]` 停稳，给它加 `data-tq-flash` 闪一下（1.6s）。
  - `prefers-reduced-motion` 下关闭所有动画。
  - 435 的构成：`padding 5×2 + 搜索框 32 + 下边距 6 + 10 行 ×36 + 9 个 gap ×3 = 435`（列表 `flex:1; overflow-y:auto`）。
  - 行：`height:36px; padding:7px 10px; font:15px/22px; white-space:nowrap; text-overflow:ellipsis`。
- **方向光**：一个和面板同 rect、`overflow:hidden` 的 `.tq2-lightbox`（z 9001），内含
  `.tq2-glow`（`backdrop-filter: brightness(1.55) saturate(1.15)` + 径向白 + 以 `--tq-gx/--tq-gy` 为中心的 480px `mask-image` 径向遮罩）
  与 `.tq2-shade`（同中心 560px 径向暗角：中心 42% 透明 → 边缘叠 20%~30% 黑）。
  `aim(e)`（面板 `onPointerMove`）把指针的 client 坐标换算成相对 lightbox 的像素写进这两个 CSS 变量，并把 `.tq2-cursor` 的 left/top 设为指针位置。
- **指针**：面板内 `cursor:none`；`.tq2-cursor`（z 9002）由 `:before`（16px 圆框）和 `:after`（45° 手柄）组成放大镜；行悬停 `scale(1.12)`；
  搜索框 `onPointerEnter/Leave` 给 cursor 加/去 `data-beam`，CSS 切换成 I 形（2px 竖杆 + 上下两条 12px 横杠）。
- **键盘**：`Ctrl/Cmd+F`（capture）→ 若找到导轨则 `preventDefault`、开面板、30ms 后聚焦搜索框；`Esc` 关面板；
  搜索框内 `Enter` 跳第一条命中（关面板、清空 query）、`Esc` 清空并失焦。
- **行点击**：`setOpen(false); setQuery(""); jump(sessionId, item.turn)`。

## 7. 跳转 `jump(sessionId, turn)`（最关键的一段）

```js
function jump(sessionId, turn) {
  var nav = findRail(sessionId); ...                     // 找到官方导轨 nav
  var index = store.items.findIndex(i => i.turn === turn); // 与官方 items 同序的索引
  var scroller = nav.firstElementChild;                   // 导轨的滚动容器
  var top = index*10 + 6 - scroller.clientHeight/2 + 5;   // 把目标刻度滚到视口中央附近
  scroller.scrollTop = Math.max(0, top);
  // 官方刻度是虚拟列表：滚完要等它渲染出对应 button[data-index]，最多重试 6 帧
  requestAnimationFrame(() => requestAnimationFrame(function clickTarget() {
     var btn = nav.querySelector('button[data-index="' + index + '"]');
     if (btn) btn.click(); else if (++tries < 6) requestAnimationFrame(clickTarget);
  }));
}
```

- 官方 `TurnMark` 按钮：`<button data-index={index} onClick={() => onNavigate(item)}>`，
  `onNavigate` 来自 ChatView 内的 `useChatNavigation`：已加载轮次直接按 anchorKey 滚动定位；未加载轮次（anchor.kind = "unloaded"）先按 `seq` 调 `loadThrough(seq)` 分页再落点。
- 因为索引顺序与官方一致（都按 turn 升序合并），点到的就是同一轮。
- 依赖点（升级时最容易坏的）：`button[data-index]` 属性、导轨 `nav > 第一个子元素 = 滚动容器`、`TURN_SPACING_PX=10 / RAIL_INSET_PX=6` 这两个常量。

## 8. 实测结果（0.3.0-rc.2，Windows 桌面版）

- 悬停左侧导轨 → 面板出现在导轨右侧，一屏 10 行、固定 435 高；
- 移到面板上保持打开（上面的 insidePanel/insideNav 修复后）；移出 240ms 后关闭；
- 搜索输入 `dsh` → 过滤到 2 条；点一行 → 正文跳到该轮并关闭面板（含未加载轮次由官方分页）；
- `Ctrl+F` 打开面板并聚焦搜索框；
- profile 安装：`link:` 本地目录 / `file:` tgz 或目录 / `github:` 三种 spec 都验证过。

## 9. 已知限制 / 后续可做

1. **窗口太窄时官方会隐藏导轨**（容器宽度 < 300px 或正文可用宽度 ≤ 900px），此时没有触发点，本面板也不会出现（`Ctrl+F` 同理，因为它也需要找到导轨 nav）。
2. 「当前轮高亮」v2.1 已做：读导轨刻度 `aria-current`，读不到时按 `[data-chat-turn]` 可见位置估算（估算线取正文区域 30% 高度处，可能与官方判定差一轮）。
3. 跳转依赖官方导轨 DOM 结构与 10px 间距常量，官方改版时需要同步调整（尤其是 `button[data-index]` 与 `TURN_SPACING_PX`）。
4. 刷新/重载页面时，旧模块挂在 `window` 上的监听器不一定会随 HMR 卸载（我们在 `apply` 的 disposer 里只清理了本插件的 slot 和定时器）；彻底干净需要重启 DSH。
5. 会话面板/右侧栏的「end reserve」会让正文列在左侧栏展开时略左偏 —— 这是 DSH 0.3.0-rc.2 官方布局行为，与插件无关。

## 10. 安装与调试

```text
# 安装（推荐，丢给 AI 或直接执行）
plugin_manager install_bundle github:GloW-GoldeN/dsh-better-side-preview
# 或者本地开发
plugin_manager install_bundle link:E:/ai任务暂存处/deepseek/dsh-better-side-preview
# 离线
plugin_manager install_bundle file:<tgz 或解压目录绝对路径>
```

- 改 `lib/client.js` 后刷新页面（或重启 DSH）即可看到效果。
- 调试技巧：在组件里临时用 `document.title` 输出状态（在窗口标题栏可见），或在 `apply` 里挂 `window.__tqLog` 数组记录事件；
  定位错位时打印 `getBoundingClientRect()` 与 `window.innerWidth`、`devicePixelRatio`。
- 页面内不可用 `console` 时：窗口标题是可见的（`desktop_control windows` 能读到），这是这次调试的主要手段。

## 11. 相关链接

- 仓库：https://github.com/GloW-GoldeN/dsh-better-side-preview
- 主代码：`lib/client.js`（本仓库 `main` 分支）
- 安装说明：`README.md` / `INSTALL.md`
- 0.2.x 旧版补丁：`patch.py` + `rules.json`（不适用于 0.3.x）
