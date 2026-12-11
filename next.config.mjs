/** @type {import('next').NextConfig} */
const nextConfig = {
  // 生成自包含的 standalone 产物，便于容器与云平台直接运行
  output: "standalone",
  // 云端 standalone 运行环境不预装 sharp，关闭图片优化以避免运行时缺依赖
  images: { unoptimized: true },
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  experimental: {
    // Prisma / bcrypt 为服务端原生依赖，不参与前端打包
    serverComponentsExternalPackages: [
      "@prisma/client",
      "bcryptjs",
      "pdf-parse",
      "mammoth",
    ],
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
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
