# dsh-better-side-preview

> **0.3.x 更新**：DSH 把轮次导轨挪到了左侧并打包进 `app.asar`，旧的 bundle 补丁在 0.3.x 上不再适用。
> 这个包里现在是一个**真正的客户端插件**（`lib/client.js`，走官方 slot），在左侧导轨旁重建了提问清单：
> 一屏十条固定高度、只显示用户提问、顶部搜索框、玻璃底、指针方向光、放大镜指针（搜索框内 I 形）。
> 数据来自 Chat 快照 `navigation.items()` 与 `turnOutline` 投影，跳转通过驱动官方导轨完成（含未加载轮次的分页）。
> 安装不变：`plugin_manager install_bundle github:GloW-GoldeN/dsh-better-side-preview`，装完重启 DSH。
> 旧版补丁保留在 `patch.py` / `rules.json`，仅适用于 0.2.x 未打包版本。

**比官方更适合超长对话寻找历史记录。**

DSH（DeepSeek Harness）对话右侧有一列轮次刻度，鼠标悬停只会弹一张卡片：**一轮的问题 + 三行模型回复**。几百轮之后想往上翻某一句自己说过的话，基本只能靠滚轮一路刷。

这个补丁把它换成 KimiCode 那种**整段提问清单**：一列、十条、只显示你自己问的问题，滚轮在面板里往上翻，点一行直接跳过去。

![效果](docs/preview-2.png)

> 实际效果（文字已做打码处理）：一屏十条、只显示提问、当前轮左侧有主题色竖条，右边那列刻度梯跟着联动。

## 它做了什么

| | 官方 | 这个补丁 |
|---|---|---|
| 显示量 | 一次只显示一个轮次 | 一屏 **10 条**，更早的滚轮往上翻 |
| 内容 | 1 行问题 + 3 行模型回复 | **只显示用户提问**，每条一行（悬停看全文） |
| 尺寸 | 300 × 100px 卡片 | **460 × 435px** 面板（高度固定） |
| 字号 | 13px | **15px / 22px**，行高固定 36px |
| 当前轮 | 无标记 | 左侧主题色竖条 + 高亮底 |
| 超长会话 | 769 根刻度挤在 420px 里，翻起来没参照 | 列表与刻度梯**按比例联动**，滑块位置一致；769 轮不卡 |
| 触发 | 28px 隐形条，偏 5px 就没反应 | **44px** 落地条，面板贴住导轨，横移不过界 |

## 安装

### 方式 A：把链接丢给 AI（推荐，零点击）

```text
帮我装这个 DSH 插件：https://github.com/GloW-GoldeN/dsh-better-side-preview
用 plugin_manager install_bundle github:GloW-GoldeN/dsh-better-side-preview 装，装完重启 DSH。
```

它走的就是插件市场那条通路：pnpm 直接从仓库拉包，写进 profile 依赖 + `dsh.profile.bundles`，**不需要 python、不需要下载脚本、不需要点任何确认**。装完重启一次 DSH 生效（host 侧条目要重启才会加载）。

### 方式 B：命令行装

```powershell
dsh plugin --profile desktop add github:GloW-GoldeN/dsh-better-side-preview
# 再把 dsh-turn-questions 加进 profile package.json 的 dsh.profile.bundles
# （用 plugin_manager install_bundle 会自动补这一步）
```

以后升级：`plugin_manager` 里 remove 再 install，或 `dsh plugin --profile desktop update`。

### 方式 C：只要补丁，不装插件

```powershell
python patch.py            # 加 --check 看状态，--restore 还原
```

补丁本身客户端热重载，不重启也能看到效果；插件负责的是 **DSH 升级后自动重打**（`index.js` 与 `patch.py` 用的是同一份 `rules.json`，输出逐字节一致）。

> 权限：DSH 装在 `Program Files` 下时，插件要写 `resources/app`，需要以管理员身份启动一次；装在用户目录（如 `E:\dsh`）则无感。

## 面板材质：真·毛玻璃

面板通过 `createPortal` 渲染到 `document.body`，位置用导轨的 `getBoundingClientRect()` 每帧对齐（`position: fixed`，滚动/缩放都跟随）。

为什么必须 portal：对话区 `ChatView` 上有 `contain: strict`（含 paint），它会在子树里创建「backdrop 根」，里面的 `backdrop-filter` 只能取到被裁剪的背景，看起来就像没生效；挪到 body 层后取的是整页背景，模糊才真正出来。

实测（同一位置，面板开/关两张截图的局部高频能量）：`7.26 → 0.05`，细节被抹掉 99%，即 blur 生效。

材质：主题菜单色 28%（实际不透明度约 25%） + `backdrop-filter: blur(10px) saturate(140%)`（模糊太强会把背景里仅有的细节抹成纯色，10px 才透得出纹理）+ 1px 描边 + 浮起阴影，颜色全部跟随主题 token。想改透明度就改 `rules.json` 里 `color-mix(… 28%,transparent)` 的百分比。

## 只列你真正问过的话

DSH 的 “turn” 不完全等于“你发的一条消息”：工具续跑、自动继续会生成没有用户文本的轮次，老会话的 `turnOutline` 投影里也可能没有 prompt。这些轮次以前会显示成 `第 N 轮` 占位，现在**直接被过滤掉**——列表里只会出现你真正输入过的提问。

## 纯图片的轮次

只发了图片、没有文字的轮次，条目显示为 **`[图片]`**，不会被过滤掉（原来这类轮次因为没有提问文本会被隐藏）。

实现上补了两处：host 侧 `turnOutline` 投影在「没有文字但有图片块」时输出 `[图片]`，客户端照常展示。

## 快捷键

