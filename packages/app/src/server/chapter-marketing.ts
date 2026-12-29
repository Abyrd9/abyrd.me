import { statSync } from "node:fs";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { z } from "zod";
import {
	type ChapterMarketing,
	chapterMarketing,
	emptyChapterMarketing,
} from "#/chapter-marketing";
import { writingChapters } from "./database/schema";
import type { AppDatabaseClient } from "./database/service";
import { imageDirectory } from "./writing-images";

export function readChapterMarketing(
	db: Pick<AppDatabaseClient, "select">,
	chapterId: number,
) {
	const chapter = db
		.select({ marketing: writingChapters.marketing })
		.from(writingChapters)
		.where(eq(writingChapters.id, chapterId))
		.get();
	if (!chapter) throw new Error("Chapter not found");
	return (
		chapter.marketing ?? {
			revision: 0,
			marketing: chapterMarketing.parse(emptyChapterMarketing),
		}
	);
}

export function saveChapterMarketing(
	db: AppDatabaseClient,
	input: { chapterId: number; revision: number; marketing: ChapterMarketing },
) {
	const revision = z.number().int().nonnegative().parse(input.revision);
	const marketing = chapterMarketing.parse(input.marketing);
	return db.transaction((tx) => {
		const current = readChapterMarketing(tx, input.chapterId);
		if (current.revision !== revision)
			throw new Error(
				"Chapter marketing conflict. Copy your edits, then reopen the dialog to see the latest version.",
			);
		const directory = imageDirectory(db.$client.filename);
		for (const { name } of marketing.images) {
			if (!statSync(join(directory, name), { throwIfNoEntry: false })?.isFile())
				throw new Error(`Stored image not found: ${name}`);
		}
		const saved = { revision: revision + 1, marketing };
		tx.update(writingChapters)
			.set({ marketing: saved })
			.where(eq(writingChapters.id, input.chapterId))
			.run();
		return saved;
	});
}
