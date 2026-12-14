<script lang="ts">
	import Icon from '#lib/components/atoms/Icon.svelte';
	import GridView from '#lib/components/molecules/GridView.svelte';
	import MapfView from '#lib/components/molecules/MapfView.svelte';
	import ControlView from '#lib/components/molecules/ControlView.svelte';
	import ArchiveView from '#lib/components/molecules/ArchiveView.svelte';
	import ChartView from '#lib/components/molecules/ChartView.svelte';
	import DiagramView from '#lib/components/molecules/DiagramView.svelte';
	import PlaneView from '#lib/components/molecules/PlaneView.svelte';
	import ParetoView from '#lib/components/molecules/ParetoView.svelte';
	import PopulationView from '#lib/components/molecules/PopulationView.svelte';
	import TourView from '#lib/components/molecules/TourView.svelte';
	import TreeView from '#lib/components/molecules/TreeView.svelte';
	import type { Trace } from '#lib/traces/types.js';
	import { onDestroy } from 'svelte';

	/**
	 * Steps through a trace. Nothing moves until the reader presses play; the slider and the
	 * step buttons work with the keyboard, and each frame is described in text.
	 */
	let { trace, label }: { trace: Trace; label: string } = $props();

	const id = $props.id();
	let step = $state(0);
	let timer: ReturnType<typeof setInterval> | undefined = $state();
	const last = $derived(trace.frames.length - 1);
	const frame = $derived(trace.frames[Math.min(step, last)]);

	function stop() {
		clearInterval(timer);
		timer = undefined;
	}
	function play() {
		if (timer) return stop();
		if (step >= last) step = 0;
		timer = setInterval(() => {
			if (step >= last) stop();
			else step++;
		}, PACE[trace.scene.kind]);
	}
	const go = (to: number) => {
		stop();
		step = Math.max(0, Math.min(last, to));
	};
	onDestroy(stop);

	/** Milliseconds per frame: a search step is a glance, a time step a move to follow. */
	const PACE = {
		grid: 140,
		plane: 140,
		mapf: 450,
		population: 220,
		control: 120,
		pareto: 220,
		tour: 220,
		// A diagram changes a lot from one frame to the next: a stage of the router.
		diagram: 900,
		archive: 220,
		// A chart's frame may be a whole new program or plan to read.
		chart: 600,
		tree: 350
	};
	const KEY_LEGEND = $derived(
		{
			grid: [
				['open', 'open'],
				['closed', 'closed'],
				['current', 'expanding'],
				['path', 'path'],
				['wall', 'wall'],
				['mud', 'costly cell']
			],
			plane: [
				['tree', 'tree'],
				['current', 'sample'],
				['rewired', 'rewired edge'],
				['path', 'best path'],
				['wall', 'obstacle']
			],
			mapf: [['wall', 'wall']],
			population: [
				['cost', 'cost, low to high'],
				['candidate', 'candidate'],
				['best', 'best so far'],
				['optimum', 'optimum']
			],
			control: [
				['tree', 'sampled plan'],
				['plan', 'plan'],
				['path', 'path driven'],
				['wall', 'obstacle']
			],
			pareto: [
				['tried', 'candidate'],
				['candidate', 'best compromise so far'],
				['front', 'best possible front']
			],
			tour: [
				['city', 'city'],
				['plan', 'best tour so far']
			],
			diagram: [
				['closed', 'box'],
				['city', 'port'],
				['best', 'crossing']
			],
			archive: [['cost', 'cost of the best in a cell, high to low']],
			chart: [['plan', 'best so far']],
			tree: [
				['max', 'Max moves'],
				['min', 'Min moves'],
				['plan', 'line being searched']
			]
		}[trace.scene.kind]
	);
</script>

