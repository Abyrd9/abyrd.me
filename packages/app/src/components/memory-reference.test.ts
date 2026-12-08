import { expect, test } from "bun:test";
import { parseMemoryReference } from "./memory-reference";

test("parses single verses, ranges and numbered books", () => {
	expect(parseMemoryReference("1 John 2:3–5")).toEqual({
		book: "1 John",
		chapter: 2,
		start: 3,
		end: 5,
	});
	expect(parseMemoryReference("Genesis 1:1")).toEqual({
		book: "Genesis",
		chapter: 1,
		start: 1,
		end: 1,
	});
	for (const reference of [
		"John 1:3-2",
		"John 1:1-2:3",
		"John 0:1",
		"John 1",
		"John 1:0",
	])
		expect(parseMemoryReference(reference)).toBeNull();
});
