<script lang="ts" module>
	import type { Outcome } from '#lib/mapf/solve.js';
	import type { Run } from '#lib/mapf/runs.js';

	export interface Demo {
		run: Run;
		/** The solver's result on the map the page opens with, from the build. */
		outcome: Outcome;
	}
</script>

<script lang="ts">
	import RichText from '#lib/components/atoms/RichText.svelte';
	import { parseMap, still } from '#lib/mapf/map.js';
	import { MAPS, opening, program } from '#lib/mapf/runs.js';
	import { onDestroy } from 'svelte';
	import TracePlayer from './TracePlayer.svelte';

	/**
	 * A multi-agent solver to run on a map of the reader's own. It opens with the plan the build
	 * made; the solver itself loads, in a worker, when the reader first runs it.
	 */
	let { demo, label }: { demo: Demo; label: string } = $props();

	const id = $props.id();
	// The page is keyed on the algorithm, so the map it opens with only matters once.
	// svelte-ignore state_referenced_locally
	let text = $state(opening(demo.run).text);
	/** The result for `text`; null once the map has changed. */
	let outcome: Outcome | null = $derived(demo.outcome);
	let failure = $state('');
	let worker: Worker | undefined = $state.raw();

	const parsed = $derived.by(() => {
		try {
			return { trace: still(parseMap(text).scene), code: program(demo.run, text), error: '' };
		} catch (e) {
			return { trace: null, code: '', error: (e as Error).message };
		}
	});
	const trace = $derived(outcome?.trace ?? parsed.trace);
	const status = $derived(
		parsed.error || failure || (worker ? 'Running…' : (outcome?.summary ?? 'Not run yet.'))
	);

	function stop() {
		worker?.terminate();
		worker = undefined;
	}
	function edit(to: string) {
		stop();
		text = to;
		outcome = null;
		failure = '';
	}
	function start() {
		stop();
		outcome = null;
		failure = '';
		const w = new Worker(new URL('../../mapf/worker.ts', import.meta.url), { type: 'module' });
		w.onmessage = ({ data }: MessageEvent<Outcome>) => {
			outcome = data;
			stop();
		};
		w.onerror = (e) => {
			failure = `The solver did not run: ${e.message || 'its module did not load'}.`;
			stop();
		};
		w.postMessage({ run: $state.snapshot(demo.run), map: text });
		worker = w;
	}
	onDestroy(stop);
</script>

<div class="runner">
	<p class="hint"><RichText text={demo.run.hint} /></p>
	<div class="input">
		<div class="maps" role="group" aria-label="Example maps">
			{#each MAPS as m (m.name)}
				<button type="button" aria-pressed={text === m.text} onclick={() => edit(m.text)}>
					{m.name}
				</button>
			{/each}
		</div>
		<label for="{id}-map">Map</label>
		<textarea
			id="{id}-map"
			rows={Math.max(4, text.split('\n').length)}
			spellcheck="false"
			autocapitalize="off"
			autocomplete="off"
			aria-describedby="{id}-help"
			aria-invalid={!!parsed.error}
			value={text}
			oninput={(e) => edit(e.currentTarget.value)}></textarea>
		<p id="{id}-help" class="help">
			<code>.</code> is free and <code>@</code> a wall. Agent <code>a</code> starts at its small
			letter and goes to
			{#if demo.run.shape === 'tasks'}
				one of the capital letters, or back to its start if there is no <code>A</code>.
			{:else if demo.run.shape === 'unassigned'}
				<code>A</code>; without an <code>A</code> it ends wherever it made way.
			{:else}
				<code>A</code>, or back to its start if there is no <code>A</code>.
			{/if}
		</p>
		<button
			type="button"
			class="run"
			disabled={!worker && !!parsed.error}
			onclick={worker ? stop : start}
		>
			{worker ? 'Stop' : 'Run'}
		</button>
	</div>
	<p class="status" role="status">{status}</p>

	{#if trace}
		<!-- Keyed: a new plan or map starts at step one. -->
		{#key trace}<TracePlayer {trace} {label} />{/key}
	{/if}

	{#if parsed.code}
		<details>
			<summary>The same run in JavaScript</summary>
			<pre><code>{parsed.code}</code></pre>
		</details>
	{/if}
</div>

<style>
	.runner,
	.input {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
	}
	.hint {
		max-inline-size: var(--measure);
	}
	.maps {
		display: flex;
		flex-wrap: wrap;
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
	.run {
		justify-self: start;
		min-block-size: var(--control-l);
		padding-inline: var(--space-5);
		border-radius: var(--radius-m);
		border-color: var(--accent);
		background: var(--accent);
		color: var(--accent-ink);
		font-weight: var(--weight-strong);
	}
	.run:hover {
		background: color-mix(in oklab, var(--accent) 85%, var(--color-text-strong));
	}
	.run:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
	label {
		font-weight: var(--weight-strong);
	}
	textarea,
	pre {
		padding: var(--space-3) var(--space-4);
		border: var(--border-hair);
		border-radius: var(--radius-m);
		background: var(--color-bg-deep);
		color: var(--color-text-strong);
		font-family: var(--font-mono);
		font-size: var(--step--1);
		line-height: var(--leading-snug);
	}
	textarea {
		inline-size: 100%;
		resize: vertical;
		white-space: pre;
	}
	textarea[aria-invalid='true'] {
		border-color: var(--viz-rewired);
	}
	pre {
		margin: var(--space-3) 0 0;
		overflow-x: auto;
		tab-size: 2;
	}
	.help {
		max-inline-size: var(--measure);
		color: var(--color-text-muted);
		font-size: var(--step--1);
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