<figure class="player" aria-labelledby="{id}-caption">
	<div class="stage">
		{#if trace.scene.kind === 'grid'}
			<GridView scene={trace.scene} frame={frame as never} />
		{:else if trace.scene.kind === 'mapf'}
			<MapfView scene={trace.scene} frame={frame as never} />
		{:else if trace.scene.kind === 'population'}
			<PopulationView scene={trace.scene} frame={frame as never} />
		{:else if trace.scene.kind === 'control'}
			<ControlView scene={trace.scene} frame={frame as never} />
		{:else if trace.scene.kind === 'pareto'}
			<ParetoView scene={trace.scene} frame={frame as never} />
		{:else if trace.scene.kind === 'tour'}
			<TourView scene={trace.scene} frame={frame as never} />
		{:else if trace.scene.kind === 'diagram'}
			<DiagramView scene={trace.scene} frame={frame as never} />
		{:else if trace.scene.kind === 'archive'}
			<ArchiveView scene={trace.scene} frame={frame as never} />
		{:else if trace.scene.kind === 'chart'}
			<ChartView scene={trace.scene} frame={frame as never} />
		{:else if trace.scene.kind === 'tree'}
			<TreeView scene={trace.scene} frame={frame as never} />
		{:else}
			<PlaneView scene={trace.scene} frame={frame as never} />
		{/if}
	</div>

	<div class="controls">
		<button type="button" onclick={() => go(0)} aria-label="First step">
			<Icon name="first" />
		</button>
		<button type="button" onclick={() => go(step - 1)} aria-label="Previous step">
			<Icon name="back" />
		</button>
		<button type="button" class="play" onclick={play} aria-label={timer ? 'Pause' : 'Play'}>
			<Icon name={timer ? 'pause' : 'play'} />
		</button>
		<button type="button" onclick={() => go(step + 1)} aria-label="Next step">
			<Icon name="arrow" />
		</button>
		<input
			type="range"
			min="0"
			max={last}
			value={step}
			oninput={(e) => go(Number(e.currentTarget.value))}
			aria-label="Step"
			aria-valuetext="Step {step + 1} of {last + 1}: {frame.note}"
		/>
		<span class="counter">{step + 1}/{last + 1}</span>
	</div>

	<p class="note" aria-live={timer ? 'off' : 'polite'}>{frame.note}</p>

	<figcaption id="{id}-caption">
		<span class="visually-hidden">{label}. </span>{trace.legend}
		<span class="key">
			{#each trace.key ?? KEY_LEGEND as [cls, text] (cls)}
				<span><i class="swatch {cls}"></i>{text}</span>
			{/each}
		</span>
	</figcaption>
</figure>

<style>
	.player {
		display: grid;
		/* Lets the slider shrink on a phone. */
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
		margin: 0;
		padding: var(--space-4);
		border: var(--border-hair);
		border-radius: var(--radius-l);
		background: var(--color-surface);
	}
	.stage {
		overflow: hidden;
		border-radius: var(--radius-m);
		border: var(--border-hair);
	}
	.controls {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	button {
		display: grid;
		place-items: center;
		inline-size: var(--control-m);
		block-size: var(--control-m);
		border: var(--border-hair);
		border-radius: var(--radius-m);
		background: var(--color-surface);
		color: var(--color-text-strong);
		cursor: pointer;
	}
	button:hover {
		border-color: var(--accent);
		background: var(--accent-wash);
	}
	.play,
	.play:hover {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--accent-ink);
	}
	input {
		flex: 1;
		min-inline-size: 0;
		accent-color: var(--accent);
	}
	.counter {
		color: var(--color-text-muted);
		font-family: var(--font-mono);
		font-size: var(--step--2);
		font-variant-numeric: tabular-nums;
	}
	.note {
		min-block-size: 1.6em;
		color: var(--color-text-strong);
		font-family: var(--font-mono);
		font-size: var(--step--1);
	}
	figcaption {
		display: grid;
		gap: var(--space-2);
		color: var(--color-text-muted);
		font-size: var(--step--1);
	}
	.key {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-4);
		font-size: var(--step--2);
	}
	.key span {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
	}
	.swatch {
		display: inline-block;
		inline-size: 0.9em;
		block-size: 0.9em;
		border-radius: var(--radius-s);
	}
	.swatch.open {
		background: var(--viz-open);
		box-shadow: inset 0 0 0 var(--viz-stroke-thin) var(--viz-open-edge);
	}
	.swatch.closed {
		background: var(--viz-closed);
	}
	.swatch.mark {
		background: var(--viz-endpoint);
		transform: rotate(45deg) scale(0.7);
	}
	.swatch.backward {
		background: var(--viz-backward);
	}
	.swatch.current {
		box-shadow: inset 0 0 0 var(--viz-stroke) var(--viz-current);
	}
	.swatch.path {
		background: var(--viz-path);
	}
	.swatch.wall {
		background: var(--viz-wall);
	}
	.swatch.mud {
		background: var(--viz-mud);
	}
	.swatch.tree {
		background: var(--viz-tree);
	}
	.swatch.rewired {
		background: var(--viz-rewired);
	}
	.swatch.plan {
		block-size: var(--viz-stroke);
		border-radius: 0;
		background: var(--viz-current);
	}
	.swatch.cost {
		inline-size: 2.4em;
		background: linear-gradient(
			to right,
			var(--viz-ground),
			color-mix(in oklab, var(--viz-cost) 55%, var(--viz-ground))
		);
		box-shadow: inset 0 0 0 var(--viz-stroke-thin) var(--color-line);
	}
	.swatch.candidate {
		inline-size: 0.6em;
		block-size: 0.6em;
		border-radius: 50%;
		background: var(--viz-current);
	}
	.swatch.tried {
		inline-size: 0.6em;
		block-size: 0.6em;
		border-radius: 50%;
		background: var(--viz-tree);
	}
	.swatch.front {
		block-size: var(--viz-stroke);
		border-radius: 0;
		background: var(--viz-endpoint);
	}
	.swatch.best {
		border-radius: 50%;
		box-shadow: inset 0 0 0 var(--viz-stroke) var(--viz-endpoint);
	}
	.swatch.city {
		inline-size: 0.6em;
		block-size: 0.6em;
		border-radius: 50%;
		background: var(--viz-endpoint);
	}
	.swatch.max,
	.swatch.min {
		border-radius: 0;
		background: var(--viz-agent-1);
		clip-path: polygon(50% 0, 100% 100%, 0 100%);
	}
	.swatch.min {
		background: var(--viz-agent-2);
		clip-path: polygon(0 0, 100% 0, 50% 100%);
	}
	.swatch.chance {
		border-radius: 50%;
		background: var(--viz-agent-3);
	}
	.swatch.unseen {
		box-shadow: inset 0 0 0 var(--viz-stroke-thin) var(--viz-tree);
	}
	.swatch.waiting {
		box-shadow: inset 0 0 0 var(--viz-stroke) var(--viz-rewired);
	}
	.swatch.optimum {
		inline-size: 0.6em;
		block-size: 0.6em;
		border-radius: 0;
		background: var(--viz-endpoint);
		transform: rotate(45deg);
	}
</style>
