// Runs a router of the crate, compiled to WebAssembly. The build uses this for the run a page
// opens with, and worker.ts for the reader's own runs. Nothing else may import it.

import * as cr from '@sunsided/connector-routing';
import type { DiagramFrame, Trace } from '../traces/types.ts';
import { nets, type Box, type Diagram, type RoutingRun } from './diagrams.ts';

export interface Outcome {
	trace: Trace;
	summary: string;
}

type Rect = [number, number, number, number];
type Line = cr.Point[];

/** Room around the drawing, in its units. */
const MARGIN = 12;

const n = (x: number) => x.toLocaleString('en-US');
const times = (k: number, one: string, many = `${one}s`) => `${n(k)} ${k === 1 ? one : many}`;
const xy = ({ x, y }: cr.Point): [number, number] => [x, y];
const rect = (b: Box): Rect => [b.x, b.y, b.width, b.height];
const length = (route: Line) =>
	route.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - route[i].x, p.y - route[i].y), 0);
const bends = (route: Line) => Math.max(0, cr.simplify(route).length - 2);

/** The measures of orthogonal routes, for the notes and the summary. */
const measure = (routes: Line[]) =>
	`length ${n(Math.round(routes.reduce((s, r) => s + length(r), 0)))}, ${times(
		routes.reduce((s, r) => s + bends(r), 0),
		'bend'
	)}, ${times(cr.crossingPoints(routes).length, 'crossing')}`;

