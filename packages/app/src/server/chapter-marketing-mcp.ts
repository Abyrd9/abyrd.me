import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { chapterMarketing } from "#/chapter-marketing";
import {
	readChapterMarketing,
	saveChapterMarketing,
} from "./chapter-marketing";
import type { AppDatabaseClient } from "./database/service";
import {
	imageDirectory,
	MAX_IMAGE_BYTES,
	readImage,
	saveImage,
} from "./writing-images";

const id = z.number().int().positive();
const revision = z.number().int().nonnegative();
const json = (value: unknown) => ({
	content: [{ type: "text" as const, text: JSON.stringify(value) }],
});
const fail = (message: string) => ({ isError: true, ...json(message) });
const guarded =
	<Input>(run: (input: Input) => unknown | Promise<unknown>) =>
	async (input: Input) => {
		try {
			return json(await run(input));
		} catch (error) {
			return fail(
				error instanceof Error ? error.message : "Marketing operation failed.",
			);
		}
	};

/** Registered only behind the writing MCP endpoint's bearer authentication. */
export const registerChapterMarketingTools = (
	server: McpServer,
	db: AppDatabaseClient,
) => {
	server.registerTool(
		"read_chapter_marketing",
		{
			description:
				"Read private chapter marketing metadata and its revision. This does not publish anything.",
			annotations: { readOnlyHint: true },
			inputSchema: z.object({ chapterId: id }),
		},
		guarded(({ chapterId }) => readChapterMarketing(db, chapterId)),
	);
	server.registerTool(
		"update_chapter_marketing",
		{
			description:
				"Update only supplied marketing fields using the revision from read_chapter_marketing. Arrays replace their field. Images must already belong to this chapter; upload new images separately. Status is metadata only; nothing is published.",
			annotations: { readOnlyHint: false },
			inputSchema: z.object({
				chapterId: id,
				revision,
				patch: z.object(chapterMarketing.shape).partial().strict(),
			}),
		},
		guarded(({ chapterId, revision, patch }) => {
			const current = readChapterMarketing(db, chapterId);
			const marketing = chapterMarketing.parse({
				...current.marketing,
				...patch,
			});
			const names = new Set(
				current.marketing.images.map((image) => image.name),
			);
			if (marketing.images.some((image) => !names.has(image.name)))
				throw new Error(
					"Upload new images with upload_chapter_marketing_image.",
				);
			return saveChapterMarketing(db, { chapterId, revision, marketing });
		}),
	);
	server.registerTool(
		"upload_chapter_marketing_image",
		{
			description:
				"Upload private base64 image bytes and attach the image to this chapter without replacing other metadata. Optionally set it as the cover. No paths, URLs, or publishing.",
			annotations: { readOnlyHint: false },
			inputSchema: z.object({
				chapterId: id,
				revision,
				contentType: z.enum([
					"image/png",
					"image/jpeg",
					"image/webp",
					"image/gif",
				]),
				base64: z
					.string()
					.min(4)
					.max(4 * Math.ceil(MAX_IMAGE_BYTES / 3))
					.regex(/^[A-Za-z0-9+/]*={0,2}$/),
				alt: chapterMarketing.shape.images.element.shape.alt,
				cover: z.boolean().optional(),
			}),
		},
		guarded(
			async ({ chapterId, revision, contentType, base64, alt, cover }) => {
				const current = readChapterMarketing(db, chapterId);
				if (current.revision !== revision)
					throw new Error("Marketing changed. Read it again before uploading.");
				if (current.marketing.images.length >= 50)
					throw new Error("A chapter can have at most 50 images.");
				const bytes = Buffer.from(base64, "base64");
				if (bytes.toString("base64") !== base64)
					throw new Error("Use canonical base64 image bytes.");
				const saved = await saveImage(imageDirectory(db.$client.filename), {
					type: contentType,
					size: bytes.length,
					arrayBuffer: async () => Uint8Array.from(bytes).buffer,
				});
				if (!saved.ok) throw new Error(saved.reason);
				return {
					...saveChapterMarketing(db, {
						chapterId,
						revision,
						marketing: {
							...current.marketing,
							images: [...current.marketing.images, { name: saved.name, alt }],
							cover: cover ? saved.name : current.marketing.cover,
						},
					}),
					name: saved.name,
				};
			},
		),
	);
	server.registerTool(
		"read_chapter_marketing_image",
		{
			description:
				"Read private image bytes as base64, only for an image attached to this chapter.",
			annotations: { readOnlyHint: true },
			inputSchema: z.object({ chapterId: id, name: z.string().max(100) }),
		},
		guarded(async ({ chapterId, name }) => {
			const current = readChapterMarketing(db, chapterId);
			if (!current.marketing.images.some((image) => image.name === name))
				throw new Error("Image not attached to this chapter.");
			const image = await readImage(imageDirectory(db.$client.filename), name);
			if (!image) throw new Error("Image not found.");
			return {
				name,
				contentType: image.contentType,
				base64: image.bytes.toString("base64"),
			};
		}),
	);
};
