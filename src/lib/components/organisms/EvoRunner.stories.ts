import { RUNS } from '#lib/evo/runs.js';
import type { PopulationFrame } from '#lib/traces/types.js';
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
