import { createServerFn } from "@tanstack/react-start";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { memoryCards, memoryDecks } from "./database/schema";
import {
	addMemoryCard,
	createMemoryDeck,
	deleteMemoryCard,
	deleteMemoryDeck,
	fetchNetVerse,
	loadMemoryDecks,
	memoryCardFields,
	memoryDeckFields,
	memoryId,
} from "./memory-decks";
import { runSignedIn } from "./signed-in";

export type MemoryDeck = Awaited<ReturnType<typeof listMemoryDecks>>[number];
export type MemoryCard = MemoryDeck["cards"][number];

export const listMemoryDecks = createServerFn({ method: "GET" }).handler(() =>
	runSignedIn(loadMemoryDecks),
);

export const previewMemoryVerse = createServerFn({ method: "POST" })
	.validator((input: unknown) =>
		memoryCardFields.pick({ reference: true }).parse(input),
	)
	.handler(({ data }) =>
		runSignedIn(async () => {
			try {
				return { text: await fetchNetVerse(data.reference), error: null };
			} catch (error) {
				return {
					text: null,
					error:
						error instanceof Error ? error.message : "Couldn't load the verse.",
				};
			}
		}),
	);

const action = z.discriminatedUnion("action", [
	memoryDeckFields.extend({ action: z.literal("createDeck") }),
	memoryDeckFields.extend({ action: z.literal("updateDeck"), id: memoryId }),
	z.object({ action: z.literal("deleteDeck"), id: memoryId }),
	memoryCardFields.extend({ action: z.literal("addCard") }),
	z.object({
		action: z.literal("updateHint"),
		id: memoryId,
		hint: z.string().trim().max(2000),
	}),
	z.object({ action: z.literal("deleteCard"), id: memoryId }),
	z.object({ action: z.literal("refetchCard"), id: memoryId }),
]);

export const changeMemoryDeck = createServerFn({ method: "POST" })
	.validator((input: unknown) => action.parse(input))
	.handler(({ data }) =>
		runSignedIn(async (db) => {
			try {
				switch (data.action) {
					case "createDeck":
						createMemoryDeck(db, data);
						break;
					case "updateDeck":
						if (
							!db
								.update(memoryDecks)
								.set({ title: data.title, description: data.description })
								.where(eq(memoryDecks.id, data.id))
								.returning()
								.get()
						)
							throw new Error("Deck not found.");
						break;
					case "deleteDeck":
						if (!deleteMemoryDeck(db, data.id))
							throw new Error("Deck not found.");
						break;
					case "addCard":
						await addMemoryCard(db, data);
						break;
					case "updateHint":
						if (
							!db
								.update(memoryCards)
								.set({ hint: data.hint })
								.where(eq(memoryCards.id, data.id))
								.returning()
								.get()
						)
							throw new Error("Card not found.");
						break;
					case "deleteCard":
						if (!deleteMemoryCard(db, data.id))
							throw new Error("Card not found.");
						break;
					case "refetchCard": {
						const card = db
							.select()
							.from(memoryCards)
							.where(eq(memoryCards.id, data.id))
							.get();
						if (!card) throw new Error("Card not found.");
						const text = await fetchNetVerse(card.reference);
						db.update(memoryCards)
							.set({ text })
							.where(eq(memoryCards.id, data.id))
							.run();
					}
				}
				return { error: null };
			} catch (error) {
				return {
					error:
						error instanceof Error
							? error.message
							: "Couldn't save. Try again.",
				};
			}
		}),
	);
