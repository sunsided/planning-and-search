import { CONTROL, LAYOUTS } from '#lib/evo/control.js';
import { PARETO } from '#lib/evo/fronts.js';
import { TOUR } from '#lib/evo/graphs.js';
import { ELITES, GP } from '#lib/evo/programs.js';
import { RUNS } from '#lib/evo/runs.js';
import { RUNS as GAMES } from '#lib/games/games.js';
import { RUNS as ROUTING } from '#lib/routing/diagrams.js';
import type {
	ArchiveFrame,
	ChartFrame,
	ControlFrame,
	ParetoFrame,
	PopulationFrame,
	TourFrame
} from '#lib/traces/types.js';
import type { Meta, StoryObj } from '@storybook/sveltekit';
import EvoRunner from './EvoRunner.svelte';

const meta = {
	title: 'Organisms/EvoRunner',
	component: EvoRunner,
	tags: ['autodocs']
} satisfies Meta<typeof EvoRunner>;
export default meta;
type Story = StoryObj<typeof meta>;

// A made-up run on a bowl, so that the story needs no WebAssembly until a function is picked.
const SIDE = 40;
const levels = Array.from({ length: SIDE * SIDE }, (_, k) =>
	Math.min(7, Math.floor(Math.hypot((k % SIDE) - 30, Math.floor(k / SIDE) - 10) / 5))
);
const frames: PopulationFrame[] = [0, 1, 2, 3].map((g) => ({
	points: Array.from({ length: 8 }, (_, i): [number, number] => [
		-1 + g * 0.45 + Math.cos(i) * (0.6 - g * 0.12),
		2 - g * 0.3 + Math.sin(i) * (0.6 - g * 0.12)
	]),
	best: [-1 + g * 0.45, 2 - g * 0.3],
	note: `Generation ${g + 1} · ${(g + 1) * 8} evaluations`
}));

/** Opens on a made-up run; the site opens on a run from the build. A function loads the real one. */
export const CmaEs: Story = {
	args: {
		demo: {
			task: 'optimize',
			slug: 'cma-es',
			run: RUNS['cma-es'],
			outcome: {
				trace: {
					scene: {
						kind: 'population',
						lower: [-2, -1],
						upper: [2, 3],
						levels,
						side: SIDE,
						optimum: [1, 1]
					},
					frames,
					legend: 'A made-up bowl.'
				},
				summary: 'Not run yet.'
			}
		},
		label: 'CMA-ES on a function of two values'
	}
};

// A made-up drive around the pillar, for the same reason.
const path: [number, number][] = Array.from({ length: 41 }, (_, k) => [
	1 + k * 0.2,
	5 + 1.8 * Math.sin((Math.PI * k) / 40)
]);
const drive: ControlFrame[] = [0, 10, 20, 30].map((step) => ({
	step,
	samples: [-0.4, 0, 0.4].map((bend) =>
		path.slice(step + 1, step + 11).map(([x, y], i): [number, number] => [x, y + bend * i * 0.1])
	),
	plan: path.slice(step + 1, step + 11),
	note: `Step ${step + 1}`
}));

/** MPPI steering the robot, on a made-up drive. A layout loads the real controller. */
export const Mppi: Story = {
	args: {
		demo: {
			task: 'drive',
			slug: 'mppi',
			run: CONTROL.mppi,
			outcome: {
				trace: {
					scene: {
						kind: 'control',
						size: 10,
						obstacles: LAYOUTS[0].obstacles,
						radius: 0.3,
						goal: [9, 5],
						path
					},
					frames: drive,
					legend: 'A made-up drive around the pillar.'
				},
				summary: 'Not run yet.'
			}
		},
		label: 'MPPI steering a robot past obstacles'
	}
};

const convex = (a: number): [number, number] => [a, 1 - Math.sqrt(a)];
const spread = [0, 0.1, 0.25, 0.45, 0.7, 1];
const fronts: ParetoFrame[] = [1.6, 0.8, 0.3, 0].map((gap, k) => ({
	points: spread.map((a) => [a, 1 - Math.sqrt(a) + gap + 0.1 * ((a * 7) % 1)]),
	front: spread.map((a) => [a, 1 - Math.sqrt(a) + gap]),
	note: `Generation ${k + 1}`
}));

/** NSGA-II on a made-up run towards a convex front. A problem loads the real algorithm. */
export const Nsga2: Story = {
	args: {
		demo: {
			task: 'trade',
			slug: 'nsga-ii',
			run: PARETO['nsga-ii'],
			outcome: {
				trace: {
					scene: {
						kind: 'pareto',
						lower: [0, 0],
						upper: [1, 2],
						ideal: [Array.from({ length: 21 }, (_, i) => convex(i / 20))]
					},
					frames: fronts,
					legend: 'A made-up run towards a convex front.'
				},
				summary: 'Not run yet.'
			}
		},
		label: 'NSGA-II trading off two costs'
	}
};

const ring = Array.from({ length: 8 }, (_, i): [number, number] => [
	Math.cos((i * Math.PI) / 4),
	Math.sin((i * Math.PI) / 4)
]);
const orders: TourFrame[] = [
	[0, 4, 1, 5, 2, 6, 3, 7],
	[0, 1, 5, 4, 3, 2, 6, 7],
	[0, 1, 2, 3, 4, 5, 6, 7]
].map((order, k) => ({ order, note: `Generation ${k + 1}` }));

