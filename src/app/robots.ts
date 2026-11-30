import type { MetadataRoute } from 'next';

import { getSiteUrl } from '@/lib/seo';

/** GitHub Pages 静态导出要求 metadata 路由显式声明为静态（见 docs/adr/0011） */
export const dynamic = 'force-static';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/api/'] }],
    sitemap: `${getSiteUrl()}/sitemap.xml`,
    host: getSiteUrl(),
  };
}
