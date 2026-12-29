import { expect, test } from "bun:test";
import {
	copyFileSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { emptyChapterMarketing } from "#/chapter-marketing";
import {
	readChapterMarketing,
	saveChapterMarketing,
} from "./chapter-marketing";
import { createDatabase } from "./database/service";
import { imageDirectory, saveImage } from "./writing-images";
import { restoreTrashItem, trashChapter, trashWriting } from "./writing-trash";
import {
	createChapter,
	createWriting,
	loadChapter,
	loadWriting,
	updateChapter,
} from "./writings";

const withDatabase = async (
	run: (
		db: Awaited<ReturnType<typeof open>>["client"],
		path: string,
	) => void | Promise<void>,
) => {
	const directory = mkdtempSync(join(tmpdir(), "abyrd-marketing-"));
	const path = join(directory, "app.sqlite");
	const database = await open(path);
	try {
		await run(database.client, path);
	} finally {
		database.client.$client.close(false);
		rmSync(directory, { recursive: true, force: true });
	}
};
const open = (databasePath: string) =>
	Effect.runPromise(
		createDatabase({
			databasePath,
			migrationsFolder: join(process.cwd(), "drizzle"),
		}),
	);

test("upgrades an existing manuscript database without changing chapter text", async () => {
	const directory = mkdtempSync(join(tmpdir(), "abyrd-marketing-upgrade-"));
	const folder = join(directory, "drizzle");
	mkdirSync(join(folder, "meta"), { recursive: true });
	const journal = JSON.parse(
		readFileSync("drizzle/meta/_journal.json", "utf8"),
	);
	journal.entries = journal.entries.filter(
		(entry: { idx: number }) => entry.idx < 20,
	);
	writeFileSync(join(folder, "meta/_journal.json"), JSON.stringify(journal));
	for (const entry of journal.entries)
		copyFileSync(`drizzle/${entry.tag}.sql`, join(folder, `${entry.tag}.sql`));
	const path = join(directory, "app.sqlite");
	const old = await Effect.runPromise(
		createDatabase({
			databasePath: path,
			migrationsFolder: folder,
		}),
	);
	old.client.$client.exec(`
		INSERT INTO writings (id, title, created_at, updated_at) VALUES (1, 'Essay', 1, 2);
		INSERT INTO writing_chapters (id, writing_id, title, position, content, word_count, created_at, updated_at)
		VALUES (1, 1, 'Chapter', 0, '{"root":{}}', 7, 1, 2);
	`);
	old.client.$client.close(false);
	try {
		const upgraded = await open(path);
		try {
			expect(loadChapter(upgraded.client, 1)).toMatchObject({
				title: "Chapter",
				content: '{"root":{}}',
				wordCount: 7,
				updatedAt: 2,
			});
			expect(readChapterMarketing(upgraded.client, 1)).toEqual({
				revision: 0,
				marketing: emptyChapterMarketing,
			});
		} finally {
			upgraded.client.$client.close(false);
		}
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
});

test("marketing starts empty and saves independently of manuscript revisions", () =>
	withDatabase((db) => {
		const { id: writingId, firstChapterId: chapterId } = createWriting(
			db,
			"Essay",
			1,
		);
		expect(readChapterMarketing(db, chapterId)).toEqual({
			revision: 0,
			marketing: emptyChapterMarketing,
		});
		const before = loadChapter(db, chapterId);
		const marketing = {
			...emptyChapterMarketing,
			title: "Launch title",
			tags: ["essay"],
		};
		expect(
			saveChapterMarketing(db, { chapterId, revision: 0, marketing }),
		).toEqual({
			revision: 1,
			marketing,
		});
		expect(loadChapter(db, chapterId)).toMatchObject({
			content: before?.content,
			title: before?.title,
			updatedAt: before?.updatedAt,
			revision: before?.revision,
		});
		expect(loadChapter(db, chapterId)).not.toHaveProperty("marketing");
		expect(loadWriting(db, writingId)?.chapters[0]).not.toHaveProperty(
			"marketing",
		);
		expect(createChapter(db, writingId)).not.toHaveProperty("marketing");
		updateChapter(
			db,
			chapterId,
			{ title: "Manuscript title", content: "{}" },
			2,
		);
		expect(readChapterMarketing(db, chapterId)).toEqual({
			revision: 1,
			marketing,
		});
		expect(() =>
			saveChapterMarketing(db, {
				chapterId,
				revision: 0,
				marketing: emptyChapterMarketing,
			}),
		).toThrow("conflict");
		expect(readChapterMarketing(db, chapterId)).toEqual({
			revision: 1,
			marketing,
		});
	}));

test("missing chapters and invalid marketing never create a saved record", () =>
	withDatabase((db) => {
		expect(() => readChapterMarketing(db, 999)).toThrow("Chapter not found");
		expect(() =>
			saveChapterMarketing(db, {
				chapterId: 999,
				revision: 0,
				marketing: emptyChapterMarketing,
			}),
		).toThrow("Chapter not found");
		const { firstChapterId: chapterId } = createWriting(db, "Essay");
		expect(() =>
			saveChapterMarketing(db, {
				chapterId,
				revision: -1,
				marketing: emptyChapterMarketing,
			}),
		).toThrow();
		expect(() =>
			saveChapterMarketing(db, {
				chapterId,
				revision: 0,
				marketing: { ...emptyChapterMarketing, links: ["javascript:alert(1)"] },
			}),
		).toThrow();
		expect(readChapterMarketing(db, chapterId).revision).toBe(0);
	}));

test("saves only references to images on the database's shared volume", () =>
	withDatabase(async (db, path) => {
		const { firstChapterId: chapterId } = createWriting(db, "Essay");
		const name = "00000000-0000-0000-0000-000000000000.png";
		expect(() =>
			saveChapterMarketing(db, {
				chapterId,
				revision: 0,
				marketing: {
					...emptyChapterMarketing,
					images: [{ name, alt: "Missing" }],
				},
			}),
		).toThrow("Stored image not found");
		const image = await saveImage(imageDirectory(path), {
			type: "image/png",
			size: 3,
			arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
		});
		if (!image.ok) throw new Error(image.reason);
		const marketing = {
			...emptyChapterMarketing,
			images: [{ name: image.name, alt: "Cover" }],
			cover: image.name,
		};
		expect(
			saveChapterMarketing(db, { chapterId, revision: 0, marketing }),
		).toEqual({
			revision: 1,
			marketing,
		});
		expect(() =>
			saveChapterMarketing(db, {
				chapterId,
				revision: 1,
				marketing: {
					...marketing,
					images: [{ name: "../outside.png", alt: "" }],
				},
			}),
		).toThrow();
	}));

test("chapter and writing trash restore the marketing data and its revision", () =>
	withDatabase((db) => {
		const { id, firstChapterId: chapterId } = createWriting(db, "Essay");
		createChapter(db, id);
		const marketing = {
			...emptyChapterMarketing,
			title: "Keep this launch copy",
		};
		saveChapterMarketing(db, { chapterId, revision: 0, marketing });
		const chapterTrash = trashChapter(db, chapterId);
		if (!chapterTrash) throw new Error("Chapter was not trashed");
		restoreTrashItem(db, chapterTrash.id);
		expect(readChapterMarketing(db, chapterId)).toEqual({
			revision: 1,
			marketing,
		});
		const writingTrash = trashWriting(db, id);
		if (!writingTrash) throw new Error("Writing was not trashed");
		restoreTrashItem(db, writingTrash.id);
		expect(readChapterMarketing(db, chapterId)).toEqual({
			revision: 1,
			marketing,
		});
	}));
