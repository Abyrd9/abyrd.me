import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { AppDatabaseClient } from "./database/service";
import {
	addMemoryCard,
	createMemoryDeck,
	deleteMemoryCard,
	deleteMemoryDeck,
	loadMemoryDecks,
	memoryCardFields,
	memoryDeckFields,
	memoryId,
	refetchMemoryCard,
} from "./memory-decks";

const json = (value: unknown, isError = false) => ({
	isError,
	content: [
		{ type: "text", text: JSON.stringify(value) } satisfies {
			type: "text";
			text: string;
		},
	],
});

export const registerMemoryTools = (
	server: McpServer,
	db: AppDatabaseClient,
) => {
	server.registerTool(
		"refetch_memory_card",
		{
			description: "Refresh a card's NET text and surrounding verses.",
			inputSchema: z.object({ id: memoryId }),
		},
		async ({ id }) => {
			try {
				return json(await refetchMemoryCard(db, id));
			} catch (error) {
				return json(
					error instanceof Error ? error.message : "Couldn't refresh the card.",
					true,
				);
			}
		},
	);
	server.registerTool(
		"list_memory_decks",
		{
			description:
				"List Bible memory decks with their cards in order. All Scripture is NET.",
			annotations: { readOnlyHint: true },
			inputSchema: z.object({}),
		},
		() => json(loadMemoryDecks(db)),
	);
	server.registerTool(
		"create_memory_deck",
		{
			description:
				"Create a Bible memory deck with a title and optional short description.",
			inputSchema: memoryDeckFields,
		},
		(fields) => json(createMemoryDeck(db, fields)),
	);
	server.registerTool(
		"add_memory_card",
		{
			description:
				"Add a card at the end of a deck by fetching a reference from the NET Bible. Optional hint is a context clue. Verse text cannot be supplied or edited.",
			inputSchema: memoryCardFields,
		},
		async (fields) => {
			try {
				return json(await addMemoryCard(db, fields));
			} catch (error) {
				return json(
					error instanceof Error ? error.message : "Couldn't add the card.",
					true,
				);
			}
		},
	);
	server.registerTool(
		"delete_memory_card",
		{
			description: "Permanently delete a Bible memory card.",
			annotations: { destructiveHint: true },
			inputSchema: z.object({ id: memoryId }),
		},
		({ id }) =>
			deleteMemoryCard(db, id)
				? json({ ok: true })
				: json("Card not found.", true),
	);
	server.registerTool(
		"delete_memory_deck",
		{
			description: "Permanently delete a Bible memory deck and all its cards.",
			annotations: { destructiveHint: true },
			inputSchema: z.object({ id: memoryId }),
		},
		({ id }) =>
			deleteMemoryDeck(db, id)
				? json({ ok: true })
				: json("Deck not found.", true),
	);
};
