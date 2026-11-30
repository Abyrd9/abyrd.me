import { expect, test } from "bun:test";
import { compareSourceOrder } from "./quote-order";

test("quotes sort by source order, then by when they were saved", () => {
	const quote = (sourceOrder: number | null, createdAt: number) => ({
		sourceOrder,
		createdAt,
	});

	expect(
		[quote(2, 1), quote(1, 2), quote(null, 3), quote(null, 4)].sort(
			compareSourceOrder,
		),
	).toEqual([quote(1, 2), quote(2, 1), quote(null, 3), quote(null, 4)]);
});
