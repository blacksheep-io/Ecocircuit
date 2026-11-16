import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        {key: "X-Content-Type-Options", value: "nosniff"},
        {key: "Referrer-Policy", value: "same-origin"},
        {key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()"},
        {key: "Content-Security-Policy", value: "object-src 'none'; base-uri 'self'; form-action 'self'"},
      ],
    }];
  },
};

export default nextConfig;
