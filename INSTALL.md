# INSTALL — 给 AI 的执行清单

目标：给 DSH Desktop 装上「轮次导轨问题清单」，并让它扛住后续升级。

每一步都带**验证方式**；任何一步验证不过就停下，把输出贴给用户，不要猜、不要跳过。

---

## 0. 前置检查

```powershell
python --version          # 需要 3.9+，脚本只用标准库
```

定位 DSH 安装根目录（含 `node_modules/@deepseek-ai` 的那一层）。按顺序试：

| 顺序 | 路径 |
|---|---|
| 1 | `$env:DSH_INSTALL_DIR` 往上三级（它通常指向 `…/node_modules/@deepseek-ai/dsh`） |
| 2 | `$env:DSH_APP_ROOT` |
| 3 | `<DeepSeek Harness.exe 所在目录>\resources\app\dsh` |
| 4 | 问用户 |

验证命中：

```powershell
Test-Path "<ROOT>\node_modules\@deepseek-ai\dsh-client-ui-chat\lib\client.js"
```

> 常见默认值：`E:\dsh\resources\app\dsh` 或 `C:\Users\<user>\AppData\Local\Programs\@deepseek-ai\dsh-desktop\resources\app\dsh`。

---

## 1. 打补丁

```powershell
cd <克隆下来的仓库目录>
python patch.py --check            # shipped 或 patched
python patch.py --root "<ROOT>"    # 已打过会直接说 already patched
```

验证：

```powershell
python patch.py --check            # 必须是 patched
node --check "<ROOT>\node_modules\@deepseek-ai\dsh-client-ui-chat\lib\client.js"   # 语法通过
```

失败处理：

- 报 `expected 1 occurrence, found N` → 官方改了 `TurnNavigator`。**停下来**，告诉用户当前 DSH 版本不兼容，附完整输出，不要试图改特征串去凑。
- 找不到文件 → 回第 0 步换候选路径。

---

## 2. 立刻可验证（不用重启）

DSH 客户端插件有热重载（约 0.5s 轮询）。打开任意一个**两轮以上**的会话，把鼠标移到对话右侧那列刻度上：

- 出现一列十条问题（不是原来那张带模型回复的卡片）= 成功；
- 没反应：确认鼠标落在刻度右侧 44px 内；仍不行就重启 DSH 再看。

> 只有一轮的新会话不显示导轨，这是官方行为，不是失败。

---

## 3. 挂自愈插件（建议）

作用：DSH 升级会整个替换 `resources/app`，插件让补丁在下次启动时自动回来。

```powershell
cd <克隆下来的仓库目录>
python install_profile.py --dry-run     # 先看它要改什么
python install_profile.py               # 真正写入
```

它会：

1. 把 `plugin/` 复制到 `<profile>/node_modules/dsh-turn-questions`；
2. 在 `<profile>/package.json` 的 `dependencies` 里登记 `link:`；
3. 在 `dsh.profile.bundles` 末尾追加 `dsh-turn-questions`；
4. 改之前写一份 `package.json.bak.<时间戳>`。

profile 默认是 `%USERPROFILE%\.dsh\profiles\desktop`，不对就加 `--profile "<路径>"`。

**这一步需要重启 DSH 才生效。** 重启后日志里会出现 `turn-questions: patched …`（首次）或什么都不打（已是补丁）。

---

## 4. 回滚

```powershell
python patch.py --restore
# 再从 profile 的 package.json 里去掉 dsh-turn-questions 的依赖和 bundles 条目，
# 删掉 node_modules\dsh-turn-questions，重启
```

---

## 给 AI 的注意

- 不要改 `patch.py` 里的特征串去"凑"新版本，那会把文件写坏。
- 不要动 `client.js.turn-questions.bak`（那是还原用的原件，升级后会自动重建）。
- 改 profile 的 `package.json` 前必须备份（`install_profile.py` 已经做了）。
- 用户只要效果、不要自动维护：做完第 1 步即可，第 3 步跳过并说明代价（升级后要手动重跑）。
