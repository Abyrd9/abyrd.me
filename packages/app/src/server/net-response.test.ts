import { expect, test } from "bun:test";
import { cleanNetResponse } from "./net-response";

test("NET verses join in response order as clean plain text", () => {
	expect(
		cleanNetResponse([
			{
				bookname: "Genesis",
				chapter: "1",
				verse: "27",
				text: "God <i>created</i> man&nbsp; in his own image.\n",
			},
			{
				bookname: "Genesis",
				chapter: "1",
				verse: "28",
				text: "He said, &ldquo;Be fruitful&#33;&rdquo; &#x2014; &amp; multiply.",
			},
		]),
	).toBe(
		"God created man in his own image. He said, “Be fruitful!” — & multiply.",
	);
});

test("empty NET results give the reference error rather than saving an empty card", () => {
	expect(() => cleanNetResponse([])).toThrow("Couldn't find that reference");
	expect(() =>
		cleanNetResponse([
			{ bookname: "John", chapter: "1", verse: "1", text: "<br> &nbsp;" },
		]),
	).toThrow("Couldn't find that reference");
	expect(() => cleanNetResponse({ error: "unavailable" })).toThrow(
		"Couldn't read the NET Bible response",
	);
});
