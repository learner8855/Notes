/* Refuses known AI crawlers, AI fetch tools and simple scrapers. This works on the name a client
 * reports, so it does not stop someone using a normal browser; sign-in and database rules protect data. */
const BOTS = /GPTBot|OAI-SearchBot|ChatGPT-User|ClaudeBot|Claude-User|Claude-SearchBot|anthropic-ai|PerplexityBot|Perplexity-User|Google-Extended|GoogleOther|CCBot|Bytespider|Amazonbot|Applebot-Extended|meta-externalagent|meta-externalfetcher|FacebookBot|cohere-ai|Diffbot|omgili|YouBot|DuckAssistBot|MistralAI-User|AI2Bot|Timpibot|PetalBot|SemrushBot|AhrefsBot|HTTrack|wget|curl\/|python-requests|python-httpx|aiohttp|scrapy|Go-http-client|node-fetch|HeadlessChrome|PhantomJS/i;

export default function middleware(request) {
  if (new URL(request.url).pathname === '/robots.txt') return;
  const ua = request.headers.get('user-agent') || '';
  if (!ua || BOTS.test(ua)) return new Response('Not available.', { status: 403 });
}

export const config = { matcher: '/:path*' };
