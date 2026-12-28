import readmes from '#lib/data/readmes.json' with { type: 'json' };
import { entries } from '#lib/search-index.js';
import { withReadmes } from '#lib/search.js';

// The palette's index, fetched when it first opens. Hrefs are absolute paths, since the
// file is read from every page depth.
export const prerender = true;

export function GET() {
	const index = withReadmes(
		entries({
			crate: (name) => `/crates/${name}/`,
			category: (slug) => `/#${slug}`,
			algorithm: (slug) => `/algorithms/${slug}/`
		}),
		readmes
	);
	return new Response(JSON.stringify(index), { headers: { 'Content-Type': 'application/json' } });
}
