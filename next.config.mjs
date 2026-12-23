/** @type {import('next').NextConfig} */
const isDev = process.env.NODE_ENV === "development";
// 仅在显式需要独立部署时生成 standalone 产物（云端/Serverless 可设置 NEXT_STANDALONE=1）；
// 本地运行、Docker、离线包使用 next start，不需要额外的 .next/standalone 拷贝
const isStandalone = process.env.NEXT_STANDALONE === "1";
// 开发模式需要允许 eval 以支持 HMR 与调试，生产环境保持严格 CSP
const scriptSrc = isDev ? "'self' 'unsafe-inline' 'unsafe-eval'" : "'self' 'unsafe-inline'";

const nextConfig = {
  // 按需生成自包含的 standalone 产物，避免本地每次构建都产生并清理上万份运行文件
  output: isStandalone ? "standalone" : undefined,
  // 云端 standalone 运行环境不预装 sharp，关闭图片优化以避免运行时缺依赖
  images: { unoptimized: true },
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  // Prisma / bcrypt 为服务端原生依赖，不参与前端打包
  serverExternalPackages: [
    "@prisma/client",
    "bcryptjs",
    "pdf-parse",
    "mammoth",
  ],
  experimental: {
    // 按需引入图标库，减小首屏 JS 体积
    optimizePackageImports: ["lucide-react"],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(self), geolocation=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
          { key: "X-DNS-Prefetch-Control", value: "off" },
          { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          {
            key: "Content-Security-Policy",
            value:
              `default-src 'self'; script-src ${scriptSrc}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'`,
          },
        ],
      },
    ];
  },
};

export default nextConfig;
