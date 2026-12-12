// The text maps of the runnable multi-agent examples, and the trace of a plan on one. No
// solver in here: the page parses what a reader types without loading the WebAssembly module.
//
// `.` is a free cell and `@` a wall. A small letter is where an agent starts, the capital
// letter its goal; an agent without a capital letter has to end where it starts.

import type { MapfFrame, MapfScene, Trace } from '../traces/types.ts';

/** One colour per agent, never reused: see --viz-agent-1 to -8 in the design tokens. */
export const MAX_AGENTS = 8;
export const MAX_SIDE = 24;

/** What the solvers of @sunsided/mapf-search take. */
export interface Instance {
	graph: { type: 'grid'; rows: string[] };
	agents: { start: number; goal: number }[];
}

export function parseMap(text: string): { scene: MapfScene; instance: Instance } {
	const rows = text
		.split('\n')
		.map((r) => r.trim())
		.filter(Boolean);
	const width = rows[0]?.length ?? 0;
	if (!width) throw new Error('The map is empty.');
	const odd = rows.findIndex((r) => r.length !== width);
	if (odd >= 0)
		throw new Error(`Row ${odd + 1} has ${rows[odd].length} cells, the first one ${width}.`);
	if (width > MAX_SIDE || rows.length > MAX_SIDE)
		throw new Error(`The map can have at most ${MAX_SIDE} rows and columns.`);

	const cells = rows.join('');
	const at = new Map<string, number>();
	const walls: number[] = [];
	for (const [i, c] of [...cells].entries()) {
		if (c === '@') walls.push(i);
		else if (/[a-z]/i.test(c)) {
			if (at.has(c)) throw new Error(`"${c}" is on the map twice.`);
			at.set(c, i);
		} else if (c !== '.')
			throw new Error(`"${c}" is not a map character: use . for free cells, @ for walls, letters.`);
	}
	const names = [...at.keys()].filter((c) => c !== c.toUpperCase()).sort();
	const lost = [...at.keys()].find((c) => !at.has(c.toLowerCase()));
	if (lost) throw new Error(`Goal "${lost}" has no agent "${lost.toLowerCase()}".`);
	if (!names.length) throw new Error('The map has no agent: put a small letter where one starts.');
	if (names.length > MAX_AGENTS) throw new Error(`At most ${MAX_AGENTS} agents fit here.`);

	const agents = names.map((name) => ({
		name,
		start: at.get(name)!,
		goal: at.get(name.toUpperCase()) ?? at.get(name)!
	}));
	return {
		scene: { kind: 'mapf', width, height: rows.length, walls, agents },
		instance: {
			graph: { type: 'grid', rows: rows.map((r) => r.replace(/[a-z]/gi, '.')) },
			agents: agents.map(({ start, goal }) => ({ start, goal }))
		}
	};
}

const LEGEND = 'A letter in a circle is an agent, the same letter in a dashed square its goal.';

/** The agents at their starts, before any solver ran. */
export const still = (scene: MapfScene): Trace => ({
	scene,
	frames: [{ at: scene.agents.map((a) => a.start), note: 'Agents at their starts' }],
	legend: LEGEND
});

/** A plan as one frame per time step. An agent stays at the end of its path. */
export function traceOf(scene: MapfScene, paths: number[][]): Trace {
	const steps = Math.max(...paths.map((p) => p.length)) - 1;
	const positions = (t: number) => paths.map((p) => p[Math.min(t, p.length - 1)]);
	const frames = Array.from({ length: steps + 1 }, (_, t): MapfFrame => {
		const at = positions(t);
		if (t === 0) return { at, note: 'Agents at their starts' };
		const before = positions(t - 1);
		const moving = scene.agents.filter((_, i) => at[i] !== before[i]).map((a) => a.name);
		const waiting = scene.agents
			.filter((a, i) => at[i] === before[i] && at[i] !== a.goal)
			.map((a) => a.name);
		const parts = [
			moving.length ? `moving ${moving.join(', ')}` : '',
			waiting.length ? `waiting ${waiting.join(', ')}` : '',
			t === steps ? 'all at their goals' : ''
		];
		return { at, note: `Time ${t}: ${parts.filter(Boolean).join('; ')}` };
	});
	return { scene, frames, legend: LEGEND };
}
