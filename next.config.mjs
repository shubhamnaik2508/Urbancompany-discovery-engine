/** @type {import('next').NextConfig} */
const nextConfig = { reactStrictMode: true, poweredByHeader: false, outputFileTracingIncludes: { "/api/analyze": ["./pipeline/codebook.json"] } };
export default nextConfig;
