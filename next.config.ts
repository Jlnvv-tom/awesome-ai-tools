import type { NextConfig } from 'next';

/**
 * GitHub Pages 静态镜像开关。
 *
 * GitHub Pages 只能托管静态文件，不支持 Edge Runtime 与动态 Route Handler；
 * 静态镜像下需由 CI 在构建前移除 `src/app/api/sites` 与 `src/app/api/categories`
 * （详见 .github/workflows/github-pages.yml 与 docs/adr/0011）。
 */
const isGitHubPages = process.env.GITHUB_PAGES === '1';
/** 项目站点部署在 `username.github.io/<repo>/` 子路径下，由工作流自动注入 */
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || undefined;

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // 允许通过环境变量切换构建输出目录（本地并行构建 / CI 缓存隔离）
  distDir: process.env.NEXT_DIST_DIR ?? '.next',
  output: isGitHubPages ? 'export' : undefined,
  basePath,
  images: {
    // 静态导出没有 Next 图片优化服务，改为直出原图
    unoptimized: isGitHubPages,
    remotePatterns: [
      { protocol: 'https', hostname: 'raw.githubusercontent.com' },
      { protocol: 'https', hostname: 'unpkg.com' },
      { protocol: 'https', hostname: 'registry.npmmirror.com' },
    ],
  },
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
};

export default nextConfig;
