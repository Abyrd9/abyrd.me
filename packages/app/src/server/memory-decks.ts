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

export const fetchMemoryContext = async (reference: string) => {
	const range = parseMemoryReference(reference);
	if (!range) return null;
	try {
		const url = new URL("https://labs.bible.org/api/");
		url.searchParams.set(
			"passage",
			`${range.book} ${range.chapter}:${Math.max(1, range.start - 2)}-${range.end + 2}`,
		);
		url.searchParams.set("type", "json");
		const response = await fetch(url, { signal: AbortSignal.timeout(3000) });
		if (!response.ok) return null;
		const rows = z
			.array(
				z.object({
					bookname: z.string(),
					chapter: z.string(),
					verse: z.string(),
					text: z.string(),
				}),
			)
			.parse(await response.json());
		const surrounding = rows
			.filter(
				(row) =>
					row.bookname.toLowerCase() === range.book.toLowerCase() &&
					Number(row.chapter) === range.chapter &&
					Number.isInteger(Number(row.verse)),
			)
			.map((row) => ({
				verse: Number(row.verse),
				text: cleanNetResponse([row]),
			}));
		return {
			before: surrounding
				.filter(
					(row) =>
						row.verse >= Math.max(1, range.start - 2) &&
						row.verse < range.start,
				)
				.sort((a, b) => a.verse - b.verse)
				.slice(-2),
			after: surrounding
				.filter((row) => row.verse > range.end && row.verse <= range.end + 2)
				.sort((a, b) => a.verse - b.verse)
				.slice(0, 2),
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
