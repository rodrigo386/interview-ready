import type { MetadataRoute } from "next";
import { getAllPosts } from "@/lib/blog/posts";
import { EXEMPLOS } from "@/lib/exemplos/data";

const SITE_URL = process.env.NEXT_PUBLIC_APP_URL ?? "https://prepavaga.com.br";

/**
 * `lastModified` só vai pro sitemap quando é uma data real de edição. Antes as
 * páginas estáticas usavam `new Date()`, ou seja, o horário do deploy: o Google
 * percebe que a data muda sem o conteúdo mudar e passa a ignorar o campo no
 * site inteiro. Sem a data é melhor que uma data falsa.
 */
function latestPostDate(
  posts: { publishedAt: string; updatedAt?: string }[],
): Date | undefined {
  const times = posts
    .map((p) => new Date(p.updatedAt ?? p.publishedAt).getTime())
    .filter((t) => !Number.isNaN(t));
  return times.length ? new Date(Math.max(...times)) : undefined;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const posts = await getAllPosts();

  return [
    {
      url: `${SITE_URL}/`,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${SITE_URL}/pricing`,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      // Ativo linkável — ferramenta grátis sem cadastro, prioridade acima
      // dos artigos que a linkam.
      url: `${SITE_URL}/analise-ats-gratis`,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/sobre`,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${SITE_URL}/exemplo`,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    ...EXEMPLOS.map((e) => ({
      url: `${SITE_URL}/exemplo/${e.slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    {
      url: `${SITE_URL}/signup`,
      changeFrequency: "yearly",
      priority: 0.6,
    },
    {
      url: `${SITE_URL}/termos`,
      changeFrequency: "monthly",
      priority: 0.3,
    },
    {
      url: `${SITE_URL}/privacidade`,
      changeFrequency: "monthly",
      priority: 0.3,
    },
    {
      url: `${SITE_URL}/lgpd`,
      changeFrequency: "monthly",
      priority: 0.3,
    },
    {
      url: `${SITE_URL}/artigos`,
      lastModified: latestPostDate(posts),
      changeFrequency: "weekly",
      priority: 0.7,
    },
    ...posts.map((p) => ({
      url: `${SITE_URL}/artigos/${p.slug}`,
      lastModified: new Date(p.updatedAt ?? p.publishedAt),
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
  ];
}
