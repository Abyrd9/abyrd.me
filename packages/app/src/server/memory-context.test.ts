import { expect, spyOn, test } from "bun:test";
import { fetchMemoryContext } from "./memory-decks";

test("context stays in the chapter, excludes the practiced range, and starts at verse one", async () => {
	const net = spyOn(globalThis, "fetch").mockImplementation(async () =>
		Response.json(
			[1, 2, 3, 4, 5, 6]
				.map((verse) => ({
					bookname: "Genesis",
					chapter: "1",
					verse: String(verse),
					text: `<b>Verse</b> ${verse}`,
				}))
				.concat([
					{
						bookname: "Genesis",
						chapter: "2",
						verse: "1",
						text: "Wrong chapter",
					},
				]),
		),
	);
	try {
		expect(await fetchMemoryContext("Genesis 1:1")).toEqual({
			before: [],
			after: [
				{ verse: 2, text: "Verse 2" },
				{ verse: 3, text: "Verse 3" },
			],
		});
		expect(String(net.mock.calls[0]?.[0])).toContain("Genesis+1%3A1-3");
		expect(await fetchMemoryContext("Genesis 1:3-4")).toEqual({
			before: [
				{ verse: 1, text: "Verse 1" },
				{ verse: 2, text: "Verse 2" },
			],
			after: [
				{ verse: 5, text: "Verse 5" },
				{ verse: 6, text: "Verse 6" },
			],
		});
		expect(await fetchMemoryContext("Genesis 1:3-2:1")).toBeNull();
		net.mockRejectedValue(new Error("offline"));
		expect(await fetchMemoryContext("Genesis 1:1")).toBeNull();
	} finally {
		net.mockRestore();
	}
});
