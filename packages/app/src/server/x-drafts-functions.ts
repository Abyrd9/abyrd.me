import { createServerFn } from "@tanstack/react-start";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { readPostText } from "#/components/x-draft-text";
import { xDrafts } from "./database/schema";
import { runSignedIn } from "./signed-in";

export type XDraft = typeof xDrafts.$inferSelect;

const identity = z.object({
	id: z.number().int().positive(),
	version: z.number().int().nonnegative(),
});

const post = z.object({
	id: z.uuid(),
	content: z.string().max(100_000).nullable(),
	imageUrl: z
		.string()
		.regex(/^\/api\/writing-images\/[0-9a-f-]{36}\.(png|jpg|webp|gif)$/)
		.nullable(),
});

const snapshot = identity.extend({
	title: z.string().trim().max(300),
	status: z.enum(["draft", "ready"]),
	postedAt: z.number().int().positive().nullable(),
	posts: z
		.array(post)
		.min(1)
		.max(100)
		.refine(
			(posts) => new Set(posts.map(({ id }) => id)).size === posts.length,
		),
});

export const listXDrafts = createServerFn({ method: "GET" }).handler(() =>
	runSignedIn((db) =>
		db
			.select()
			.from(xDrafts)
			.orderBy(desc(xDrafts.updatedAt), desc(xDrafts.id))
			.all(),
	),
);

export const createXDraft = createServerFn({ method: "POST" }).handler(() =>
	runSignedIn((db) => {
		const now = Date.now();
		return db
			.insert(xDrafts)
			.values({
				status: "draft",
				posts: [{ id: crypto.randomUUID(), content: null, imageUrl: null }],
				createdAt: now,
				updatedAt: now,
			})
			.returning()
			.get();
	}),
);

export const saveXDraft = createServerFn({ method: "POST" })
	.validator((input: unknown) => snapshot.parse(input))
	.handler(({ data: { id, version, ...changes } }) =>
		runSignedIn((db) => {
			for (const post of changes.posts) readPostText(post.content);
			return (
				db
					.update(xDrafts)
					.set({ ...changes, version: version + 1, updatedAt: Date.now() })
					.where(and(eq(xDrafts.id, id), eq(xDrafts.version, version)))
					.returning({ version: xDrafts.version, updatedAt: xDrafts.updatedAt })
					.get() ?? null
			);
		}),
	);

export const deleteXDraft = createServerFn({ method: "POST" })
	.validator((input: unknown) => identity.parse(input))
	.handler(({ data: { id, version } }) =>
		runSignedIn(
			(db) =>
				db
					.delete(xDrafts)
					.where(and(eq(xDrafts.id, id), eq(xDrafts.version, version)))
					.returning({ id: xDrafts.id })
					.get() !== undefined,
		),
	);
