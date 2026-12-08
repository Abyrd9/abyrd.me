export const normalizeMemoryReference = (reference: string) =>
	reference.replace(/[–—]/g, "-").trim();
