import { SITE_NAME } from "@/lib/site";

function storeIcons(storeSlug: string) {
  if (storeSlug === "acai") {
    return [
      {
        src: "/stores/acai-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/stores/acai.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ];
  }
  return [
    {
      src: "/icon-192.png",
      sizes: "192x192",
      type: "image/png",
      purpose: "any",
    },
    {
      src: "/icon-512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "any",
    },
  ];
}

export async function GET(
  request: Request,
  context: { params: Promise<{ storeSlug: string }> },
) {
  const { storeSlug } = await context.params;
  const start = `/${storeSlug}/admin`;
  const manifestUrl = new URL(request.url).href;
  const manifest = {
    id: start,
    name: `Cozinha · ${SITE_NAME}`,
    short_name: "Cozinha",
    description: "Painel da loja: pedidos, som e notificações da cozinha.",
    start_url: start,
    scope: start,
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    background_color: "#0f172a",
    theme_color: "#0f172a",
    lang: "pt-BR",
    related_applications: [
      {
        platform: "webapp",
        url: manifestUrl,
      },
    ],
    icons: storeIcons(storeSlug),
  };
  return new Response(JSON.stringify(manifest), {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
