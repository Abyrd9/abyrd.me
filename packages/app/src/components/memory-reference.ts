export const normalizeMemoryReference = (reference: string) =>
	reference.replace(/[–—]/g, "-").trim();

export const parseMemoryReference = (reference: string) => {
	const match =
		/^((?:[1-3]\s+)?[A-Za-z]+(?:\s+[A-Za-z]+)*)\s+([1-9]\d*):([1-9]\d*)(?:-([1-9]\d*))?$/.exec(
			normalizeMemoryReference(reference),
		);
	if (!match) return null;
	const [, book, chapter, first, last] = match;
	const start = Number(first);
	const end = Number(last ?? first);
	if (end < start || ![Number(chapter), start, end].every(Number.isSafeInteger))
		return null;
	return { book, chapter: Number(chapter), start, end };
};
