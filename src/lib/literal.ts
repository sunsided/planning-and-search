/** Options as a JavaScript object literal, for the programs that the pages offer to copy. */
export const literal = (o: object) =>
	JSON.stringify(o)
		.replace(/"(\w+)":/g, '$1: ')
		.replace(/,(?=\S)/g, ', ')
		.replace(/\{/g, '{ ')
		.replace(/\}/g, ' }')
		.replace(/"/g, "'");