`Ctrl + F`（macOS 上是 `Cmd + F`）随时打开面板并把光标放进搜索框，直接打字就能过滤；`Esc` 清空，再按一次关闭面板。

## 搜索

面板顶部有一个输入框：输入即按「包含」匹配你的提问（大小写不敏感），命中的行替换掉历史列表；清空后回到最近十条。

- 输入框聚焦或里面有字时，面板不会因为指针离开而关闭（否则打字打到一半就没了）
- `Enter` 直接跳到第一条命中，`Esc` 清空并退出输入
- 一屏仍是十条（面板 435px = 32px 输入框 + 10×39 行 + 内边距，结果少也不会变矮）

## 指针交互

鼠标进到面板里，指针变成**放大镜**（镜片 + 手柄），同时一块 320px 的柔光只**在面板内部**跟着指针走：一个 320px 的柔光圈跟着指针走，把压着的那片玻璃和被它盖住的文字提亮（光源被裁进面板的圆角矩形里，不会漏到外面）（`backdrop-filter: brightness(1.45)` + 径向遮罩），同时原生指针换成自绘的细环

细节：：24px 细环 + 中心点，跟随指针；悬停到某一行时放大到 32px 并染上主题蓝（`--dsw-alias-state-business-primary`），带 140ms 缓动。离开面板立刻淡出、原生指针回来。

颜色/尺寸都在 `rules.json` 里注入的那段 CSS（`.SNx2jG_cursor`）里；想换成别的造型（比如环里塞个三角/箭头），把 `.SNx2jG_cursor:after` 换成 `background-image: url("data:image/svg+xml,...")` 即可，不用重写逻辑。

## 为什么必须打补丁，不能做成普通插件

三条硬限制（都在源码里确认过）：

1. 面板要的是每一轮的问题文本和跳转锚点，它们在 `TurnNavigator` 组件内部的 props 里（来自 `turnOutline` 投影），客户端插件通过 slot 拿不到；
2. 跳转到指定轮次没有公开 API，`openTurn` 只是只读的当前轮号；
3. 官方那张悬停卡片没法被替换或覆盖，只能隐藏，而隐藏要依赖 hash 类名，每次构建都变。

所以改的是客户端 bundle 本身。为了让它扛住升级，仓库里的 `plugin/` 是一个 **host 侧自愈插件**：DSH 每次启动检查一次，官方原版就重新打，已经是补丁就跳过，官方改了那段代码就只记一条 warning 并跳过（绝不写半截补丁、绝不让 DSH 起不来）。

## 踩过的三个坑（改配置的人会用到）

1. **flex 会把行压扁**：行列表是 `flex-direction: column`，769 行时按钮默认 `flex-shrink:1`，被压成 14px 高、文字糊成一团——看起来就像"改了没生效"。行必须 `flex:0 0 auto` + 固定行高。
2. **bundle 自带的 CSS 模块只在页面加载时注入一次**，改那段样式字符串，热重载后不会更新。所以面板样式由脚本自己插一个带版本号的 `<style data-dsh-turn-questions="…">`，**改样式必须同时把 `rules.json` 里的 `styletag` 加一**。
3. **两个滚动容器**：列表（39px/行）和刻度梯（10px/根）各自滚各自的，一个滑一格另一个跳十格。现在列表滚动时按比例把刻度梯带走。

## 改尺寸 / 条数

都在 `rules.json` → `map.new` 里注入的那段样式表里：

| 想要 | 改哪里 |
|---|---|
| 9 条 / 11 条 | `max-height:…400px` → `368px` / `433px` |
| 更宽 | `width:min(460px,…)` |
| 字号 | `font:15px/22px`（行高同步改 `height:36px`） |

改完把 `rules.json` 的 `styletag` 加一版，然后 `python patch.py --restore` 再 `python patch.py`（和插件输出逐字节一致）。

## 卸载

```powershell
python patch.py --restore          # 还原本体
# 再从 profile 的 dsh.profile.bundles 里删掉 dsh-turn-questions，重启
```

## 性能

面板定位做了两件事，避免它在滚动时抢主线程：

1. `requestAnimationFrame` 合并——滚轮一帧能发十几次 scroll 事件，现在每帧最多算一次；
2. 面板尺寸缓存——不再每次 `panel.getBoundingClientRect()`（那会在写完 style 后强制同步布局），改用缓存宽高做算术。

实测（144Hz 屏，600+ 轮会话，脚本滚动 2.2 秒）：

| 场景 | 优化前 | 优化后 |
|---|---|---|
| 面板关闭时滚正文 | 143.1 fps | 134.6 fps（同量级波动） |
| 面板打开时滚正文 | 133.7 fps | 135.5 fps |
| 滚面板列表本身 | 154.3 fps | 146.3 fps |

关键对比：优化前“面板打开”比“面板关闭”低约 9 fps，优化后两者持平。

> 注：正文滚动偶尔出现 ~90–110ms 的长帧，**把本插件整段停用后依然存在**，属于 DSH 自身渲染长会话的开销，不在本插件可控范围。

## 兼容性

- 开发环境：DSH Desktop `0.2.2-rc.5`（免打包发行版，客户端插件即 `lib/client.js`）
- 补丁按特征串匹配，官方代码一变就报 `expected 1 occurrence, found N` 并停下——不猜、不写坏文件

## 贡献者

| | 谁 | 做了什么 |
|---|---|---|
| 👤 | **[GloW-GoldeN](https://github.com/GloW-GoldeN)** | 需求、真机验证、视觉与手感决策 |
| 🤖 | **DeepSeek** | 逆向 DSH 前端、写补丁与自愈插件、做宣传片与文档 |

详见 [CONTRIBUTORS.md](CONTRIBUTORS.md)。

## License

MIT
