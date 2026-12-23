# `METRICS_TOKEN` 配置与续期操作指南（`oWinnieo` & `oc-workspace`）

本指南用于为两个 GitHub Profile 首页仓库配置或续期 `METRICS_TOKEN` Actions Secret，使每日自动刷新的指标卡片（`github-metrics.svg`）、全年贡献地形图（`github-metrics-calendar.svg`）以及近 8 周提交索引能够重新纳入**私有仓库统计**（严格保持私有仓库名称脱敏）。

## 适用仓库与背景

| 仓库 | 当前状态 / 本次目标 | 对应账号 |
|---|---|---|
| [`oWinnieo/oWinnieo`](https://github.com/oWinnieo/oWinnieo) | 原 `METRICS_TOKEN` 已过期（返回 `401`），需**续期替换** | `oWinnieo` |
| [`oc-workspace/oc-workspace`](https://github.com/oc-workspace/oc-workspace) | 新建仓库尚未配置 `METRICS_TOKEN`，需**首次新增** | `oc-workspace` |

**为什么必须配置 `METRICS_TOKEN`：**

- GitHub Actions 默认提供的 `GITHUB_TOKEN` 权限被隔离在当前仓库与公开仓库范围内，无法访问账号下的其他私有仓库。
- 当 `METRICS_TOKEN` 缺失或过期（`401`）时，工作流会自动回退到 `GITHUB_TOKEN` 以保证构建不中断，但此时只会统计公开仓库，不会生成匿名的 `private repo` 汇总行。

---

## 安全红线（执行前必读）

1. **严禁明文留存**：不要将任何 PAT 写入仓库文件、提交信息、Issue、PR、日志或长期聊天记录中。
2. **账号一一对应**：`oWinnieo/oWinnieo` 必须使用 `oWinnieo` 账号生成的 PAT；`oc-workspace/oc-workspace` 必须使用 `oc-workspace` 账号生成的 PAT。脚本会校验 `/user` 返回的 `viewer.login` 是否与仓库 owner 一致，贴反将无法触发私有仓库扫描。
3. **坚持最小权限与脱敏原则**：不要修改脚本的隐私脱敏逻辑——私有仓库仅计入总数、Top 5 语言占比，以及单行匿名的 `private repo` 提交热度，绝不输出任何私有仓库名称。

---

## 步骤 1：为每个账号生成只读 PAT

> 注意：GitHub 不支持通过 API 生成 PAT，此步骤必须在浏览器登录对应 GitHub 账号后完成。

### 推荐方案 A：Fine-grained PAT（最小权限、纯只读）

分别登录 `oWinnieo` 与 `oc-workspace` 账号，打开 <https://github.com/settings/personal-access-tokens/new>：

1. **Token name**：例如 `oWinnieo-profile-metrics-readonly` / `oc-workspace-profile-metrics-readonly`。
2. **Resource owner**：确认是当前目标账号本人。
3. **Expiration**：建议 `90 days` 或 `Custom`（最长 366 天），并记下到期日期以便提前续期。
4. **Repository access**：必须选择 **All repositories**（否则无法覆盖全部及未来新建的私有仓库）。
5. **Permissions → Repository permissions**（全部只读，不授予任何写权限）：
   - **Contents**：`Read-only`
   - **Metadata**：`Read-only`（默认自动勾选）
   - **Pull requests**：`Read-only`（用于汇总 PR 计数）
6. **Account permissions**：保持默认即可。
7. 点击 **Generate token**，复制生成的 token 备用（关闭页面后将无法再次查看）。

> 权限边界说明：Fine-grained PAT 只覆盖该账号**自有**的私有仓库，不包含作为 Collaborator 参与的其他账号私有仓库；因为完全没有写权限，它是默认推荐方案。

### 备选方案 B：Classic PAT（仅当需要同时计入跨账号 Collaborator 私有仓时）

如果明确希望 `oWinnieo` 主页也计入其作为协作者参与的其他账号私有仓库：

1. 登录目标账号，打开 <https://github.com/settings/tokens/new>。
2. 填写 **Note** 与 **Expiration**（如 `90 days` 或 `Custom`）。
3. 勾选 Scopes：`repo` 与 `read:user`。
4. 点击 **Generate token** 并复制。

> 风险提示：Classic PAT 的 `repo` 权限包含仓库读写权限，范围大于方案 A；如无跨账号私有仓统计需求，请优先使用方案 A。

---

## 步骤 2：写入仓库 Actions Secret `METRICS_TOKEN`

### 方式一：GitHub 网页界面（推荐）

- **`oWinnieo/oWinnieo`（更新已有 Secret）**
  1. 登录 `oWinnieo` 账号，打开 <https://github.com/oWinnieo/oWinnieo/settings/secrets/actions>。
  2. 在 **Repository secrets** 中找到 `METRICS_TOKEN`，点击右侧 **Update**（铅笔图标）。
  3. 粘贴为 `oWinnieo` 生成的新 PAT（注意前后不要有多余空格或换行），点击 **Update secret**。

- **`oc-workspace/oc-workspace`（新建 Secret）**
  1. 登录 `oc-workspace` 账号，打开 <https://github.com/oc-workspace/oc-workspace/settings/secrets/actions>。
  2. 点击 **New repository secret**。
  3. **Name** 填写 `METRICS_TOKEN`，**Secret** 粘贴为 `oc-workspace` 生成的 PAT，点击 **Add secret**。

### 方式二：使用 `gh` CLI 交互式写入

如果不希望在网页切换账号，可在已登录双账号的终端中执行（不传 `--body`，采用交互式粘贴，避免 token 落入 shell 历史记录）：

```bash
# 1. 更新 oWinnieo/oWinnieo
gh auth switch --user oWinnieo
gh secret set METRICS_TOKEN -R oWinnieo/oWinnieo

# 2. 新增 oc-workspace/oc-workspace
gh auth switch --user oc-workspace
gh secret set METRICS_TOKEN -R oc-workspace/oc-workspace
```

---

## 步骤 3：手动触发工作流刷新

### 方式一：GitHub 网页触发

分别进入以下两个页面，点击 **Run workflow**（保持分支 `main`）→ **Run workflow**：

- <https://github.com/oWinnieo/oWinnieo/actions/workflows/generate-metrics.yml>
- <https://github.com/oc-workspace/oc-workspace/actions/workflows/generate-metrics.yml>

### 方式二：使用 `gh` CLI 触发并查看结果

```bash
# 触发并检查 oWinnieo/oWinnieo
gh auth switch --user oWinnieo
gh workflow run generate-metrics.yml -R oWinnieo/oWinnieo --ref main
gh run list -R oWinnieo/oWinnieo --limit 3

# 触发并检查 oc-workspace/oc-workspace
gh auth switch --user oc-workspace
gh workflow run generate-metrics.yml -R oc-workspace/oc-workspace --ref main
gh run list -R oc-workspace/oc-workspace --limit 3
```

---

## 步骤 4：验收检查清单

逐项核对以下 6 点，全部通过即算完成：

- [ ] **工作流状态正常**：两个仓库最新一次 `Refresh profile metrics` 均为 **Success（绿色 ✓）**。
- [ ] **不再触发 401 回退**：点开运行日志，确认**没有**出现 `METRICS_TOKEN returned 401; falling back to GITHUB_TOKEN.`。
- [ ] **私有仓已被计入**：日志中 `scripts/generate-contribution-index.mjs` 输出类似 `Updated contribution index with X public rows and Y masked private rows.` 且 `Y > 0`。
- [ ] **主页展示正确**：分别访问 <https://github.com/oWinnieo> 与 <https://github.com/oc-workspace>：
  - 概览卡片 `github-metrics.svg` 中的 `repos` 数量与更新日期已刷新（包含私有原创仓库）。
  - 展开「全年贡献日历与近 8 周提交索引」后，周列为最近 8 周，表格中出现匿名汇总行 `` `private repo` ``。
- [ ] **隐私无泄露**：确认 `README.md`、`README.en.md`、`README.ja.md`、`github-metrics.svg`、`github-metrics-calendar.svg` 中未出现任何私有仓库名称或 token 片段。
- [ ] **清理旧 Token**：在 `oWinnieo` 账号的 GitHub Personal access tokens 页面删除已过期的旧 token。

---

## 常见问题排查

| 现象 | 可能原因 | 处理方式 |
|---|---|---|
| 日志仍报 `METRICS_TOKEN returned 401` | 更新时粘贴了旧 token、前后带空格/换行，或未保存到正确的仓库 | 重新确认 token 值并更新对应仓库的 `METRICS_TOKEN` |
| 日志无 `401`，但依然没有 `private repo` 行 | ① 两个账号的 token 贴反了（`/user` 与仓库 owner 不匹配）；② Fine-grained PAT 未选择 **All repositories** 或缺少 `Contents: Read-only` | 核对账号归属与 PAT 权限范围后重新生成并覆盖 Secret |
| `oWinnieo` 统计到了自有私有仓，但少了跨账号协作私有仓 | Fine-grained PAT 仅限单一 Resource owner | 属于预期边界；如确需计入跨账号私有仓，改用「备选方案 B」 |
| 工作流成功但未产生新提交 | 本次生成结果与当前 `main` 分支完全一致（`git diff --quiet` 提前退出） | 查看日志中的计数与仓库数确认是否已最新 |
