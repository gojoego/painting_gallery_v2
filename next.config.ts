import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: process.env.BUILD_STANDALONE === "1" ? "standalone" : undefined,
  // Allow multipart overhead for a 4 MiB image within Vercel's 4.5 MB limit.
  experimental: { serverActions: { bodySizeLimit: 4_400_000 } },
};

export default process.env.SENTRY_AUTH_TOKEN && process.env.SENTRY_ORG && process.env.SENTRY_PROJECT
  ? withSentryConfig(nextConfig, {
      silent: true, telemetry: false, buildTimeInstrumentation: false,
      sourcemaps: { delete: true },
    })
  : nextConfig;
