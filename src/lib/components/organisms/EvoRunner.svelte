<script lang="ts" module>
	import type { Outcome } from '#lib/evo/solve.js';
	import type { Run } from '#lib/evo/runs.js';

	export interface Demo {
		run: Run;
		/** The optimizer's run on the first problem with seed 1, from the build. */
		outcome: Outcome;
	}
</script>

<script lang="ts">
	import RichText from '#lib/components/atoms/RichText.svelte';
	import { PROBLEMS, program } from '#lib/evo/runs.js';
	import { onDestroy } from 'svelte';
	import TracePlayer from './TracePlayer.svelte';

	/**
	 * An optimizer to run on a function of two values, with a seed of the reader's own. It opens
	 * with the run the build made; the optimizer itself loads, in a worker, when the reader first
	 * picks another function or seed. A run takes milliseconds, so a choice starts it at once.
	 */
	let { demo, label }: { demo: Demo; label: string } = $props();

	const id = $props.id();
	let problem = $state(PROBLEMS[0]);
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

	function start() {
		if (!valid) return;
		failure = '';
		running = true;
		if (!worker) {
			worker = new Worker(new URL('../../evo/worker.ts', import.meta.url), { type: 'module' });
			worker.onmessage = ({
				data
			}: MessageEvent<{ id: number } & ({ outcome: Outcome } | { error: string })>) => {
				if (data.id !== asked) return;
				running = false;
				if ('error' in data) failure = `The optimizer stopped: ${data.error}`;
				else outcome = data.outcome;
			};
			worker.onerror = (e) => {
				running = false;
				failure = `The optimizer did not run: ${e.message || 'its module did not load'}.`;
				worker?.terminate();
				worker = undefined;
			};
		}
		worker.postMessage({
			id: ++asked,
			run: $state.snapshot(demo.run),
			problem: $state.snapshot(problem),
			seed
		});
	}
	function pick(p: (typeof PROBLEMS)[number]) {
		problem = p;
		start();
	}
	onDestroy(() => worker?.terminate());
</script>

<div class="runner">
	<p class="hint"><RichText text={demo.run.hint} /></p>
	<div class="input">
		<div class="problems" role="group" aria-label="Functions to minimize">
			{#each PROBLEMS as p (p.cost)}
				<button type="button" aria-pressed={problem === p} onclick={() => pick(p)}>
					{p.name}
				</button>
			{/each}
		</div>
		<label class="seed">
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
		</label>
	</div>
	<p id="{id}-status" class="status" role="status">{status}</p>

	<!-- Keyed: a new run starts at its first generation. -->
	{#key outcome}<TracePlayer trace={outcome.trace} {label} />{/key}

	<details>
		<summary>The same run in JavaScript</summary>
		<pre><code>{program(demo.run, problem, valid ? seed : 1)}</code></pre>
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
	.problems {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-4);
	}
	.problems {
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
