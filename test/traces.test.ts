import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { TRACES } from '../src/lib/traces/index.ts';

test('RRT* finds a path no longer than RRT from the same samples, and stays small', () => {
	const cost = (key: string) => {
		const t = TRACES[key]();
		const note = t.frames.at(-1)!.note;
		assert.match(note, /best path cost/, key);
		assert.ok(JSON.stringify(t).length < 400_000, `${key} trace size`);
		return Number(/best path cost ([\d.]+)/.exec(note)![1]);
	};
	assert.ok(cost('plane/rrt-star') <= cost('plane/rrt'));
});
