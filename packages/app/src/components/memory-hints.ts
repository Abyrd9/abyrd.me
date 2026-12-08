import { memoryFirstLetter, splitMemoryWords } from "./memory-words";

export const memoryHints = (text: string, hint: string | null) => {
	const words = splitMemoryWords(text);
	return [
		...(hint?.trim() ? [hint.trim()] : []),
		`Starts with: ${words.slice(0, 3).join(" ")}…`,
		words.map(memoryFirstLetter).join(" "),
		words.map((word, i) => (i % 2 === 0 ? word : "____")).join(" "),
	];
};
