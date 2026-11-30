# ADR-0011：GitHub Pages 静态镜像部署

- 状态：Accepted
- 日期：2026-11-30
- 相关：[ADR-0003](./0003-deployment.md)、[ADR-0006](./0006-open-api.md)、[ADR-0007](./0007-cloudflare-pages-mirror.md)

## 背景

项目已有 Vercel 主站与 Cloudflare Pages 镜像，用户希望再增加 GitHub Pages 部署通道。
但 GitHub Pages **只能托管静态文件**，与现有架构有三处冲突：

| 冲突点        | 现有实现                                                                        | 静态导出要求                                               |
| ------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| 动态 API      | `/api/sites`、`/api/categories` 为 `runtime='edge'` + `dynamic='force-dynamic'` | 不支持 Edge Runtime 与动态 Route Handler                   |
| metadata 路由 | `robots.ts`、`opengraph-image.tsx` 未声明静态策略                               | 必须显式 `force-static` 才能在构建期生成                   |
| 部署子路径    | 项目站点位于 `username.github.io/<repo>/`，站内存在硬编码根路径                 | 需配置 `basePath`，且原生 `<a>` / `fetch()` 不会自动加前缀 |

## 决策

1. **新增 `.github/workflows/github-pages.yml`**，使用 `actions/deploy-pages@v4` 官方动作，
   权限为 `pages: write` + `id-token: write`，master 推送与 `workflow_dispatch` 触发。
2. **`next.config.ts` 增加 `GITHUB_PAGES=1` 开关**：开启时设置 `output: 'export'`、
   `images.unoptimized: true`（静态导出无图片优化服务）。
3. **CI 构建前移除两个动态 API 目录**：`src/app/api/sites` 与 `src/app/api/categories`。
   移除仅发生在 CI 的临时 checkout 中，不影响主站与 CF Pages 镜像。
4. **metadata 路由显式静态化**：`robots.ts`、`opengraph-image.tsx` 增加 `export const dynamic = 'force-static'`。
   这两个声明对常规构建无副作用。
5. **部署子路径通过 `NEXT_PUBLIC_BASE_PATH` 统一注入**：`next.config.ts` 用它设置 `basePath`，
   `src/i18n/config.ts` 的 `publicPath()` 用它修正原生 `<a href>` 与 `fetch()` 路径
   （`next/link` 会自动处理，无需改动）。
6. **产物目录显式指定为 `.next-ghpages`**：实测自定义 `distDir` 下静态产物直接输出在该目录
   （而不是默认的 `out/`），因此上传路径与校验步骤都指向该目录，避免把 server 产物混入站点。

## 理由

- **官方动作最简**：`actions/upload-pages-artifact` + `actions/deploy-pages` 是 GitHub 官方方案，
  无需第三方 token 或外部服务；
- **环境变量开关**：`GITHUB_PAGES=1` 只影响静态镜像构建，Vercel 与 Cloudflare Pages 的行为完全不变；
- **只降级 API**：首页、分类页、详情页、搜索、RSS、sitemap、OG 图全部保留，
  只有依赖查询参数与 Edge Runtime 的两个开放 API 不在该镜像提供 —— 与用户确认的口径一致。

## 配置变量（Repository variables，均可选）

| 变量                    | 用途                                            | 缺省值                             |
| ----------------------- | ----------------------------------------------- | ---------------------------------- |
| `NEXT_PUBLIC_BASE_PATH` | 部署子路径；使用自定义域名时应设为空前缀        | `/<仓库名>`                        |
| `NEXT_PUBLIC_SITE_URL`  | canonical / sitemap / RSS 中的绝对地址          | `https://<owner>.github.io/<repo>` |
| `GITHUB_PAGES_CNAME`    | 自定义域名，非空时写入产物根目录的 `CNAME` 文件 | 空                                 |

另需在仓库 **Settings → Pages → Build and deployment** 中将 Source 设为 **GitHub Actions**。

## 代价与约束

| 约束          | 说明                                                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------------ |
| 开放 API 降级 | `/api/sites`、`/api/categories` 在 GH Pages 上不存在；`/api/search-index` 保留（静态文件，搜索可用）   |
| 更新延迟      | 内容变更需等 Actions 构建完成（约 2-3 分钟），不像 Vercel ISR 那样近实时                               |
| 首次手动设置  | GitHub Pages 的 Source 必须由管理员在仓库设置中切换，工作流无法自行开启                                |
| 产物体积      | 静态产物约 118 MB（含 672 个页面与 RSC 数据），超出 GitHub Pages 1 GB 限制尚远                         |
| 本地验证      | 本地需临时移出两个 API 目录并清理旧 `.next-*/types` 缓存才能完整静态导出；CI 为干净 checkout，无此问题 |

## 备选方案

| 方案                               | 否决原因                                                       |
| ---------------------------------- | -------------------------------------------------------------- |
| 把两个动态 API 改成 `force-static` | 查询参数在静态化后失效，返回固定列表会误导第三调用方           |
| 用 `pageExtensions` 排除 route.ts  | 影响所有页面文件命名，侵入性远大于 CI 阶段移除两个目录         |
| 上传默认 `out/` 目录               | 实测自定义 distDir 下产物不在 `out/`，会导致上传步骤找不到文件 |
| 用第三方 Pages 部署动作            | 官方动作已足够，引入外部 token 反而增加维护成本                |
