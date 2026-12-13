<script lang="ts">
	import type { ChartFrame, ChartScene } from '#lib/traces/types.js';

	/** A line over fixed points, with the frame's best in words below: a program, a plan or the
	 * settings of a planner. The drawing is decorative to assistive tech; the words are not. */
	let { scene, frame }: { scene: ChartScene; frame: ChartFrame } = $props();

	const W = 100;
	const H = 60;
	const x = (v: number) => ((v - scene.lower[0]) / (scene.upper[0] - scene.lower[0])) * W;
	const y = (v: number) => H - ((v - scene.lower[1]) / (scene.upper[1] - scene.lower[1])) * H;
	const line = $derived(frame.line.map(([a, b]) => `${x(a)},${y(b)}`).join(' '));
	const tick = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 2 });
</script>

<div class="chart">
	<span class="y top">{tick(scene.upper[1])}</span>
	<span class="y label">{scene.labels[1]}</span>
	<span class="y bottom">{tick(scene.lower[1])}</span>
	<svg viewBox="0 0 {W} {H}" preserveAspectRatio="none" aria-hidden="true">
		<rect class="ground" width={W} height={H} />
		<polyline class="line" points={line} />
		{#each frame.line as [a, b], i (i)}
			{#if frame.line.length < 30}<circle class="mark" cx={x(a)} cy={y(b)} r="0.9" />{/if}
		{/each}
		{#each scene.points as [a, b], i (i)}
			<circle class="point" cx={x(a)} cy={y(b)} r="1.1" />
		{/each}
	</svg>
	<span class="x left">{tick(scene.lower[0])}</span>
	<span class="x label">{scene.labels[0]}</span>
	<span class="x right">{tick(scene.upper[0])}</span>
</div>
{#if frame.text.length}
	<ol class="text" class:steps={frame.text.length > 3}>
		{#each frame.text as t, i (i)}<li>{t}</li>{/each}
	</ol>
{/if}

<style>
	/* Strokes are screen pixels from the tokens, whatever the drawing's scale. */
	svg * {
		vector-effect: non-scaling-stroke;
	}
	.chart {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		grid-template-rows: auto 1fr auto auto;
		column-gap: var(--space-2);
		font-family: var(--font-mono);
		font-size: var(--step--2);
		color: var(--color-text-muted);
	}
	svg {
		grid-column: 2;
		grid-row: 1 / 4;
		display: block;
		inline-size: 100%;
		block-size: auto;
		aspect-ratio: 5 / 3;
		max-block-size: 24rem;
		overflow: visible;
	}
	.y {
		grid-column: 1;
		justify-self: end;
	}
	.y.top {
		grid-row: 1;
	}
	.y.label {
		grid-row: 2;
		align-self: center;
		writing-mode: vertical-rl;
		transform: rotate(180deg);
	}
	.y.bottom {
		grid-row: 3;
	}
	.x {
		grid-row: 4;
		grid-column: 2;
	}
	.x.label {
		justify-self: center;
	}
	.x.right {
		justify-self: end;
	}
	.ground {
		fill: var(--viz-ground);
		stroke: var(--color-line);
		stroke-width: var(--viz-stroke-thin);
	}
	.line {
		fill: none;
		stroke: var(--viz-current);
		stroke-width: var(--viz-stroke);
		stroke-linejoin: round;
	}
	.mark {
		fill: var(--viz-current);
	}
	.point {
		fill: var(--viz-endpoint);
		stroke: var(--viz-ground);
		stroke-width: var(--viz-stroke-thin);
	}
	.text {
		margin: var(--space-2) 0 0;
		padding: 0;
		list-style: none;
		font-family: var(--font-mono);
		font-size: var(--step--1);
		color: var(--color-text-strong);
		overflow-wrap: anywhere;
	}
	/* A plan: its steps in a row, numbered. */
	.steps {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-3);
		padding-inline-start: 0;
		counter-reset: step;
	}
	.steps li::before {
		counter-increment: step;
		content: counter(step) ' ';
		color: var(--color-text-muted);
	}
</style>
