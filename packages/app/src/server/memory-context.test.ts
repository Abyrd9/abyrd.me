import { expect, spyOn, test } from "bun:test";
import { fetchMemoryContext } from "./memory-decks";

// Mimics the NET API: one verse per request, and a verse past the chapter's
// end comes back as verse 1. Its book names can differ from ours ("Psalms").
const chapterLength = 6;
const netApi = (input: unknown) => {
	const passage = new URL(String(input)).searchParams.get("passage") ?? "";
	const verse = Number(passage.split(":")[1]);
	const served = verse > chapterLength ? 1 : verse;
	return Response.json([
		{
			bookname: "Psalms",
			chapter: "1",
			verse: String(served),
			text: `<b>Verse</b> ${served}`,
		},
	]);
};

test("context stays in the chapter, excludes the practiced range, and starts at verse one", async () => {
	const net = spyOn(globalThis, "fetch").mockImplementation(
		async (input: unknown) => netApi(input),
	);
	try {
		expect(await fetchMemoryContext("Psalm 1:1")).toEqual({
			before: [],
			after: [
				{ verse: 2, text: "Verse 2" },
				{ verse: 3, text: "Verse 3" },
			],
		});
		expect(await fetchMemoryContext("Psalm 1:3-4")).toEqual({
			before: [
				{ verse: 1, text: "Verse 1" },
				{ verse: 2, text: "Verse 2" },
			],
			after: [
				{ verse: 5, text: "Verse 5" },
				{ verse: 6, text: "Verse 6" },
			],
		});
		// Near the chapter's end, the API's wrap-around to verse 1 is ignored.
		expect(await fetchMemoryContext("Psalm 1:5")).toEqual({
			before: [
				{ verse: 3, text: "Verse 3" },
				{ verse: 4, text: "Verse 4" },
			],
			after: [{ verse: 6, text: "Verse 6" }],
		});
		expect((await fetchMemoryContext("Psalm 1:6"))?.after).toEqual([]);
		expect(await fetchMemoryContext("Genesis 1:3-2:1")).toBeNull();
		net.mockRejectedValue(new Error("offline"));
		expect(await fetchMemoryContext("Psalm 1:1")).toBeNull();
	} finally {
		net.mockRestore();
	}
});
