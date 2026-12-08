import { expect, test } from "bun:test";
import { memoryHints } from "./memory-hints";
import { normalizeMemoryReference } from "./memory-reference";
import { memoryFirstLetter, splitMemoryWords } from "./memory-words";

test("references trim and normalize both kinds of dash without changing the passage", () => {
	expect(normalizeMemoryReference("  Genesis 1:27–28  ")).toBe(
		"Genesis 1:27-28",
	);
	expect(normalizeMemoryReference("Psalm 1:1—3")).toBe("Psalm 1:1-3");
});

test("word splitting collapses whitespace and keeps punctuation with its word", () => {
	expect(splitMemoryWords(" \n Submit  to\tone another. ")).toEqual([
		"Submit",
		"to",
		"one",
		"another.",
	]);
	expect(splitMemoryWords(" \n ")).toEqual([]);
});

test("first letters retain capitalization and punctuation, including quoted words", () => {
	expect(
		splitMemoryWords("Submit to one another out of reverence for Christ.")
			.map(memoryFirstLetter)
			.join(" "),
	).toBe("S t o a o o r f C.");
	expect(memoryFirstLetter("“Don't!”")).toBe("“D'!”");
	expect(memoryFirstLetter("—")).toBe("—");
});

test("hints grow stronger in order, with an optional context clue first", () => {
	const text = "Submit to one another out of reverence for Christ.";
	expect(memoryHints(text, "  Life together  ")).toEqual([
		"Life together",
		"Starts with: Submit to one…",
		"S t o a o o r f C.",
		"Submit ____ one ____ out ____ reverence ____ Christ.",
	]);
	expect(memoryHints(text, " ")).toHaveLength(3);
	expect(memoryHints("Rejoice always.", null)[0]).toBe(
		"Starts with: Rejoice always.…",
	);
});
