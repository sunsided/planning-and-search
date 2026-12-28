import { SITE_URL } from '#lib/site.js';

// Everything may be crawled; the file points crawlers at the sitemap and llms.txt.
export const prerender = true;

export function GET() {
	return new Response(
		`User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n# For language models: ${SITE_URL}/llms.txt\n`,
		{ headers: { 'Content-Type': 'text/plain; charset=utf-8' } }
	);
}
