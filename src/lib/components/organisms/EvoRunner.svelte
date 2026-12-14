<script lang="ts" module>
	import type { ControlRun } from '#lib/evo/control.js';
	import type { FrontRun } from '#lib/evo/fronts.js';
	import type { GraphRun } from '#lib/evo/graphs.js';
	import type { Outcome } from '#lib/evo/solve.js';
	import type { Run } from '#lib/evo/runs.js';
	import type { GameRun } from '#lib/games/games.js';
	import type { RoutingRun } from '#lib/routing/diagrams.js';
	import type { SearchRun } from '#lib/search/grids.js';

	/** What a page runs: an optimizer on a function, a controller steering a robot, a search for
	 * the best compromises between two costs, the genetic algorithm on paths, tours, programs or
	 * plans, MAP-Elites, the evolutionary programmer, a router of connectors between boxes, a
	 * search on a grid, or a search for the best move of a game. */
	export type Demo = { slug: string; outcome: Outcome } & (
		| { task: 'optimize'; run: Run }
		| { task: 'drive'; run: ControlRun }
		| { task: 'trade'; run: FrontRun }
		| {
				task: 'route' | 'tour' | 'illuminate' | 'regress' | 'tune' | 'plan';
				run: GraphRun;
		  }
		| { task: 'diagram'; run: RoutingRun }
		| { task: 'search'; run: SearchRun }
		| { task: 'game'; run: GameRun }
	);
</script>

<script lang="ts">
	import RichText from '#lib/components/atoms/RichText.svelte';
	import { LAYOUTS, program as driveProgram } from '#lib/evo/control.js';
	import { FRONTS, program as tradeProgram } from '#lib/evo/fronts.js';
	import { GRIDS, TOURS, pathProgram, tourProgram } from '#lib/evo/graphs.js';
	import {
		BUDGETS,
		NICHES,
		TARGETS,
		TASKS,
		elitesProgram,
		gpProgram,
		programmerProgram,
		sasProgram
	} from '#lib/evo/programs.js';
	import { PROBLEMS, program as optimizeProgram } from '#lib/evo/runs.js';
	import type { Request } from '#lib/evo/worker.js';
	import { opening as gameOf, program as gameProgram, settingsOf } from '#lib/games/games.js';
	import type { Request as GameRequest } from '#lib/games/worker.js';
	import { DIAGRAMS, opening, program as diagramProgram } from '#lib/routing/diagrams.js';
	import type { Request as RoutingRequest } from '#lib/routing/worker.js';
	import {
		GRIDS as SEARCH_GRIDS,
		opening as gridOf,
		program as searchProgram
	} from '#lib/search/grids.js';
	import type { Request as SearchRequest } from '#lib/search/worker.js';
	import { onDestroy } from 'svelte';
	import TracePlayer from './TracePlayer.svelte';

	/**
	 * A run of evolutionary-planning, connector-routing, heuristic-search or game-tree-search on
	 * a choice of problems, with a seed of the reader's own where the run is random. It opens with the run the build made, with
	 * seed 1; the package loads, in a worker, when the reader first picks another choice or
	 * seed. A run takes at most about a second, so a choice starts it at once.
	 */
	let { demo, label }: { demo: Demo; label: string } = $props();

	const id = $props.id();
	const choices = $derived(
		{
			optimize: PROBLEMS,
			drive: LAYOUTS,
			trade: FRONTS,
			route: GRIDS,
			tour: TOURS,
			illuminate: NICHES,
			regress: TARGETS,
			tune: BUDGETS,
			plan: TASKS,
			diagram: DIAGRAMS,
			search: SEARCH_GRIDS,
			game: demo.task === 'game' ? settingsOf(demo.run) : []
		}[demo.task]
	);
	// The page is keyed on the algorithm, so the choice it opens with only matters once.
	// svelte-ignore state_referenced_locally
	let choice = $state(
		demo.task === 'diagram'
			? DIAGRAMS.indexOf(opening(demo.run))
			: demo.task === 'search'
				? SEARCH_GRIDS.indexOf(gridOf(demo.run))
				: demo.task === 'game'
					? settingsOf(demo.run).indexOf(gameOf(demo.run))
					: 0
	);
	/** The routers, the searches on grids and most searches of games are not random: no seed. */
	const seeded = $derived(
		demo.task === 'game' ? !!demo.run.seeded : demo.task !== 'diagram' && demo.task !== 'search'
	);
	let seed = $state(1);
	let outcome: Outcome = $derived(demo.outcome);
	let running = $state(false);
	let failure = $state('');
	let worker: Worker | undefined;
	/** The latest request; an answer to an older one is dropped. */
	let asked = 0;

	const valid = $derived(Number.isInteger(seed) && seed >= 0);
	const status = $derived(
		!valid
			? 'The seed is a whole number from 0.'
			: failure || (running ? 'Running…' : outcome.summary)
	);
	const code = $derived.by(() => {
		const s = valid ? seed : 1;
		switch (demo.task) {
			case 'drive':
				return driveProgram(demo.run, LAYOUTS[choice], s);
			case 'trade':
				return tradeProgram(demo.run, FRONTS[choice], s);
			case 'route':
				return pathProgram(demo.run, GRIDS[choice], s);
			case 'tour':
				return tourProgram(demo.run, TOURS[choice], s);
			case 'illuminate':
				return elitesProgram(demo.run, NICHES[choice], s);
			case 'regress':
				return gpProgram(demo.run, TARGETS[choice], s);
			case 'tune':
				return programmerProgram(demo.run, BUDGETS[choice], s);
			case 'plan':
				return sasProgram(demo.run, TASKS[choice], s);
			case 'diagram':
				return diagramProgram(demo.run, DIAGRAMS[choice]);
			case 'search':
				return searchProgram(demo.run, SEARCH_GRIDS[choice]);
			case 'game':
				return gameProgram(demo.run, settingsOf(demo.run)[choice], s);
			default:
				return optimizeProgram(demo.run, PROBLEMS[choice], s);
		}
	});

	function start() {
		if (!valid) return;
		failure = '';
		running = true;
		if (!worker) {
			// Literal URLs, so that Vite bundles each worker with its own package.
			worker =
				demo.task === 'diagram'
					? new Worker(new URL('../../routing/worker.ts', import.meta.url), { type: 'module' })
					: demo.task === 'search'
						? new Worker(new URL('../../search/worker.ts', import.meta.url), { type: 'module' })
						: demo.task === 'game'
							? new Worker(new URL('../../games/worker.ts', import.meta.url), { type: 'module' })
							: new Worker(new URL('../../evo/worker.ts', import.meta.url), { type: 'module' });
			worker.onmessage = ({
				data
			}: MessageEvent<{ id: number } & ({ outcome: Outcome } | { error: string })>) => {
				if (data.id !== asked) return;
				running = false;
				if ('error' in data) failure = `The run stopped: ${data.error}`;
				else outcome = data.outcome;
			};
			worker.onerror = (e) => {
				running = false;
				failure = `It did not run: ${e.message || 'its module did not load'}.`;
				worker?.terminate();
				worker = undefined;
			};
		}
		const request: Request | RoutingRequest | SearchRequest | GameRequest =
			demo.task === 'diagram' || demo.task === 'search'
				? { id: ++asked, slug: demo.slug, choice }
				: demo.task === 'game'
					? { id: ++asked, slug: demo.slug, choice, seed }
					: { id: ++asked, task: demo.task, slug: demo.slug, choice, seed };
		worker.postMessage(request);
	}
	function pick(i: number) {
		choice = i;
		start();
	}
	onDestroy(() => worker?.terminate());
