import { expect, spyOn, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleKindleMcp } from "./kindle-mcp";

test("MCP manages NET-only memory decks and cards, rejecting missing passages and cascading deletion", async () => {
	const directory = mkdtempSync(join(tmpdir(), "abyrd-memory-mcp-"));
	const oldPath = process.env.APP_DATABASE_PATH;
	const oldToken = process.env.APP_MCP_TOKEN;
	const token = "memory-test-token-at-least-32-characters";
	process.env.APP_DATABASE_PATH = join(directory, "test.sqlite");
	process.env.APP_MCP_TOKEN = token;
	const net = spyOn(globalThis, "fetch").mockImplementation(async () =>
		Response.json([
			{
				bookname: "Ephesians",
				chapter: "5",
				verse: "21",
				text: "Submit to one another out of reverence for <b>Christ</b>.",
			},
		]),
	);
	try {
		const call = async (name: string, args: unknown) => {
			const response = await handleKindleMcp(
				new Request("http://localhost:3001/api/mcp", {
					method: "POST",
					headers: {
						"content-type": "application/json",
						accept: "application/json, text/event-stream",
						authorization: `Bearer ${token}`,
					},
					body: JSON.stringify({
						jsonrpc: "2.0",
						id: 1,
						method: "tools/call",
						params: { name, arguments: args },
					}),
				}),
			);
			const body = await response.json();
			return {
				isError: Boolean(body.result.isError),
				value: JSON.parse(body.result.content[0].text),
			};
		};
		const deck = (
			await call("create_memory_deck", {
				title: "Life together",
				description: "Daily verses",
			})
		).value;
		const first = await call("add_memory_card", {
			deckId: deck.id,
			reference: " Ephesians 5:21 ",
			hint: "Mutual submission",
		});
		expect(first).toMatchObject({
			isError: false,
			value: {
				deckId: deck.id,
				reference: "Ephesians 5:21",
				text: "Submit to one another out of reverence for Christ.",
				translation: "NET",
				hint: "Mutual submission",
				position: 0,
			},
		});
		const second = (
			await call("add_memory_card", {
				deckId: deck.id,
				reference: "Genesis 1:27–28",
			})
		).value;
		expect(second.position).toBe(1);
		expect(net.mock.calls.map((call: unknown[]) => String(call[0]))).toContain(
			"https://labs.bible.org/api/?passage=Genesis+1%3A27-28&type=json",
		);
		expect((await call("list_memory_decks", {})).value).toMatchObject([
			{
				id: deck.id,
				title: "Life together",
				description: "Daily verses",
				cards: [{ id: first.value.id }, { id: second.id }],
			},
		]);
		net.mockImplementation(async (input: Parameters<typeof fetch>[0]) => {
			const passage = new URL(String(input)).searchParams.get("passage");
			if (passage === "Ephesians 5:21")
				return Response.json([
					{
						bookname: "Ephesians",
						chapter: "5",
						verse: "21",
						text: "Refreshed <b>verse</b>.",
					},
				]);
			return Response.json(
				[19, 20, 21, 22, 23, 24].map((verse) => ({
					bookname: "Ephesians",
					chapter: "5",
					verse: String(verse),
					text: `Verse &amp; ${verse}`,
				})),
			);
		});
		expect(
			await call("refetch_memory_card", { id: first.value.id }),
		).toMatchObject({
			isError: false,
			value: {
				text: "Refreshed verse.",
				context: {
					before: [
						{ verse: 19, text: "Verse & 19" },
						{ verse: 20, text: "Verse & 20" },
					],
					after: [
						{ verse: 22, text: "Verse & 22" },
						{ verse: 23, text: "Verse & 23" },
					],
				},
			},
		});
		expect((await call("refetch_memory_card", { id: 999999 })).isError).toBe(
			true,
		);
		net.mockImplementation(async (input: Parameters<typeof fetch>[0]) => {
			const passage = new URL(String(input)).searchParams.get("passage");
			if (passage === "Ephesians 5:21")
				return Response.json([
					{
						bookname: "Ephesians",
						chapter: "5",
						verse: "21",
						text: "Still saved.",
					},
				]);
			throw new Error("context unavailable");
		});
		expect(
			await call("refetch_memory_card", { id: first.value.id }),
		).toMatchObject({
			isError: false,
			value: { text: "Still saved.", context: null },
		});
		net.mockResolvedValue(Response.json([]));
		expect(
			await call("add_memory_card", {
				deckId: deck.id,
				reference: "Unknown 99:99",
			}),
		).toEqual({ isError: true, value: "Couldn't find that reference" });
		expect((await call("list_memory_decks", {})).value[0].cards).toHaveLength(
			2,
		);
		net.mockResolvedValue(new Response(null, { status: 400 }));
		expect(
			await call("add_memory_card", {
				deckId: deck.id,
				reference: "NotABook 999:999",
			}),
		).toEqual({
			isError: true,
			value: "Couldn't find that reference",
		});
		net.mockRejectedValue(new Error("offline"));
		expect(
			await call("add_memory_card", { deckId: deck.id, reference: "John 1:1" }),
		).toEqual({
			isError: true,
			value: "Couldn't reach the NET Bible. Try again.",
		});
		expect(
			(await call("add_memory_card", { deckId: 999999, reference: "John 1:1" }))
				.value,
		).toBe("Deck not found.");
		expect(await call("delete_memory_card", { id: first.value.id })).toEqual({
			isError: false,
			value: { ok: true },
		});
		expect(
			(await call("list_memory_decks", {})).value[0].cards.map(
				(card: { id: number }) => card.id,
			),
		).toEqual([second.id]);
		await call("delete_memory_deck", { id: deck.id });
		expect((await call("list_memory_decks", {})).value).toEqual([]);
		expect((await call("delete_memory_card", { id: second.id })).isError).toBe(
			true,
		);
		expect((await call("delete_memory_deck", { id: deck.id })).isError).toBe(
			true,
		);
	} finally {
		net.mockRestore();
		if (oldPath === undefined) delete process.env.APP_DATABASE_PATH;
		else process.env.APP_DATABASE_PATH = oldPath;
		if (oldToken === undefined) delete process.env.APP_MCP_TOKEN;
		else process.env.APP_MCP_TOKEN = oldToken;
		rmSync(directory, { recursive: true, force: true });
	}
});
