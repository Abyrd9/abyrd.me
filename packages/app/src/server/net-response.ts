import { decodeHTML } from "entities";
import { z } from "zod";

const verses = z.array(
	z.object({
		bookname: z.string(),
		chapter: z.string(),
		verse: z.string(),
		text: z.string(),
	}),
);

export const cleanNetResponse = (input: unknown) => {
	const parsed = verses.safeParse(input);
	if (!parsed.success)
		throw new Error("Couldn't read the NET Bible response. Try again.");
	const text = parsed.data
		.map(({ text }) =>
			decodeHTML(text.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, "")),
		)
		.join(" ")
		.replace(/\s+/gu, " ")
		.trim();
	if (!text) throw new Error("Couldn't find that reference");
	return text;
};