</script>

<div class="runner">
	<p class="hint"><RichText text={demo.run.hint} /></p>
	<div class="input">
		<div
			class="choices"
			role="group"
			aria-label={{
				optimize: 'Functions to minimize',
				drive: 'Layouts',
				trade: 'Problems of two costs',
				route: 'Grids',
				tour: 'Sets of cities',
				illuminate: 'Functions of six values',
				regress: 'Formulas to find',
				tune: 'Budgets of paths',
				plan: 'Planning tasks',
				diagram: 'Diagrams',
				search: 'Grids to search',
				game: 'Games'
			}[demo.task]}
		>
			{#each choices as c, i (c.name)}
				<button type="button" aria-pressed={choice === i} onclick={() => pick(i)}>
					{c.name}
				</button>
			{/each}
		</div>
		{#if seeded}<label class="seed">
				Seed
				<input
					type="number"
					min="0"
					step="1"
					inputmode="numeric"
					aria-invalid={!valid}
					aria-describedby="{id}-status"
					bind:value={seed}
					onchange={start}
				/>
			</label>{/if}
	</div>
	<p id="{id}-status" class="status" role="status">{status}</p>

	<!-- Keyed: a new run starts at its first generation. -->
	{#key outcome}<TracePlayer trace={outcome.trace} {label} />{/key}

	<details>
		<summary>The same run in JavaScript</summary>
		<pre><code>{code}</code></pre>
	</details>
</div>

<style>
	.runner {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
	}
	.hint {
		max-inline-size: var(--measure);
	}
	.input,
	.choices {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-4);
	}
	.choices {
		gap: var(--space-2);
	}
	button {
		padding: var(--space-1) var(--space-3);
		border: var(--border-hair);
		border-radius: var(--radius-pill);
		background: var(--color-surface);
		color: var(--color-text-strong);
		font: inherit;
		font-size: var(--step--1);
		cursor: pointer;
	}
	button:hover,
	button[aria-pressed='true'] {
		border-color: var(--accent);
		background: var(--accent-wash);
	}
	.seed {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		font-weight: var(--weight-strong);
	}
	input,
	pre {
		border: var(--border-hair);
		border-radius: var(--radius-m);
		background: var(--color-bg-deep);
		color: var(--color-text-strong);
		font-family: var(--font-mono);
		font-size: var(--step--1);
	}
	input {
		inline-size: 7ch;
		padding: var(--space-1) var(--space-2);
	}
	input[aria-invalid='true'] {
		border-color: var(--viz-rewired);
	}
	pre {
		margin: var(--space-3) 0 0;
		padding: var(--space-3) var(--space-4);
		overflow-x: auto;
		line-height: var(--leading-snug);
		tab-size: 2;
	}
	.status {
		color: var(--color-text-strong);
		font-family: var(--font-mono);
		font-size: var(--step--1);
	}
	summary {
		cursor: pointer;
	}
</style>