/** The genetic algorithm on a made-up run around eight cities. A set of cities loads the real one. */
export const Tour: Story = {
	args: {
		demo: {
			task: 'tour',
			slug: 'genetic-algorithm',
			run: TOUR,
			outcome: {
				trace: {
					scene: { kind: 'tour', cities: ring },
					frames: orders,
					legend: 'A made-up run around eight cities on a circle.'
				},
				summary: 'Not run yet.'
			}
		},
		label: 'Genetic Algorithm on tours of cities'
	}
};

const a: [number, number][] = [
	[60, 20],
	[100, 20],
	[100, 80],
	[140, 80]
];
const b: [number, number][] = [
	[60, 30],
	[90, 30],
	[90, 70],
	[140, 70]
];

/** A* routing two connectors, made up. A diagram loads the real router. */
export const Routing: Story = {
	args: {
		demo: {
			task: 'diagram',
			slug: 'a-star',
			run: ROUTING['a-star'],
			outcome: {
				trace: {
					scene: {
						kind: 'diagram',
						boxes: [
							[0, 0, 60, 40],
							[140, 60, 60, 40]
						],
						view: [-12, -12, 224, 124]
					},
					frames: [[a], [a, b]].map((routes, k) => ({
						routes: routes.map((points, net) => ({ net, points })),
						ports: [a[0], b[0], a[3], b[3]],
						crossings: [],
						added: null,
						note: `Connector ${k + 1}`
					})),
					legend: 'Two made-up connectors between two boxes.'
				},
				summary: 'Not run yet.'
			}
		},
		label: 'A* routing connectors between boxes'
	}
};

// A made-up map that grows from the middle.
const archive: ArchiveFrame[] = [3, 6, 9].map((r) => ({
	levels: Array.from({ length: 400 }, (_, c) => {
		const d = Math.hypot(Math.floor(c / 20) - 9.5, (c % 20) - 9.5);
		return d < r ? Math.max(1, 8 - Math.floor(d)) : 0;
	}).join(''),
	note: `${r * 1000} evaluations`
}));

/** MAP-Elites on a made-up map. A function loads the real run. */
export const MapElites: Story = {
	args: {
		demo: {
			task: 'illuminate',
			slug: 'map-elites',
			run: ELITES,
			outcome: {
				trace: {
					scene: { kind: 'archive', bins: 20, lower: [-5, -5], upper: [5, 5] },
					frames: archive,
					legend: 'A made-up map.'
				},
				summary: 'Not run yet.'
			}
		},
		label: 'MAP-Elites on a map of behaviour'
	}
};

// Made-up programs that come closer to x².
const xs = Array.from({ length: 21 }, (_, i) => -1 + i / 10);
const chart: ChartFrame[] = [
	['x', (x: number) => x],
	['(x × 1)', (x: number) => x * 0.5 + 0.3],
	['(x × x)', (x: number) => x * x]
].map(([text, f], i) => ({
	line: xs.map((x): [number, number] => [x, (f as (x: number) => number)(x)]),
	text: [text as string],
	note: `Generation ${i + 1}`
}));

/** Genetic programming on made-up programs. A formula loads the real run. */
export const GeneticProgramming: Story = {
	args: {
		demo: {
			task: 'regress',
			slug: 'genetic-programming',
			run: GP,
			outcome: {
				trace: {
					scene: {
						kind: 'chart',
						lower: [-1, -1.25],
						upper: [1, 1.25],
						labels: ['x', 'value'],
						points: xs.map((x): [number, number] => [x, x * x])
					},
					frames: chart,
					legend: 'Made-up programs for x².'
				},
				summary: 'Not run yet.'
			}
		},
		label: 'Genetic programming on formulas'
	}
};

/** Alpha-beta on a made-up tree of two moves. A game loads the real run. */
export const AlphaBeta: Story = {
	args: {
		demo: {
			task: 'game',
			slug: 'alpha-beta-pruning',
			run: GAMES['alpha-beta-pruning'],
			outcome: {
				trace: {
					scene: {
						kind: 'tree',
						nodes: [
							{ x: 1.5, y: 0, parent: -1, side: 'max' },
							{ x: 0.5, y: 1, parent: 0, side: 'min' },
							{ x: 0, y: 2, parent: 1, side: 'max', value: '3' },
							{ x: 1, y: 2, parent: 1, side: 'max', value: '5' },
							{ x: 2.5, y: 1, parent: 0, side: 'min' },
							{ x: 2, y: 2, parent: 4, side: 'max', value: '2' },
							{ x: 3, y: 2, parent: 4, side: 'max', value: '9' }
						],
						leaves: 4,
						depth: 2
					},
					frames: [
						{ marks: 'vvvv...', labels: [], current: 3, path: [0, 1, 3], note: 'Score 5.' },
						{ marks: 'vvvvvv.', labels: [], current: 5, path: [0, 4, 5], note: 'Score 2.' },
						{
							marks: 'vvvvvv.',
							labels: [
								[0, '3'],
								[1, '3'],
								[4, '≤2']
							],
							current: null,
							path: [0, 1, 2],
							note: 'The last position cannot change the decision.'
						}
					],
					legend: 'A made-up tree.'
				},
				summary: 'Not run yet.'
			}
		},
		label: 'Alpha-beta pruning on the tree of a small game'
	}
};
