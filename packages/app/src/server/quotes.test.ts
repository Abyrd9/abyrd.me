import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { createDatabase } from "./database/service";
import { createQuote, deleteQuote, loadQuotes, updateQuote } from "./quotes";

test("creates, edits, orders, and permanently deletes quotes", async () => {
	const directory = mkdtempSync(join(tmpdir(), "abyrd-quotes-"));

	try {
		const database = await Effect.runPromise(
			createDatabase({
				databasePath: join(directory, "app.sqlite"),
				migrationsFolder: join(process.cwd(), "drizzle"),
			}),
		);

		const first = createQuote(database.client, {
			text: "First quote",
			createdAt: 1,
		});
		const second = createQuote(database.client, {
			text: "Second quote",
			attribution: "Someone",
			sourceNote: "A book",
			createdAt: 2,
		});
		const third = createQuote(database.client, {
			text: "Third quote",
			sourceUrl: "https://example.com/source",
			sourceOrder: 2,
			createdAt: 3,
		});
		const fourth = createQuote(database.client, {
			text: "Fourth quote",
			sourceUrl: "https://example.com/source",
			sourceOrder: 1,
			createdAt: 4,
		});

		expect(loadQuotes(database.client).map((quote) => quote.text)).toEqual([
			"Fourth quote",
			"Third quote",
			"Second quote",
			"First quote",
		]);
		expect(third.sourceOrder).toBe(2);
		expect(fourth.sourceOrder).toBe(1);

		updateQuote(database.client, first.id, {
			text: "Edited quote",
			sourceUrl: "https://example.com/quote",
			updatedAt: 3,
		});
		updateQuote(database.client, third.id, {
			text: "Edited third",
			sourceUrl: "https://example.com/source",
			updatedAt: 5,
		});
		expect(
			loadQuotes(database.client).find((quote) => quote.id === first.id),
		).toMatchObject({
			text: "Edited quote",
			sourceUrl: "https://example.com/quote",
		});
		expect(
			loadQuotes(database.client).find((quote) => quote.id === third.id),
		).toMatchObject({
			text: "Edited third",
			sourceOrder: 2,
		});

		deleteQuote(database.client, second.id);
		expect(loadQuotes(database.client)).toHaveLength(3);

		database.client.$client.close(false);
	} finally {
		rmSync(directory, { force: true, recursive: true });
	}
});