export function solve(run: RoutingRun, d: Diagram): Outcome {
	const ends = cr.assignPorts(d.boxes, d.edges);
	const ports = ends.flatMap((e) => [e.source, e.target]);
	const scene = { obstacles: d.boxes, ports };
	const connectors = d.edges.map((_, i) => ({ source: 2 * i, target: 2 * i + 1 }));
	const portPoints = ports.map((p) => xy(p.point));
	const frames: DiagramFrame[] = [];
	const show = (routes: (Line | undefined)[], note: string, added: Box | null = null) =>
		frames.push({
			routes: routes.flatMap((r, net) => (r ? [{ net, points: r.map(xy) }] : [])),
			ports: portPoints,
			crossings: cr.crossingPoints(routes.filter((r): r is Line => !!r)).map((c) => xy(c.at)),
			added: added && rect(added),
			note
		});
	const options = run.options;
	let summary = '';

	switch (run.stage) {
		case 'single': {
			const routes = connectors.map((c) => cr.route(scene, c, options).points);
			routes.forEach((_, k) =>
				show(routes.slice(0, k + 1), `Connector ${k + 1}: ${measure([routes[k]])}`)
			);
			summary = `${times(routes.length, 'route')}: ${measure(routes)}.`;
			if (options.search === 'oneBend') {
				const full = connectors.map((c) => cr.route(scene, c).points);
				summary += ` The full search: ${measure(full)}.`;
			}
			break;
		}
		case 'rounds': {
			const separation = Number(options.separation);
			const alone = connectors.map((c) => cr.route(scene, c).points);
			show(
				alone,
				`Each on its own: overuse ${cr.overuse(scene, alone, separation)}, ${measure(alone)}`
			);
			let before = alone;
			for (let round = 1; ; round++) {
				const r = cr.routeAll(scene, connectors, { ...options, maxIterations: round });
				const routes = r.routes.map((x) => x.points);
				const moved = routes.flatMap((x, i) =>
					JSON.stringify(x) === JSON.stringify(before[i]) ? [] : [i + 1]
				);
				show(
					routes,
					`Round ${round}: overuse ${r.overuse}, ${measure(routes)}${moved.length ? `; rerouted ${moved.join(', ')}` : ''}`
				);
				before = routes;
				if (r.iterations < round || r.overuse === 0 || round === 10) {
					summary = `After ${times(r.iterations, 'round')}: overuse ${r.overuse}, ${measure(routes)}. Routes still lie on top of each other until they are nudged.`;
					break;
				}
			}
			break;
		}
		case 'crossings': {
			const alone = connectors.map((c) => cr.route(scene, c).points);
			show(alone, `Each on its own: ${measure(alone)}`);
			const routes = cr.reduceCrossings(scene, alone).map((r) => r.points);
			show(routes, `Crossings reduced: ${measure(routes)}`);
			summary = `${times(cr.crossingPoints(alone).length, 'crossing')} before, ${times(cr.crossingPoints(routes).length, 'crossing')} after: ${measure(routes)}.`;
			break;
		}
		case 'nudge': {
			const routed = cr.routeAll(scene, connectors, { separation: options.separation as number });
			const routes = routed.routes.map((r) => r.points);
			show(routes, `Routed: ${measure(routes)}; routes on top of each other`);
			const nudged = cr.nudge(scene, routes, options);
			const gap = nudged.separation === undefined ? '' : `, at least ${nudged.separation} apart`;
			// Nudging keeps the number of points of each route: how far they moved, in all.
			const moved = nudged.routes
				.flatMap((r, i) =>
					r.map((p, k) => Math.abs(p.x - routes[i][k].x) + Math.abs(p.y - routes[i][k].y))
				)
				.reduce((a, b) => a + b, 0);
			show(
				nudged.routes,
				`Nudged: ${times(nudged.overlaps, 'overlap')} left${gap}; the points moved ${n(moved)}`
			);
			summary = `${times(nudged.overlaps, 'pair', 'pairs')} of segments still on top of each other${gap}; the points of the routes moved ${n(moved)} in all.`;
			break;
		}
		case 'pipeline': {
			show([], 'Ports chosen on the boxes');
			const routes = cr.routeAll(scene, connectors).routes.map((r) => r.points);
			show(routes, `Routed together: ${measure(routes)}`);
			const fewer = cr.reduceCrossings(scene, routes).map((r) => r.points);
			show(fewer, `Crossings reduced: ${measure(fewer)}`);
			const nudged = cr.nudge(scene, fewer);
			show(nudged.routes, `Separated: ${times(nudged.overlaps, 'overlap')} left`);
			const gap = nudged.separation === undefined ? '' : `, at least ${nudged.separation} apart`;
			summary = `After the four steps: ${measure(nudged.routes)}${gap}. draw takes them in one call.`;
			break;
		}
		case 'hyperedges': {
			const groups = nets(d);
			const trees = (improve: boolean) => cr.routeHyperedges(scene, groups, { improve }).trees;
			for (const improve of [false, true]) {
				const t = trees(improve);
				frames.push({
					routes: t.flatMap((tree, net) =>
						tree.segments.map(([a, b]) => ({ net, points: [xy(a), xy(b)] }))
					),
					ports: portPoints,
					crossings: [],
					added: null,
					note: `${improve ? 'Improved' : 'Built'}: ${times(t.length, 'tree')}, length ${n(t.reduce((s, x) => s + x.length, 0))}, ${times(
						t.reduce((s, x) => s + x.bends, 0),
						'bend'
					)}`
				});
			}
			summary = `${frames.at(-1)!.note.replace(/^Improved: /, '')}, against ${frames[0].note.replace(/^Built: [^,]+, /, '')} without the improvement.`;
			break;
		}
		case 'sleeve': {
			const routes = cr.sleeveRoutes(
				d.boxes,
				ends.map((e) => [e.source.point, e.target.point])
			);
			routes.forEach((_, k) =>
				show(
					routes.slice(0, k + 1).map((r) => r ?? undefined),
					`Connector ${k + 1}`
				)
			);
			const found = routes.filter((r): r is Line => !!r);
			const orthogonal = connectors
				.map((c) => cr.route(scene, c).length)
				.reduce((a, b) => a + b, 0);
			summary = `${times(found.length, 'route')}, length ${n(Math.round(found.reduce((s, r) => s + length(r), 0)))}, against ${n(orthogonal)} for the shortest orthogonal routes.`;
			break;
		}
		case 'polyline': {
			const router = new cr.PolylineRouter(options);
			try {
				d.boxes.forEach((b) => router.addObstacle(b));
				const ids = ends.map((e) => router.addConnector(e.source.point, e.target.point));
				const now = () => ids.map((id) => router.route(id));
				const total = () => n(Math.round(ids.reduce((s, id) => s + (router.cost(id) ?? 0), 0)));
				show(now(), `Routed: length ${total()}`);
				const added = router.addObstacle(d.added);
				const blocked = added.invalidated.map((id) => id + 1);
				show(
					now(),
					`A box added: it blocks ${blocked.length ? blocked.join(', ') : 'no route'}`,
					d.added
				);
				added.invalidated.forEach((id) => router.reroute(id));
				show(
					now(),
					`Rerouted ${blocked.length ? blocked.join(', ') : 'nothing'}: length ${total()}`,
					d.added
				);
				const removed = router.removeObstacle(added.id);
				removed.mayImprove.forEach((id) => router.reroute(id));
				const better = removed.mayImprove.map((id) => id + 1);
				show(
					now(),
					`The box removed: ${better.length ? `rerouted ${better.join(', ')}` : 'no route can get shorter'}; length ${total()}`
				);
				summary = `The added box blocked ${times(blocked.length, 'route')}; only ${blocked.length === 1 ? 'it was' : 'they were'} routed again.`;
			} finally {
				router.free();
			}
			break;
		}
	}
	const xs = d.boxes.flatMap((b) => [b.x, b.x + b.width]);
	const ys = d.boxes.flatMap((b) => [b.y, b.y + b.height]);
	for (const f of frames)
		for (const r of f.routes)
			for (const [x, y] of r.points) {
				xs.push(x);
				ys.push(y);
			}
	const [left, top] = [Math.min(...xs) - MARGIN, Math.min(...ys) - MARGIN];
	const view: Rect = [left, top, Math.max(...xs) + MARGIN - left, Math.max(...ys) + MARGIN - top];
	return {
		trace: {
			scene: { kind: 'diagram', boxes: d.boxes.map(rect), view },
			frames,
			legend: `${d.name}: ${times(d.boxes.length, 'box', 'boxes')} and ${times(d.edges.length, 'connector')}, ${run.stage === 'hyperedges' ? 'one colour per tree' : 'in one colour each'}.`,
			...(run.stage === 'polyline' && {
				key: [
					['closed', 'box'],
					['city', 'port'],
					['mud', 'added box']
				] as [string, string][]
			})
		},
		summary
	};
}
