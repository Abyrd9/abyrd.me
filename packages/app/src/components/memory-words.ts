export const splitMemoryWords = (text: string) =>
	text.trim().match(/\S+/gu) ?? [];

/** Keep punctuation, but hide every letter and digit after the first. */
export const memoryFirstLetter = (word: string) => {
	let seen = false;
	return word.replace(/[\p{L}\p{N}]+/gu, (part) =>
		Array.from(part)
			.filter(() => {
				if (seen) return false;
				seen = true;
				return true;
			})
			.join(""),
	);
};
