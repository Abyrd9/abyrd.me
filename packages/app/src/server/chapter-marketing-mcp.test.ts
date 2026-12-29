import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { initializeDatabase } from "./database/service";
import { handleKindleMcp } from "./kindle-mcp";
import { MAX_IMAGE_BYTES } from "./writing-images";

const TOKEN = "test-only-token-at-least-32-characters";

test("chapter marketing MCP preserves edits, checks revisions, and keeps image reads chapter-bound", async () => {
	const directory = mkdtempSync(join(tmpdir(), "chapter-marketing-mcp-"));
	const oldPath = process.env.APP_DATABASE_PATH;
	const oldToken = process.env.APP_MCP_TOKEN;
	process.env.APP_DATABASE_PATH = join(directory, "test.sqlite");
	process.env.APP_MCP_TOKEN = TOKEN;
	try {
		await Effect.runPromise(initializeDatabase.pipe(Effect.orDie));
		const request = (name: string, args: unknown, authenticated = true) =>
			handleKindleMcp(
				new Request("http://localhost:3001/api/mcp", {
					method: "POST",
					headers: {
						"content-type": "application/json",
						accept: "application/json, text/event-stream",
						...(authenticated ? { authorization: `Bearer ${TOKEN}` } : {}),
					},
					body: JSON.stringify({
						jsonrpc: "2.0",
						id: 1,
						method: "tools/call",
						params: { name, arguments: args },
					}),
				}),
			);
		const call = async (name: string, args: unknown) => {
			const response = await request(name, args);
			const body = await response.json();
			expect(body.error).toBeUndefined();
			return {
				isError: Boolean(body.result.isError),
				value: body.result.isError
					? body.result.content[0].text
					: JSON.parse(body.result.content[0].text),
			};
		};
		for (const name of [
			"read_chapter_marketing",
			"update_chapter_marketing",
			"upload_chapter_marketing_image",
			"read_chapter_marketing_image",
		])
			expect((await request(name, {}, false)).status).toBe(401);

		const writing = await call("create_writing", { title: "Marketing" });
		const chapterId = writing.value.firstChapterId;
		const other = await call("create_chapter", { writingId: writing.value.id });
		expect(
			(await call("read_chapter_marketing", { chapterId })).value.revision,
		).toBe(0);
		const updated = await call("update_chapter_marketing", {
			chapterId,
			revision: 0,
			patch: { title: "A launch", tags: ["essay"] },
		});
		expect(updated.isError).toBe(false);
		expect(
			(
				await call("update_chapter_marketing", {
					chapterId,
					revision: 0,
					patch: { title: "Stale" },
				})
			).isError,
		).toBe(true);
		const base64 = Buffer.alloc(MAX_IMAGE_BYTES, 42).toString("base64");
		const uploaded = await call("upload_chapter_marketing_image", {
			chapterId,
			revision: updated.value.revision,
			contentType: "image/png",
			base64,
			alt: "Harbor",
			cover: true,
		});
		expect(uploaded).toMatchObject({ isError: false });
		expect(
			(
				await call("upload_chapter_marketing_image", {
					chapterId,
					revision: uploaded.value.revision,
					contentType: "image/png",
					base64: Buffer.alloc(MAX_IMAGE_BYTES + 1, 42).toString("base64"),
					alt: "Too large",
				})
			).isError,
		).toBe(true);
		expect(uploaded.value.marketing).toMatchObject({
			title: "A launch",
			tags: ["essay"],
			images: [{ name: uploaded.value.name, alt: "Harbor" }],
			cover: uploaded.value.name,
		});
		expect(
			(
				await call("read_chapter_marketing_image", {
					chapterId,
					name: uploaded.value.name,
				})
			).value,
		).toEqual({ name: uploaded.value.name, contentType: "image/png", base64 });
		expect(
			(
				await call("read_chapter_marketing_image", {
					chapterId: other.value.id,
					name: uploaded.value.name,
				})
			).isError,
		).toBe(true);
		expect(
			(
				await call("update_chapter_marketing", {
					chapterId: other.value.id,
					revision: 0,
					patch: { images: [{ name: uploaded.value.name, alt: "Stolen" }] },
				})
			).isError,
		).toBe(true);
		expect(
			(
				await call("read_chapter_marketing_image", {
					chapterId,
					name: "../test.sqlite",
				})
			).isError,
		).toBe(true);
		expect(
			(await call("read_chapter_marketing", { chapterId: 999999 })).isError,
		).toBe(true);
		expect(
			(
				await call("upload_chapter_marketing_image", {
					chapterId,
					revision: uploaded.value.revision,
					contentType: "image/png",
					base64: "https://example.com/image.png",
					alt: "",
				})
			).isError,
		).toBe(true);
	} finally {
		if (oldPath === undefined) delete process.env.APP_DATABASE_PATH;
		else process.env.APP_DATABASE_PATH = oldPath;
		if (oldToken === undefined) delete process.env.APP_MCP_TOKEN;
		else process.env.APP_MCP_TOKEN = oldToken;
		rmSync(directory, { force: true, recursive: true });
	}
});
