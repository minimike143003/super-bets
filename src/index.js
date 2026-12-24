const NEWS_QUERIES = {
  all: "desporto Portugal futebol basquetebol ténis notícias",
  football: "futebol português Liga Portugal notícias",
  basketball: "basquetebol Portugal NBA EuroLeague Liga Betclic notícias",
  tennis: "ténis Portugal ATP WTA Nuno Borges Francisco Cabral notícias",
  formula1: "Fórmula 1 F1 notícias Portugal",
  other: "andebol voleibol ciclismo atletismo rugby Portugal notícias"
};

const ALLOWED = new Set(Object.keys(NEWS_QUERIES));
const REFRESH_AFTER_MS = 120000;

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=60, s-maxage=180, stale-while-revalidate=300",
      ...extraHeaders
    }
  });
}

function decodeEntities(value) {
  return String(value || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'");
}

function readTag(xml, tag) {
  const match = xml.match(new RegExp("<" + tag + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + tag + ">", "i"));
  return match ? decodeEntities(match[1]).trim() : "";
}

function plainText(value, maxLength = 220) {
  return decodeEntities(value)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function parseFeed(xml) {
  const blocks = xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) || [];
  const items = [];
  for (const block of blocks) {
    const title = plainText(readTag(block, "title"), 180);
    const description = readTag(block, "description");
    const contentEncoded = readTag(block, "content:encoded");
    const link = readTag(block, "link");
    const pubDate = readTag(block, "pubDate");
    const source = plainText(readTag(block, "source"), 80) || "Google Notícias";

    // Try common RSS image locations before falling back to an article preview.
    const imageCandidates = [
      description.match(/<img[^>]+(?:src|data-src)=["']([^"']+)["']/i)?.[1],
      contentEncoded.match(/<img[^>]+(?:src|data-src)=["']([^"']+)["']/i)?.[1],
      block.match(/<(?:media:content|media:thumbnail)[^>]+url=["']([^"']+)["']/i)?.[1],
      block.match(/<enclosure[^>]+url=["']([^"']+)["'][^>]*(?:type=["']image\/[^"']+["'])?/i)?.[1]
    ].filter(Boolean);
    let image = "";
    for (const candidateUrl of imageCandidates) {
      try {
        const candidate = new URL(decodeEntities(candidateUrl));
        if (candidate.protocol === "https:") {
          image = candidate.href;
          break;
        }
      } catch (_) {}
    }
    let safeLink = "";
    try {
      const candidate = new URL(link);
      if (candidate.protocol === "https:") safeLink = candidate.href;
    } catch (_) {}
    if (!title || !safeLink) continue;
    const parsedDate = new Date(pubDate);
    items.push({
      title,
      summary: plainText(description, 180),
      image,
      source,
      date: Number.isNaN(parsedDate.getTime())
        ? "Recente"
        : parsedDate.toLocaleString("pt-PT", {
            day: "2-digit", month: "2-digit",
            hour: "2-digit", minute: "2-digit",
            timeZone: "Europe/Lisbon"
          }),
      link: safeLink
    });
    if (items.length >= 100) break;
  }
  return [...new Map(items.map(item => [item.link, item])).values()];
}

async function fetchFreshNews(category, cache, cacheKey) {
  const googleUrl = "https://news.google.com/rss/search?q=" +
    encodeURIComponent(NEWS_QUERIES[category]) +
    "&hl=pt-PT&gl=PT&ceid=PT:pt-PT";

  const localFeeds = [
    "https://www.abola.pt/rss-articles.xml",
    "https://www.record.pt/rss/",
    "https://maisfutebol.iol.pt/rss.xml",
    "https://www.rtp.pt/noticias/rss/desporto"
  ];
  const keywords = {
    basketball: /basquetebol|basketball|nba|euroleague|liga betclic/i,
    tennis: /t[eé]nis|tennis|tenistas?|atp|wta|grand slam|roland garros|wimbledon|raquete|davis cup|billie jean king cup/i,
    formula1: /f[oó]rmula\s*1|formula\s*1|\bf1\b|grande pr[eé]mio|mclaren|ferrari|red bull racing/i,
    other: /andebol|voleibol|ciclismo|atletismo|rugby|surf|nata[cç][aã]o|motogp/i
  };

  async function getFeed(url) {
    const response = await fetch(url, {
      headers: { "Accept": "application/rss+xml, application/xml, text/xml" },
      signal: AbortSignal.timeout(6500)
    });
    if (!response.ok) throw new Error("RSS HTTP " + response.status);
    const xml = await response.text();
    if (!/<(?:rss|feed)[\s>]/i.test(xml)) throw new Error("Feed RSS inválido");
    return parseFeed(xml);
  }

  let items = [];
  try {
    // Google News is configured for Portugal/Portuguese for every category.
    items = await getFeed(googleUrl);
  } catch (_) {
    const results = await Promise.allSettled(localFeeds.map(getFeed));
    items = results.filter(result => result.status === "fulfilled").flatMap(result => result.value);
  }
  if (category === "tennis") {
    try {
      const tennisFeed = await getFeed("https://www.centralnoticias.pt/?cat=19&feed=rss2");
      items = items.concat(tennisFeed);
    } catch (_) {}
  }
  if (category !== "all" && category !== "football") {
    const matcher = keywords[category];
    if (matcher) items = items.filter(item => matcher.test(item.title + " " + item.summary));
  }
  items = [...new Map(items.map(item => [item.link, item])).values()]
    .sort((a, b) => {
      const da = Date.parse(a.date);
      const db = Date.parse(b.date);
      return (Number.isNaN(db) ? 0 : db) - (Number.isNaN(da) ? 0 : da);
    })
    .slice(0, 12);
  if (!items.length) throw new Error("As fontes alternativas não devolveram notícias para esta modalidade.");

  const response = json({ category, items, updatedAt: new Date().toISOString() }, 200, {
    "X-News-Cached-At": String(Date.now())
  });
  await cache.put(cacheKey, response.clone());
  return response;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/news") {
      return env.ASSETS.fetch(request);
    }
    if (request.method !== "GET") {
      return json({ error: "Método não permitido." }, 405, { "Allow": "GET" });
    }
    const requested = (url.searchParams.get("category") || "all").toLowerCase();
    const category = ALLOWED.has(requested) ? requested : "all";
    const cache = caches.default;
    const cacheUrl = new URL("/api/news?category=" + category, url.origin);
    const cacheKey = new Request(cacheUrl.toString(), { method: "GET" });

    try {
      const cached = await cache.match(cacheKey);
      if (cached) {
        const cachedAt = Number(cached.headers.get("X-News-Cached-At") || 0);
        if (cachedAt && Date.now() - cachedAt > REFRESH_AFTER_MS) {
          ctx.waitUntil(fetchFreshNews(category, cache, cacheKey).catch(() => {}));
        }
        return new Response(cached.body, {
          status: cached.status,
          headers: new Headers(cached.headers)
        });
      }
      return await fetchFreshNews(category, cache, cacheKey);
    } catch (error) {
      return json({ error: "Notícias temporariamente indisponíveis.", detail: error.message }, 502, {
        "Cache-Control": "no-store"
      });
    }
  }
};
