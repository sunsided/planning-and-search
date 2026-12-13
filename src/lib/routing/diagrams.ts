// Which router of the npm package @sunsided/connector-routing an algorithm page runs, and the
// diagrams it runs on: boxes, and edges between them. The package itself chooses the ports
// on the boxes (assignPorts), so that every page routes between the same ports. Plain code,
// without the package: the page imports it.

import { literal } from '../literal.ts';

export interface Box {
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface Diagram {
	name: string;
	/** Integers, as the package needs; y grows down. */
	boxes: Box[];
	/** Pairs of indices into `boxes`. */
	edges: [number, number][];
	/** The box that the page of incremental routing adds, where it is in the way. */
	added: Box;
}

/**
 * What a page shows, as calls of the package:
 * - `single`: `route` for one connector after the other.
 * - `rounds`: each connector on its own, then `routeAll` stopped after 1, 2, … rounds.
 * - `crossings`: each connector on its own, then `reduceCrossings`.
 * - `nudge`: `routeAll`, then `nudge`.
 * - `pipeline`: the steps of `draw`: `assignPorts`, `routeAll`, `reduceCrossings`, `nudge`.
 * - `hyperedges`: `routeHyperedges` without and with its improvement.
 * - `sleeve`: `sleeveRoutes`, one connector after the other.
 * - `polyline`: a `PolylineRouter`, with a box added and taken away again.
 */
export type Stage =
	'single' | 'rounds' | 'crossings' | 'nudge' | 'pipeline' | 'hyperedges' | 'sleeve' | 'polyline';

export interface RoutingRun {
	stage: Stage;
	/** For the call that the stage names. */
	options: Record<string, unknown>;
	/** What to look for; inline rich text. */
	hint: string;
	/** The name of the diagram the page opens with. Default: the first. */
	opens?: string;
}

const box = (x: number, y: number, width = 60, height = 40): Box => ({ x, y, width, height });

/** The first is the one a page opens with, unless a run names another. */
export const DIAGRAMS: Diagram[] = [
	{
		name: 'Tangle',
		boxes: [
			box(190, 50, 50, 30),
			box(110, 180),
			box(220, 0, 40, 30),
			box(50, 100, 50, 40),
			box(0, 10, 70, 40),
			box(90, 10, 50, 40)
		],
		edges: [
			[0, 1],
			[2, 0],
			[0, 2],
			[0, 4],
			[3, 0],
			[0, 3],
			[1, 4]
		],
		added: box(120, 100, 40, 40)
	},
	{
		name: 'Corridor',
		// Two rows of boxes with a gap of 12 between them: room for few routes side by side.
		boxes: [0, 80, 160, 240].flatMap((x) => [box(x, 0), box(x, 52)]),
		edges: [
			[0, 7],
			[2, 5],
			[4, 3],
			[6, 1],
			[0, 5],
			[2, 7]
		],
		added: box(100, 40, 40, 12)
	},
	{
		name: 'Hub',
		boxes: [box(160, 140), box(0, 0), box(320, 0), box(0, 280), box(320, 280), box(160, 0, 60, 30)],
		edges: [
			[0, 1],
			[0, 2],
			[0, 3],
			[0, 4],
			[1, 4],
			[2, 3],
			[5, 3]
		],
		added: box(120, 100, 40, 40)
	}
];

/** The nets of the page of hyperedges: a box with two edges or more, and their other ends. */
export function nets(d: Diagram): number[][] {
	const from = new Map<number, number[]>();
	d.edges.forEach(([source], i) => from.set(source, [...(from.get(source) ?? [2 * i]), 2 * i + 1]));
	return [...from.values()].filter((net) => net.length >= 3);
}

// Parallel routes need 8 apart: the corridor then has room for one, and routes compete for it.
const SEPARATION = { separation: 8 };

export const RUNS: Record<string, RoutingRun> = {
	'a-star': {
		stage: 'single',
		options: {},
		hint: 'One connector at a time, each the shortest route with the fewest bends among those, as if it were alone: routes may cross and lie on top of each other.'
	},
	'orthogonal-visibility-graph': {
		stage: 'single',
		options: { objective: 'fewestBendsThenShortest' },
		hint: 'The routes run on the lines that leave the corners of the boxes and the ports, and A* searches that graph; here for the fewest bends first, then the shortest route.'
	},
	'1-bend-visibility-graph': {
		stage: 'single',
		options: { search: 'oneBend' },
		hint: 'Only routes that hug the boxes are searched. That can miss the best route; on these diagrams it finds routes as good as the full search.'
	},
	pathfinder: {
		stage: 'rounds',
		options: SEPARATION,
		opens: 'Corridor',
		hint: 'Routed on their own, the connectors crowd the corridor between the rows. Each round reroutes all of them, and a crowded channel costs more than in the round before, until every channel has room.'
	},
	'rip-up-and-reroute': {
		stage: 'rounds',
		options: SEPARATION,
		opens: 'Corridor',
		hint: 'The routes that use a channel without room are ripped up and routed again around the crowding. The notes name the connectors whose route changed.'
	},
	'crossing-reduction': {
		stage: 'crossings',
		options: {},
		hint: 'Two routes that cross more than once swap the stretch between two crossings, so that a crossing remains only where the ports demand one.'
	},
	nudging: {
		stage: 'nudge',
		options: SEPARATION,
		opens: 'Corridor',
		hint: 'After routing, routes in the same channel lie on top of each other. Nudging moves their segments apart, as evenly as the room allows, and centres them between the boxes.'
	},
	vpsc: {
		stage: 'nudge',
		options: { ...SEPARATION, placement: 'project' },
		opens: 'Corridor',
		hint: 'The same separation as on the page of nudging, but each segment moves as little as possible: the least-squares projection onto the separation constraints.'
	},
	'orthogonal-drawing-pipeline': {
		stage: 'pipeline',
		options: {},
		hint: 'The steps that `draw` takes in one call, one by one: choose the ports, route all connectors together, remove crossings, separate the routes.'
	},
	'orthogonal-hyperedge-routing': {
		stage: 'hyperedges',
		options: {},
		hint: 'A box with several edges gets one tree for all of them instead of a route each. The second frame shifts segments where that makes a tree shorter or saves a bend.'
	},
	'sleeve-routing': {
		stage: 'sleeve',
		options: {},
		hint: 'Routes at any angle: the shortest way through the triangles between the boxes, pulled tight like a string.'
	},
	'incremental-poly-line-routing': {
		stage: 'polyline',
		options: {},
		hint: 'Shortest routes at any angle. Then a box is added in the way: only the routes it blocks are routed again. When it goes, the router names the routes that may get shorter.'
	}
};

/** The diagram a page opens with. */
export const opening = (run: RoutingRun) =>
	DIAGRAMS.find((d) => d.name === run.opens) ?? DIAGRAMS[0];

/** The program that does what the page does, to copy. */
export function program({ stage, options }: RoutingRun, d: Diagram): string {
	const boxes = d.boxes.map((b) => `\t${literal(b)}`).join(',\n');
	const edges = JSON.stringify(d.edges).replace(/,/g, ', ');
	const opts = Object.keys(options).length ? `, ${literal(options)}` : '';
	const scene = `// The ports that draw would choose, two per edge.
const ports = assignPorts(boxes, edges).flatMap((e) => [e.source, e.target]);
const scene = { obstacles: boxes, ports };
const connectors = edges.map((_, i) => ({ source: 2 * i, target: 2 * i + 1 }));
`;
	const [imports, body] = {
		single: [
			['assignPorts', 'route'],
			`${scene}const routes = connectors.map((c) => route(scene, c${opts}));`
		],
		rounds: [
			['assignPorts', 'routeAll'],
			`${scene}const { routes, iterations, overuse } = routeAll(scene, connectors${opts});`
		],
		crossings: [
			['assignPorts', 'reduceCrossings', 'route'],
			`${scene}const alone = connectors.map((c) => route(scene, c).points);
const routes = reduceCrossings(scene, alone);`
		],
		nudge: [
			['assignPorts', 'nudge', 'routeAll'],
			`${scene}const routed = routeAll(scene, connectors, ${literal({ separation: options.separation })}).routes.map((r) => r.points);
const { routes, overlaps } = nudge(scene, routed${opts});`
		],
		pipeline: [
			['draw'],
			`// One call; the page shows its steps assignPorts, routeAll, reduceCrossings and nudge.
const { routes, crossings } = draw(boxes, edges);`
		],
		hyperedges: [
			['assignPorts', 'routeHyperedges'],
			`${scene}// One net per box with two edges or more: its first port and the other ends.
const nets = ${JSON.stringify(nets(d)).replace(/,/g, ', ')};
const { trees: routes } = routeHyperedges(scene, nets);`
		],
		sleeve: [
			['assignPorts', 'sleeveRoutes'],
			`const ends = assignPorts(boxes, edges).map((e) => [e.source.point, e.target.point]);
const routes = sleeveRoutes(boxes, ends);`
		],
		polyline: [
			['PolylineRouter', 'assignPorts'],
			`const router = new PolylineRouter();
boxes.forEach((b) => router.addObstacle(b));
const ids = assignPorts(boxes, edges).map((e) => router.addConnector(e.source.point, e.target.point));
const added = router.addObstacle(${literal(d.added)});
added.invalidated.forEach((id) => router.reroute(id));
const routes = ids.map((id) => router.route(id));
router.free();`
		]
	}[stage];
	return `// npm install @sunsided/connector-routing
import { ${(imports as string[]).join(', ')} } from '@sunsided/connector-routing';

const boxes = [
${boxes}
];
// Each edge connects two boxes, by their indices.
const edges = ${edges};
${body}
console.log(routes);`;
}
