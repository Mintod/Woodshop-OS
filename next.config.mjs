/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["@prisma/client", "web-push", "bcryptjs"],
  experimental: { serverActions: { bodySizeLimit: "8mb" } },
};
export default nextConfig;
