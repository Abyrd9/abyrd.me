export type SourceOrderedQuote = {
	sourceOrder: number | null;
	createdAt: number;
};

/**
 * Quotes from one source read in the order they appear there. Quotes without
 * an explicit order follow the order they were saved.
 */
export const compareSourceOrder = (
	a: SourceOrderedQuote,
	b: SourceOrderedQuote,
) => {
	const left = a.sourceOrder ?? Number.MAX_SAFE_INTEGER;
	const right = b.sourceOrder ?? Number.MAX_SAFE_INTEGER;
	return left - right || a.createdAt - b.createdAt;
};
