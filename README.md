# dsh-better-side-preview

**比官方更适合超长对话寻找历史记录。**

DSH 0.3.x 把轮次导轨挪到了左侧并打包进 `app.asar`，旧的 bundle 补丁随之失效。  
本仓库从 2.0.0 起是一个**纯客户端插件**（`lib/client.js`，走官方 slot，不改 DSH 的任何文件，升级不丢）。

官方悬停导轨只弹一张卡片（1 行问题 + 3 行回复）。这个插件把悬停换成**整段提问清单**：一屏十条、只显示你自己问过的、顶部能搜索，点一行直接跳过去。

![效果](docs/preview-3.png)

> 实际效果（文字已做打码处理）：贴在左侧导轨旁的提问清单，一屏十条，顶部搜索框。


> 想看设计思路与实现细节（给别的 AI 读的版本）：[docs/DESIGN.md](docs/DESIGN.md)

## 特性

| | 官方 | 本插件 |
|---|---|---|
| 悬停导轨 | 一张卡片：1 行问题 + 3 行回复 | **整段提问清单**，一屏 10 条 |
| 内容 | 问题 + 模型回复 | **只列你真正问过的**（空提问的轮次不显示） |
| 面板高度 | 随内容伸缩 | **固定 435px**（搜索框 32 + 10 行 ×39 + 内边距），少于 10 条也不缩小 |
| 搜索 | 无 | 顶部搜索框，输入即过滤（不区分大小写），**命中词高亮** + 计数 + 一键清空；`↑↓` 选择、`Enter` 跳转、`Esc` 先清空再关闭 |
| 跳转与状态 | 点刻度 | 点一行跳到那一轮并**背景柔光闪一下**（未加载的历史由官方导轨负责分页）；打开自动居中当前轮（亮圆点），生成中带呼吸灯，行尾显示 `#序号` |
| 快捷打开 | 无 | `Ctrl+F` 打开面板并聚焦搜索框 |
| 外观 | 实底卡片 | **iOS 式重毛玻璃**（28px 模糊 + 180% 饱和度）、开合动画、弹簧滑动选中条、指针方向光、放大镜指针（搜索框内变 I 形） |

数据来自 Chat 快照的 `navigation.items()` 与 `turnOutline` 投影；挂载在 `shell.overlay`（根级 list slot），位置按左侧导轨定位；官方那张悬停卡片由 `nav[data-tq-rail] [role="tooltip"]` 隐藏。

## 安装

### 方式 A：把链接丢给 AI（推荐，零点击）

```text
帮我装这个 DSH 插件：https://github.com/GloW-GoldeN/dsh-better-side-preview
用 plugin_manager install_bundle github:GloW-GoldeN/dsh-better-side-preview 装，装完重启 DSH。
```

等价于：

```text
plugin_manager install_bundle github:GloW-GoldeN/dsh-better-side-preview
```

不需要 python、不需要下载脚本、不需要点任何确认。装完重启一次 DSH。

### 方式 B：下载 Release 压缩包

1. 打开仓库的 [Releases](../../releases) 页，下载 `dsh-turn-questions-2.1.0.tgz`（或 `.zip`）。
2. 解压到任意目录（`.zip`）或直接保留 `.tgz`。
3. 让 AI 或自己执行：

```text
plugin_manager install_bundle file:<下载文件的绝对路径>
```

### 方式 C：命令行

```powershell
dsh plugin --profile desktop add github:GloW-GoldeN/dsh-better-side-preview
# 再把 dsh-turn-questions 加进 profile package.json 的 dsh.profile.bundles
```

## 兼容性

- **DSH 0.3.x**（0.3.0-rc.2 实测）：用这个插件。
- **DSH 0.2.x**（未打包 `resources/app` 的旧版）：旧补丁仍然可用 —— `python patch.py`（`--check` / `--restore`），说明见 [INSTALL.md](INSTALL.md)。
- 已知限制：窗口太窄、官方把导轨隐藏时，本面板也不会出现（没有触发点）；`Ctrl+F` 同样依赖导轨存在。
- 权限：DSH 装在 `Program Files` 下时，插件写入自身目录以外的位置才需要管理员；本插件只读取 DSH，不写 DSH 目录。

## 开发

- 仓库根目录本身就是一个可安装的包：`package.json`（v2.1.0，`dsh.client`）、`index.js`（宿主空壳）、`lib/client.js`（客户端全部逻辑）、`cordis.patch.yml`。
- 本地调试：`plugin_manager install_bundle link:<仓库路径>`，改完 `lib/client.js` 刷新页面即可。
- 旧版（0.2.x）补丁逻辑保留在 `patch.py` / `rules.json` / `install_profile.py`，供旧环境使用。
