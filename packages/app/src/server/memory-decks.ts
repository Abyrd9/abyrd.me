import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import {
	normalizeMemoryReference,
	parseMemoryReference,
} from "#/components/memory-reference";
import { memoryCards, memoryDecks } from "./database/schema";
import type { AppDatabaseClient } from "./database/service";
import { cleanNetResponse } from "./net-response";

export const memoryId = z.number().int().positive();
export const memoryDeckFields = z.object({
	title: z.string().trim().min(1).max(300),
	description: z.string().trim().max(1000).default(""),
});
export const memoryCardFields = z.object({
	deckId: memoryId,
	reference: z
		.string()
		.transform(normalizeMemoryReference)
		.pipe(z.string().min(1).max(300)),
	hint: z.string().trim().max(2000).default(""),
});

export const loadMemoryDecks = (db: AppDatabaseClient) => {
	const cards = db
		.select()
		.from(memoryCards)
		.orderBy(memoryCards.position, memoryCards.id)
		.all();
	return db
		.select()
		.from(memoryDecks)
		.orderBy(memoryDecks.id)
		.all()
		.map((deck) => ({
			...deck,
			cards: cards.filter((card) => card.deckId === deck.id),
		}));
};

export const fetchNetVerse = async (reference: string) => {
	const url = new URL("https://labs.bible.org/api/");
	url.searchParams.set("passage", normalizeMemoryReference(reference));
	url.searchParams.set("type", "json");
	let response: Response;
	try {
		response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
	} catch {
		throw new Error("Couldn't reach the NET Bible. Try again.");
	}
	if (response.status === 400 || response.status === 404)
		throw new Error("Couldn't find that reference");
	if (!response.ok) throw new Error("Couldn't reach the NET Bible. Try again.");
	let input: unknown;
	try {
		input = await response.json();
	} catch {
		throw new Error("Couldn't read the NET Bible response. Try again.");
	}
	return cleanNetResponse(input);
};

const netRow = z.object({
	bookname: z.string(),
	chapter: z.string(),
	verse: z.string(),
	text: z.string(),
});

/**
 * Up to two verses on each side of a reference, within its chapter. Each verse
 * is requested on its own: the NET API answers a verse past the chapter's end
 * with verse 1, and truncates ranges that run past it, so only an exact
 * chapter-and-verse match counts. Book names aren't compared because NET
 * renames some ("Psalm" comes back as "Psalms").
 */
export const fetchMemoryContext = async (reference: string) => {
	const range = parseMemoryReference(reference);
	if (!range) return null;
	const fetchVerse = async (verse: number) => {
		const url = new URL("https://labs.bible.org/api/");
		url.searchParams.set("passage", `${range.book} ${range.chapter}:${verse}`);
		url.searchParams.set("type", "json");
		const response = await fetch(url, { signal: AbortSignal.timeout(3000) });
		if (!response.ok) throw new Error(`NET returned ${response.status}`);
		const text = await response.text();
		if (!text.trim()) return null;
		const row = z
			.array(netRow)
			.parse(JSON.parse(text))
			.find(
				(row) =>
					Number(row.chapter) === range.chapter && Number(row.verse) === verse,
			);
		return row ? { verse, text: cleanNetResponse([row]) } : null;
	};
	const isVerse = <T>(row: T | null): row is T => row !== null;
	try {
		const before = [range.start - 2, range.start - 1].filter(
			(verse) => verse >= 1,
		);
		const after = [range.end + 1, range.end + 2];
		const [beforeRows, afterRows] = await Promise.all([
			Promise.all(before.map(fetchVerse)),
			Promise.all(after.map(fetchVerse)),
		]);
		return {
			before: beforeRows.filter(isVerse),
			// Stop at the first missing verse: that's the end of the chapter.
			after: afterRows
				.slice(
					0,
					afterRows.indexOf(null) === -1 ? undefined : afterRows.indexOf(null),
				)
				.filter(isVerse),
		};
	} catch {
		return null;
	}
};

const fetchMemoryPassage = async (reference: string) => {
	const [text, context] = await Promise.all([
		fetchNetVerse(reference),
		fetchMemoryContext(reference),
	]);
	return { text, context };
};

export const refetchMemoryCard = async (db: AppDatabaseClient, id: number) => {
	const card = db
		.select()
		.from(memoryCards)
		.where(eq(memoryCards.id, id))
		.get();
	if (!card) throw new Error("Card not found.");
	const passage = await fetchMemoryPassage(card.reference);
	return db
		.update(memoryCards)
		.set(passage)
		.where(eq(memoryCards.id, id))
		.returning()
		.get();
};

export const createMemoryDeck = (
	db: AppDatabaseClient,
	fields: z.infer<typeof memoryDeckFields>,
) => db.insert(memoryDecks).values(fields).returning().get();

export const addMemoryCard = async (
	db: AppDatabaseClient,
	fields: z.infer<typeof memoryCardFields>,
) => {
	if (
		!db
			.select()
			.from(memoryDecks)
			.where(eq(memoryDecks.id, fields.deckId))
			.get()
	)
		throw new Error("Deck not found.");
	const passage = await fetchMemoryPassage(fields.reference);
	// Assign the position after the fetch, so concurrent additions keep their order.
	return db.transaction((tx) => {
		const { position } = tx
			.select({
				position: sql<number>`coalesce(max(${memoryCards.position}), -1) + 1`,
			})
			.from(memoryCards)
			.where(eq(memoryCards.deckId, fields.deckId))
			.get() ?? { position: 0 };
		return tx
			.insert(memoryCards)
			.values({ ...fields, ...passage, position, translation: "NET" })
			.returning()
			.get();
	});
};

export const deleteMemoryCard = (db: AppDatabaseClient, id: number) =>
	db.delete(memoryCards).where(eq(memoryCards.id, id)).returning().get() ??
	null;

export const deleteMemoryDeck = (db: AppDatabaseClient, id: number) =>
	db.delete(memoryDecks).where(eq(memoryDecks.id, id)).returning().get() ??
	null;
