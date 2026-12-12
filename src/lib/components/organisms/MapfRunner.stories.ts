import { parseMap, still } from '#lib/mapf/map.js';
import { MAPS, RUNS } from '#lib/mapf/runs.js';
import type { Meta, StoryObj } from '@storybook/sveltekit';
import MapfRunner from './MapfRunner.svelte';

const meta = {
	title: 'Organisms/MapfRunner',
	component: MapfRunner,
	tags: ['autodocs']
} satisfies Meta<typeof MapfRunner>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Opens on the starts; the site opens on a plan from the build. Run loads the real solver. */
export const Cbs: Story = {
	args: {
		demo: {
			run: RUNS.cbs,
			outcome: { trace: still(parseMap(MAPS[0].text).scene), summary: 'Not run yet.' }
		},
		label: 'CBS on a small map'
	}
};
