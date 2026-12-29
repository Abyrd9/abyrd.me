import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { chapterMarketing } from "#/chapter-marketing";
import {
	readChapterMarketing,
	saveChapterMarketing,
} from "./chapter-marketing";
import { runSignedIn } from "./signed-in";

const id = z.number().int().positive();

export const getChapterMarketing = createServerFn({ method: "GET" })
	.validator((input: unknown) => z.object({ chapterId: id }).parse(input))
	.handler(({ data }) =>
		runSignedIn((db) => readChapterMarketing(db, data.chapterId)),
	);

export const updateChapterMarketing = createServerFn({ method: "POST" })
	.validator((input: unknown) =>
		z
			.object({
				chapterId: id,
				revision: z.number().int().nonnegative(),
				marketing: chapterMarketing,
			})
			.parse(input),
	)
	.handler(({ data }) => runSignedIn((db) => saveChapterMarketing(db, data)));
