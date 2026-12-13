<script lang="ts">
	import type { DiagramFrame, DiagramScene } from '#lib/traces/types.js';

	/** Connectors routed between the boxes of a diagram. Decorative to assistive tech; the
	 * player describes each frame in text. */
	let { scene, frame }: { scene: DiagramScene; frame: DiagramFrame } = $props();

	/** One colour per connector, in a fixed order; there are eight of them. */
	const COLOURS = 8;
	const colour = (net: number) =>
		net < COLOURS ? `var(--viz-agent-${net + 1})` : 'var(--viz-tree)';
</script>

<svg class="diagram" viewBox={scene.view.join(' ')} aria-hidden="true">
	<rect
		class="ground"
		x={scene.view[0]}
		y={scene.view[1]}
		width={scene.view[2]}
		height={scene.view[3]}
	/>
	{#each scene.boxes as [x, y, width, height], i (i)}
		<rect class="box" {x} {y} {width} {height} rx="3" />
	{/each}
	{#if frame.added}
		{@const [x, y, width, height] = frame.added}
		<rect class="added" {x} {y} {width} {height} rx="3" />
	{/if}
	{#each frame.routes as r, i (i)}
		<polyline class="route" points={r.points.join(' ')} style:stroke={colour(r.net)} />
	{/each}
	{#each frame.ports as [x, y], i (i)}
		<rect class="port" x={x - 2} y={y - 2} width="4" height="4" />
	{/each}
	{#each frame.crossings as [x, y], i (i)}
		<circle class="crossing" cx={x} cy={y} r="4" />
	{/each}
</svg>

<style>
	/* Strokes are screen pixels from the tokens, whatever the drawing's scale. */
	* {
		vector-effect: non-scaling-stroke;
	}
	.diagram {
		display: block;
		inline-size: 100%;
		block-size: auto;
		max-block-size: 28rem;
	}
	.ground {
		fill: var(--viz-ground);
	}
	.box {
		fill: var(--viz-closed);
		stroke: var(--viz-wall);
		stroke-width: var(--viz-stroke-thin);
	}
	.added {
		fill: var(--viz-mud);
		stroke: var(--viz-rewired);
		stroke-width: var(--viz-stroke);
		stroke-dasharray: 4 3;
	}
	.route {
		fill: none;
		stroke-width: var(--viz-stroke);
		stroke-linejoin: round;
	}
	.port {
		fill: var(--viz-endpoint);
	}
	.crossing {
		fill: none;
		stroke: var(--viz-endpoint);
		stroke-width: var(--viz-stroke-thin);
	}
</style>
