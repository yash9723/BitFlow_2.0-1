const path = require("path");

// Pair mode's sync server (lib/pair-server.ts): the browser opens a WebSocket to the backend.
const pairSyncOrigin = (() => {
  try { const u = new URL(process.env.PAIR_SYNC_URL || process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || ""); return ` wss://${u.host}`; }
  catch { return ""; }
})();

// ─────────────────────────────────────────────────────────────────────────
// Security Headers, on every response served by Next.js.
// frameAncestors is "'none'" everywhere except /embed/*, the read-only player that other sites
// put in an <iframe> (app/embed/[id]/page.tsx): it shows public code and needs no session.
// ─────────────────────────────────────────────────────────────────────────
function securityHeaders(frameAncestors) {
  return [
    // Blocks the page from being embedded in an iframe (clickjacking); /embed relies on CSP frame-ancestors alone
    ...(frameAncestors === "'none'" ? [{ key: "X-Frame-Options", value: "DENY" }]
      : frameAncestors === "'self'" ? [{ key: "X-Frame-Options", value: "SAMEORIGIN" }] : []),
    // Stops browsers from guessing the MIME type (MIME-sniffing attacks)
    { key: "X-Content-Type-Options", value: "nosniff" },
    // Limits referrer info sent to external sites
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    // Prevents browsers from storing sensitive data
    { key: "X-DNS-Prefetch-Control", value: "on" },
    // Disallow reading sensitive hardware APIs
    {
      key: "Permissions-Policy",
      // usb / serial: flashing a real FPGA board and its serial port (lib/synth/flash.ts, lib/webserial.ts)
      value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(self), serial=(self)",
    },
    // Force HTTPS for 1 year (only effective in production over HTTPS)
    {
      key: "Strict-Transport-Security",
      value: "max-age=31536000; includeSubDomains; preload",
    },
    // Content Security Policy — restrict what resources can load
    // 'unsafe-inline' needed for Monaco Editor inline styles; tighten later
    {
      key: "Content-Security-Policy",
      value: [
        "default-src 'self'",
        // Monaco is self-hosted under /monaco (no CDN needed)
        // jsDelivr: YoWASP Yosys (WebAssembly) for synthesis in the browser (lib/synth/worker.ts)
        // Google Analytics (components/Analytics.tsx) loads only after the visitor accepts the banner
        "script-src 'self' 'unsafe-eval' 'unsafe-inline' blob: https://cdn.jsdelivr.net https://www.googletagmanager.com",
        "style-src 'self' 'unsafe-inline'",
        "font-src 'self' data:",   // fonts are self-hosted (lib/fonts.ts)
        "img-src 'self' data: blob: https://www.googletagmanager.com https://*.google-analytics.com",
        // Simulation + AI calls go through our own /api routes (server-side);
        // jsDelivr serves the YoWASP WebAssembly files
        `connect-src 'self' blob:${pairSyncOrigin} https://cdn.jsdelivr.net https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com`,
        "worker-src 'self' blob:",
        // Academy videos (public/academy/video) and their captions, built in the page from lib/academy/videos.ts
        "media-src 'self' blob:",
        `frame-ancestors ${frameAncestors}`,
      ].join("; "),
    },
  ];
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",   // a second build beside a running dev server
  // No source maps in production: the shipped JS stays minified (scripts/check-bundle-leaks.ts).
  productionBrowserSourceMaps: false,
  poweredByHeader: false,

  async headers() {
    return [
      // Every page but /embed/*: never framed. (scripts/share.check.ts checks both rules.)
      { source: "/((?!embed/).*)", headers: securityHeaders("'none'") },
      { source: "/embed/:path*", headers: securityHeaders("*") },
      // The service worker (public/sw.js): always checked, so an update reaches everyone on their next visit.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
      // Gowin chip databases (scripts/vendor-gowin.mjs): the path names the tool version, so they never change
      { source: "/fpga/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      // openFPGALoader (scripts/vendor-openfpgaloader.mjs), same: versioned path
      { source: "/vendor/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/analog/:file(spice|models).bin", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
      // The simulator that runs in the browser: its addresses carry a version (lib/sim/icarus.worker.ts), so they never change
      { source: "/iverilog/:path*", has: [{ type: "query", key: "v" }], headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      // The code editor: a week, so an updated one still arrives.
      { source: "/monaco/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] },
      { source: "/pyodide/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      // Board Lab 3D models (scripts/board-models.mjs): a week, so a rebuilt model still arrives.
      { source: "/models/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] },
      // Email frame pictures and the heading font, loaded by mail clients from other origins (fonts need CORS).
      { source: "/email/:path*", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }, { key: "Cache-Control", value: "public, max-age=86400" }] },
      // /flash: cross-origin isolated, so openFPGALoader's WebAssembly threads get SharedArrayBuffer.
      // credentialless (not require-corp) still lets cross-origin scripts like analytics load, without cookies.
      {
        source: "/flash",
        headers: [
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Embedder-Policy", value: "credentialless" },
        ],
      },
    ];
  },

  // Old /learn/<slug> problem links: a permanent redirect at the edge (a redirect() in the page
  // can only happen after the client-side gate has started streaming, which makes it a 200)
  async redirects() {
    return [{ source: "/learn/:slug((?!roadmap$)[^/]+)", destination: "/problems/:slug", permanent: true }];
  },

  // The credential-signing public key at its conventional address (app/api/credentials/jwks/route.ts).
  async rewrites() {
    // Someone without a session gets the copy of these pages that was built ahead of time (app/visitor/), served from
    // near them instead of from the server. With one, nothing changes: the page itself still checks who it is.
    const visitor = (path) => ({ source: path, missing: [{ type: "cookie", key: "bitflow_session" }], destination: `/visitor${path}` });
    return {
      beforeFiles: ["/problems", "/problems/:slug", "/sandbox", "/live"].map(visitor),
      afterFiles: [{ source: "/.well-known/jwks.json", destination: "/api/credentials/jwks" }],
    };
  },

  // elkjs (schematic/FSM layout in /api/synthesize) is a large prebuilt
  // bundle: load it from node_modules at runtime instead of re-bundling it.
  experimental: {
    serverComponentsExternalPackages: ["elkjs"],
    outputFileTracingIncludes: { "/api/analog/check": ["./public/analog/*.bin"] },      // the simulator our server checks analog answers with
  },

  // Proxy rewrites removed — simulation requests now go through
  // the authenticated server-side API route at /api/simulate

  // ─────────────────────────────────────────────────────────────────────────
  // Monaco Editor configuration
  // ─────────────────────────────────────────────────────────────────────────
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.externals = [
        ...(config.externals || []),
        { "monaco-editor": "monaco-editor" },
      ];
    }

    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      "@": path.resolve(__dirname),
    };

    return config;
  },
};

module.exports = nextConfig;
