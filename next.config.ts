import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: true,
  // Force-inline analytics env vars into the client bundle. The automatic
  // NEXT_PUBLIC_* substitution wasn't reaching the AnalyticsClient module
  // (compiled chunks contain a runtime `process.env.NEXT_PUBLIC_POSTHOG_KEY`
  // lookup instead of the value), so initAnalytics never saw the key.
  // Explicit `env` config is the reliable substitution path.
  //
  // KEY: empty string is correct when unset — isAnalyticsEnabled() treats ""
  // as disabled, so the app keeps booting without PostHog. Using `||` (not
  // `??`) keeps that semantics under an explicit empty-string Railway env.
  // HOST: real default lives here. If left empty, posthog-js resolves /e/,
  // /flags/, /array/... against the app's own origin and 404s. Inline the EU
  // host so a missing Railway env var can never silently break analytics again.
  env: {
    NEXT_PUBLIC_POSTHOG_KEY: process.env.NEXT_PUBLIC_POSTHOG_KEY || "",
    NEXT_PUBLIC_POSTHOG_HOST:
      process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://eu.i.posthog.com",
  },
  // Server actions aceitam 1 MB por padrão no Next 15. Currículo em PDF com
  // foto passa disso com facilidade, e o estouro acontece ANTES da action
  // rodar: o formulário anônimo (/analise-ats-gratis) não tinha como devolver
  // `state.error`, então o usuário via literalmente nada acontecer. 5mb alinha
  // com o limite que o produto já valida e anuncia no upload logado
  // (`prep/new/cv-actions.ts`) e no `MAX_UPLOAD_BYTES` de `lib/anon-ats/core`.
  experimental: {
    serverActions: { bodySizeLimit: "5mb" },
  },
  // pdf-parse v2 bundles its PDF.js worker as a sibling pdf.worker.mjs file.
  // Next's tracer doesn't copy it into .next/server, so we mark it external
  // and let runtime Node resolve it from node_modules.
  serverExternalPackages: ["pdf-parse"],
  // Copy the worker into the standalone output so Railway can find it.
  // pdfjs-dist's legacy build dynamically requires @napi-rs/canvas to polyfill
  // DOMMatrix/ImageData/Path2D. Without these globals, parsing PDFs that touch
  // any vector/transform path throws ReferenceError: DOMMatrix is not defined.
  outputFileTracingIncludes: {
    "/prep/new": [
      "./node_modules/.pnpm/pdf-parse@*/node_modules/pdf-parse/dist/**",
      "./node_modules/.pnpm/pdfjs-dist@*/node_modules/pdfjs-dist/build/**",
      "./node_modules/.pnpm/pdfjs-dist@*/node_modules/pdfjs-dist/legacy/build/**",
      "./node_modules/.pnpm/@napi-rs+canvas@*/node_modules/@napi-rs/canvas/**",
      "./node_modules/.pnpm/@napi-rs+canvas-*/node_modules/@napi-rs/canvas-*/**",
    ],
  },
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.prepavaga.com.br" }],
        destination: "https://prepavaga.com.br/:path*",
        permanent: true,
      },
      // /blog was never a route here, but GSC reported a 404 — some external
      // link or cached redirect pointed there. Permanent redirect to /artigos
      // captures any residual traffic and clears the 404.
      {
        source: "/blog",
        destination: "/artigos",
        permanent: true,
      },
      {
        source: "/blog/:path*",
        destination: "/artigos/:path*",
        permanent: true,
      },
      // GSC reportou 404 em /contato (nunca existiu — Google adivinhou o
      // path ou achou link externo). /sobre tem a seção de contato. Os
      // outros 404s do GSC (/$ e /mês) são lixo de parsing de texto
      // ("R$ X/mês" nos artigos) — 404 é a resposta correta pra esses.
      {
        source: "/contato",
        destination: "/sobre",
        permanent: true,
      },
      // Programa de parceiros pausado ("por enquanto"). Front-end desligado:
      // as rotas públicas redirecionam pra home. Backend (tabelas, webhook,
      // clawback, admin/affiliates) fica intacto pra reativar sem esforço —
      // basta remover estes 2 blocos e o link no AvatarMenu. Temporary (307)
      // porque a pausa é reversível, não uma remoção definitiva.
      {
        source: "/parceiros",
        destination: "/",
        permanent: false,
      },
      {
        source: "/partner",
        destination: "/",
        permanent: false,
      },
    ];
  },
  async headers() {
    // Baseline security headers. CSP is intentionally permissive for now
    // (allows Supabase + Asaas + Google Fonts + Jina Reader + inline next-auth
    // chunks). Tighten by adding nonces on a separate pass once we have
    // Sentry / Plausible wired so we know all script origins.
    const csp = [
      "default-src 'self'",
      // 'unsafe-inline' for Next 15 inline RSC payload + Tailwind runtime;
      // 'unsafe-eval' for the dev hot reload (no-op in prod build).
      // *.posthog.com / *.i.posthog.com: posthog-js lazy-loads remote scripts
      // (array/<token>/config.js, static/surveys.js) from eu-assets.i.posthog.com.
      // Without these the SDK boots but the remote config + surveys extension
      // are CSP-blocked. connect-src already allows the same hosts for /e/ /flags/.
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://*.posthog.com https://*.i.posthog.com",
      "style-src 'self' 'unsafe-inline' fonts.googleapis.com",
      "font-src 'self' fonts.gstatic.com data:",
      "img-src 'self' data: blob: https://*.supabase.co https://www.gravatar.com https://secure.gravatar.com",
      // Supabase auth + REST + storage. Asaas iframes/redirects (sandbox + prod).
      // r.jina.ai for JD URL fetcher. Google Generative AI for client streaming
      // (we don't use it from client today, kept for future). viacep.com.br
      // for CEP lookup (auto-fill endereço no signup + AddressDialog).
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.asaas.com https://sandbox.asaas.com https://r.jina.ai https://generativelanguage.googleapis.com https://*.posthog.com https://*.i.posthog.com https://viacep.com.br",
      "frame-src 'self' https://*.asaas.com",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self' https://*.asaas.com",
      "object-src 'none'",
      "upgrade-insecure-requests",
    ].join("; ");

    return [
      // O vídeo do hero tem o nome versionado (hero-v1.mp4): trocar o arquivo
      // significa trocar o nome, então o cache pode ser longo e imutável. Sem
      // isto o Next serve arquivos de public/ com cache curto e 4,6 MB voltam
      // a ser validados a cada visita.
      {
        source: "/video/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      // Imagens de compartilhamento (Open Graph) não devem entrar no índice
      // do Google: o GSC as listava como "rastreada, mas não indexada".
      // Redes sociais ignoram X-Robots-Tag, então o preview segue funcionando.
      {
        source: "/:path*/opengraph-image",
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
      {
        source: "/opengraph-image",
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
      // Arquivos de fonte (.woff2) também apareciam no GSC como "rastreada,
      // mas não indexada". São recursos de renderização, não páginas: noindex
      // limpa o relatório sem impedir o Googlebot de baixá-los para renderizar.
      {
        source: "/_next/static/media/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains; preload",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            // Disable APIs we never use. Keeps third-party iframes (Asaas
            // checkout) from silently asking for cam/mic/geo.
            value:
              "camera=(), microphone=(), geolocation=(), payment=(self), interest-cohort=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
