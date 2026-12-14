// The trace format every visualization uses: a scene that does not change, and frames that
// say what the algorithm knows at each step. The player draws all of them the same way:
// open states, closed states, the state being expanded, and the path once there is one.
//
// Plane traces come from a small re-implementation on a fixed toy instance
// (src/lib/traces/plane.ts); issue #1 is about taking them from the crates instead. Grid
// searches, multi-agent plans, connector routes, game trees and the populations of optimizers
// already do: the crates themselves compute them (src/lib/search/, src/lib/mapf/,
// src/lib/routing/, src/lib/games/, src/lib/evo/).

/** A 4-connected grid; cells are numbered row-major, `y * width + x`. */
export interface GridScene {
	kind: 'grid';
	width: number;
	height: number;
	walls: number[];
	/** Cells that cost more than 1 to enter (mud), with their cost. */
	costs: [cell: number, cost: number][];
	start: number;
	goal: number;
	/** Cells to point out, such as the landmarks of ALT. */
	marks?: number[];
}

export interface GridFrame {
	open: number[];
	closed: number[];
	/** Cells expanded from the goal, by a search from both ends. */
	backward?: number[];
	/** Cells that became walls since the scene began. */
	added?: number[];
	current: number | null;
	path: number[];
	note: string;
}

/** A unit square with axis-aligned rectangular obstacles. */
export interface PlaneScene {
	kind: 'plane';
	obstacles: [x: number, y: number, w: number, h: number][];
	start: [number, number];
	goal: [number, number];
	goalRadius: number;
}

export interface PlaneFrame {
	/** Tree nodes; edges are each node to its parent (-1 for the root). */
	nodes: [x: number, y: number, parent: number][];
	sample: [number, number] | null;
	/** Edges rewired in this step, as [child, old parent]. */
	rewired: [number, number][];
	path: number[];
	note: string;
}

/** A 4-connected grid with agents; cells are numbered as in GridScene. */
export interface MapfScene {
	kind: 'mapf';
	width: number;
	height: number;
	walls: number[];
	agents: { name: string; start: number; goal: number }[];
}

export interface MapfFrame {
	/** The cell of each agent at this time step. */
	at: number[];
	note: string;
}

/** A cost function of two values over a box, drawn as a map of its cost. */
export interface PopulationScene {
	kind: 'population';
	lower: [number, number];
	upper: [number, number];
	/** The cost at `side × side` points, row by row from the top: a level from 0 (lowest) up. */
	levels: number[];
	side: number;
	optimum: [number, number];
}

export interface PopulationFrame {
	/** The candidates evaluated since the frame before. */
	points: [number, number][];
	/** The best candidate so far. */
	best: [number, number];
	note: string;
}

/** A robot that a controller steers past round obstacles, in a square of `size`. */
export interface ControlScene {
	kind: 'control';
	size: number;
	/** Centre and radius of each obstacle. */
	obstacles: [x: number, y: number, r: number][];
	radius: number;
	goal: [number, number];
	/** Where the robot was before each step, and at the end. */
	path: [number, number][];
}

export interface ControlFrame {
	/** The index in `path` where the robot is. */
	step: number;
	/** Some of the plans the controller sampled, as the positions they lead to. */
	samples: [number, number][][];
	/** The plan it executes the first step of. */
	plan: [number, number][];
	note: string;
}

/** Two costs of a problem, as a plane, with the best compromises there are. */
export interface ParetoScene {
	kind: 'pareto';
	lower: [number, number];
	upper: [number, number];
	/** The true front, in pieces where it has gaps. */
	ideal: [number, number][][];
}

export interface ParetoFrame {
	/** The costs of the candidates evaluated since the frame before. */
	points: [number, number][];
	/** The best compromises among all candidates so far. */
	front: [number, number][];
	note: string;
}

/** Cities, and the tours between them. */
export interface TourScene {
	kind: 'tour';
	cities: [number, number][];
}

export interface TourFrame {
	/** The best tour so far, as the order of the cities. */
	order: number[];
	note: string;
}

/** Boxes of a diagram, with y growing down, and the connectors routed between them. */
export interface DiagramScene {
	kind: 'diagram';
	boxes: [x: number, y: number, width: number, height: number][];
	/** What every frame shows, so that the drawing keeps its scale: x, y, width, height. */
	view: [number, number, number, number];
}

export interface DiagramFrame {
	/** Each route or segment of a tree, with the connector or net it belongs to. */
	routes: { net: number; points: [number, number][] }[];
	ports: [number, number][];
	crossings: [number, number][];
	/** A box that this frame adds to the diagram. */
	added: [x: number, y: number, width: number, height: number] | null;
	note: string;
}

/**
 * A map of behaviour: two measures of what a candidate does, cut into `bins × bins` cells, each
 * with the cost of the best candidate in it.
 */
export interface ArchiveScene {
	kind: 'archive';
	bins: number;
	lower: [number, number];
	upper: [number, number];
}

export interface ArchiveFrame {
	/**
	 * A digit per cell, numbered as the package does (`x bin × bins + y bin`): 0 where no
	 * candidate is yet, else the cost of its best from 1 (high) to 8 (low).
	 */
	levels: string;
	note: string;
}

/** A chart: fixed points, and a line and lines of text that each frame shows. */
export interface ChartScene {
	kind: 'chart';
	lower: [number, number];
	upper: [number, number];
	labels: [x: string, y: string];
	points: [number, number][];
}

export interface ChartFrame {
	line: [number, number][];
	/** The best so far in words: a program, a plan or the settings of a planner. */
	text: string[];
	note: string;
}

/**
 * A game tree, or the tree that a Monte Carlo tree search grows. The root comes first, and
 * every other node after its parent.
 */
export interface TreeScene {
	kind: 'tree';
	nodes: {
		/** The place among `leaves` columns, and the moves from the root. */
		x: number;
		y: number;
		/** The index of the parent, or -1 for the root. */
		parent: number;
		side: 'max' | 'min' | 'chance';
		/** What the evaluation says, shown once the search has asked for it. */
		value?: string;
	}[];
	leaves: number;
	depth: number;
}

export interface TreeFrame {
	/** A letter per node: `.` not visited, `v` visited, `t` answered by a table, `w` waiting for a value. */
	marks: string;
	/** Text under nodes, in place of their value: scores or numbers of visits. */
	labels: [node: number, text: string][];
	current: number | null;
	path: number[];
	note: string;
}

export type Trace = (
	| { scene: GridScene; frames: GridFrame[] }
	| { scene: PlaneScene; frames: PlaneFrame[] }
	| { scene: MapfScene; frames: MapfFrame[] }
	| { scene: PopulationScene; frames: PopulationFrame[] }
	| { scene: ControlScene; frames: ControlFrame[] }
	| { scene: ParetoScene; frames: ParetoFrame[] }
	| { scene: TourScene; frames: TourFrame[] }
	| { scene: DiagramScene; frames: DiagramFrame[] }
	| { scene: ArchiveScene; frames: ArchiveFrame[] }
	| { scene: ChartScene; frames: ChartFrame[] }
	| { scene: TreeScene; frames: TreeFrame[] }
) & {
	legend: string;
	/** The swatches of the key, as class and text, where the kind's own do not fit. */
	key?: [string, string][];
};
