import { createFileRoute, useBlocker } from "@tanstack/react-router";
import { useContext, useEffect, useMemo, useState } from "react";
import { CopyButton } from "#/components/CopyButton";
import { KindleDraftContext } from "#/components/KindleDraftContext";
import { Button } from "#/components/primitives/button";
import { XDraftEditor } from "#/components/XDraftEditor";
import { XDraftImage } from "#/components/XDraftImage";
import { readPostText } from "#/components/x-draft-text";
import {
	createXDraft,
	deleteXDraft,
	listXDrafts,
	saveXDraft,
	type XDraft,
} from "#/server/x-drafts-functions";

export const Route = createFileRoute("/_authenticated/x-drafts")({
	head: () => ({ meta: [{ title: "X Drafts · abyrd.me" }] }),
	loader: () => listXDrafts(),
	component: XDraftsPage,
});

const statusStyle = {
	draft: "bg-stone-200 text-stone-700 dark:bg-stone-700 dark:text-stone-200",
	ready: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
};

function XDraftsPage() {
	const initial = Route.useLoaderData();
	const [drafts, setDrafts] = useState(initial);
	const [draft, setDraft] = useState<XDraft | undefined>(initial[0]);
	const [saved, setSaved] = useState<XDraft | undefined>(initial[0]);
	const [query, setQuery] = useState("");
	const [focusId, setFocusId] = useState<string>();
	const [busy, setBusy] = useState(false);
	const [saving, setSaving] = useState(false);
	const [saveError, setSaveError] = useState<"failed" | "conflict">();
	const [actionError, setActionError] = useState("");
	const [uploads, setUploads] = useState(0);
	const dirty = draft !== saved;
	const pending = dirty || uploads > 0;
	const canSwitch = !pending && !busy && !saving;
	const dirtyDrafts = useContext(KindleDraftContext);

	useBlocker({
		shouldBlockFn: ({ next }) =>
			next.pathname !== "/sign-in" &&
			pending &&
			!window.confirm("Leave X Drafts with unsaved changes?"),
		enableBeforeUnload: pending,
	});

	useEffect(() => {
		if (!pending) return;
		dirtyDrafts?.current.add("x-drafts");
		return () => {
			dirtyDrafts?.current.delete("x-drafts");
		};
	}, [dirtyDrafts, pending]);

	useEffect(() => {
		if (!dirty || saving || saveError || !draft || !saved) return;
		const timer = window.setTimeout(async () => {
			setSaving(true);
			try {
				const result = await saveXDraft({
					data: { ...draft, version: saved.version },
				});
				if (!result) {
					setSaveError("conflict");
					return;
				}
				const next = { ...draft, ...result };
				setDrafts((current) => [
					next,
					...current.filter(({ id }) => id !== draft.id),
				]);
				// New edits may have landed while this snapshot was being saved.
				setDraft((current) => (current === draft ? next : current));
				setSaved(next);
			} catch {
				setSaveError("failed");
			} finally {
				setSaving(false);
			}
		}, 450);
		return () => window.clearTimeout(timer);
	}, [dirty, draft, saved, saveError, saving]);

	const previews = useMemo(
		() =>
			drafts.map((item) => ({
				item,
				preview: readPostText(item.posts[0]?.content ?? null),
			})),
		[drafts],
	);
	const search = query.trim().toLowerCase();
	const visible = previews.filter(({ item, preview }) =>
		`${item.title || "Untitled draft"} ${preview}`
			.toLowerCase()
			.includes(search),
	);
	const postTexts = useMemo(
		() => draft?.posts.map(({ content }) => readPostText(content)) ?? [],
		[draft?.posts],
	);

	const select = (next: XDraft | undefined) => {
		setDraft(next);
		setSaved(next);
		setFocusId(undefined);
		setActionError("");
	};

	const create = async () => {
		setBusy(true);
		setActionError("");
		try {
			const next = await createXDraft();
			setDrafts((current) => [next, ...current]);
			setQuery("");
			select(next);
			setFocusId(next.posts[0]?.id);
		} catch {
			setActionError("Could not create the draft. Try again.");
		} finally {
			setBusy(false);
		}
	};

	const remove = async () => {
		if (!saved || !window.confirm("Delete this draft and all its posts?"))
			return;
		setBusy(true);
		setActionError("");
		try {
			if (
				!(await deleteXDraft({
					data: { id: saved.id, version: saved.version },
				}))
			) {
				setActionError(
					"This draft changed in another tab. Reload before deleting it.",
				);
				return;
			}
			const next = drafts.filter(({ id }) => id !== saved.id);
			setDrafts(next);
			select(next[0]);
		} catch {
			setActionError("Could not delete the draft. Try again.");
		} finally {
			setBusy(false);
		}
	};

	return (
		<section className="my-5 grid min-h-[32rem] items-start rounded-lg border border-stone-300 bg-[#faf8f3] text-stone-950 md:grid-cols-[minmax(15rem,28%)_minmax(0,1fr)] dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100">
			<aside className="min-w-0 self-stretch border-b border-stone-300 bg-[#f3f0e9] p-4 md:rounded-l-lg md:border-r md:border-b-0 dark:border-stone-700 dark:bg-stone-950">
				<h1 className="font-book text-2xl">X Drafts</h1>
				<div className="mt-4 flex items-center gap-2">
					<input
						aria-label="Search drafts"
						className="min-h-9 w-full min-w-0 rounded-md border border-stone-300 bg-[#faf8f3] px-2 text-sm! placeholder:text-stone-600 dark:border-stone-700 dark:bg-stone-900 dark:placeholder:text-stone-400"
						onChange={(event) => setQuery(event.target.value)}
						placeholder="Search"
						type="search"
						value={query}
					/>
					<Button
						className="shrink-0"
						disabled={!canSwitch}
						onClick={create}
						type="button"
					>
						+ New
					</Button>
				</div>
				<ul className="mt-3 max-h-44 space-y-2 overflow-y-auto md:max-h-[65dvh]">
					{visible.map(({ item, preview }) => (
						<li key={item.id}>
							<button
								aria-current={item.id === draft?.id ? "true" : undefined}
								className={`w-full rounded-md border p-2.5 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-slate-500 ${item.id === draft?.id ? "border-slate-500 bg-[#e9edf0] dark:border-slate-400 dark:bg-slate-800" : "border-stone-300 bg-[#faf8f3] hover:border-stone-500 dark:border-stone-700 dark:bg-stone-900"} disabled:cursor-default`}
								disabled={!canSwitch && item.id !== draft?.id}
								onClick={() => {
									if (canSwitch && item.id !== draft?.id) select(item);
								}}
								type="button"
							>
								<span className="flex items-start justify-between gap-2">
									<span className="font-book min-w-0 truncate">
										{item.title || "Untitled draft"}
									</span>
									<span
										className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${statusStyle[item.status]}`}
									>
										{item.status === "ready" ? "Ready" : "Draft"}
									</span>
								</span>
								{preview && (
									<span className="mt-1 line-clamp-2 wrap-anywhere text-sm">
										{preview}
									</span>
								)}
								<span className="mt-1 block text-xs text-stone-600 dark:text-stone-400">
									{item.posts.length}{" "}
									{item.posts.length === 1 ? "post" : "posts"}
								</span>
							</button>
						</li>
					))}
				</ul>
				{!visible.length && (
					<p className="mt-2 text-sm text-stone-600 dark:text-stone-400">
						{search ? "No matching drafts." : "No drafts yet."}
					</p>
				)}
				{actionError && (
					<p
						className="mt-2 text-sm text-red-700 dark:text-red-300"
						role="alert"
					>
						{actionError}
					</p>
				)}
			</aside>
			{draft ? (
				<div className="min-w-0" key={draft.id}>
					<div className="mx-auto max-w-lg px-4 py-6 sm:px-6" inert={busy}>
						<input
							aria-label="Draft title"
							className="font-book w-full rounded-md border border-transparent bg-transparent p-1 text-center text-2xl! hover:border-stone-300 focus-visible:outline-slate-500 sm:text-3xl! dark:hover:border-stone-600"
							maxLength={300}
							onChange={(event) => {
								const title = event.target.value;
								setDraft({ ...draft, title });
							}}
							onBlur={() =>
								setDraft((current) =>
									current && current.title !== current.title.trim()
										? { ...current, title: current.title.trim() }
										: current,
								)
							}
							placeholder="Untitled draft"
							value={draft.title}
						/>
						<p className="mb-5 text-center text-sm text-stone-600 dark:text-stone-400">
							{draft.posts.length === 1
								? "Single post"
								: `${draft.posts.length}-post thread`}
						</p>
						<ol className="space-y-3">
							{draft.posts.map((post, index) => {
								const number = index + 1;
								const edit = (
									changes: Partial<Pick<typeof post, "content" | "imageUrl">>,
								) =>
									setDraft((current) =>
										current?.id === draft.id
											? {
													...current,
													posts: current.posts.map((item) =>
														item.id === post.id
															? { ...item, ...changes }
															: item,
													),
												}
											: current,
									);
								const move = (offset: number) => {
									const posts = [...draft.posts];
									const other = posts[index + offset];
									if (!other) return;
									posts[index] = other;
									posts[index + offset] = post;
									setDraft({ ...draft, posts });
								};

								return (
									<li
										className="space-y-2 rounded-lg border border-stone-300 bg-[#fffdf8] p-3 shadow-sm dark:border-stone-700 dark:bg-[#211f1c]"
										key={post.id}
									>
										<div className="flex items-center justify-between">
											<span
												className="text-sm font-semibold tabular-nums"
												aria-hidden="true"
											>
												{String(number).padStart(2, "0")}
											</span>
											<div className="flex gap-1">
												<Button
													aria-label={`Move post ${number} earlier`}
													disabled={!index || busy}
													onClick={() => move(-1)}
													type="button"
												>
													↑
												</Button>
												<Button
													aria-label={`Move post ${number} later`}
													disabled={number === draft.posts.length || busy}
													onClick={() => move(1)}
													type="button"
												>
													↓
												</Button>
												{draft.posts.length > 1 && (
													<Button
														aria-label={`Delete post ${number}`}
														disabled={uploads > 0 || busy}
														onClick={() => {
															if (
																(!post.content && !post.imageUrl) ||
																window.confirm(`Delete post ${number}?`)
															)
																setDraft({
																	...draft,
																	posts: draft.posts.filter(
																		({ id }) => id !== post.id,
																	),
																});
														}}
														type="button"
													>
														×
													</Button>
												)}
											</div>
										</div>
										<XDraftEditor
											actions={
												<XDraftImage
													imageUrl={post.imageUrl}
													onImageUrl={(imageUrl) => edit({ imageUrl })}
													onUpload={(active) =>
														setUploads((count) => count + (active ? 1 : -1))
													}
												/>
											}
											autoFocus={focusId === post.id}
											initialContent={post.content}
											number={number}
											onChange={(content) => edit({ content })}
										/>
										{draft.posts.length > 1 && (
											<div className="flex justify-end">
												<CopyButton label="Copy post" text={postTexts[index]} />
											</div>
										)}
									</li>
								);
							})}
						</ol>
						<Button
							className="mt-3 w-full"
							disabled={draft.posts.length >= 100 || busy}
							onClick={() => {
								const id = crypto.randomUUID();
								setDraft({
									...draft,
									posts: [
										...draft.posts,
										{ id, content: null, imageUrl: null },
									],
								});
								setFocusId(id);
							}}
							type="button"
						>
							+ Add post
						</Button>
					</div>
					<footer className="flex flex-wrap items-center justify-between gap-2 rounded-br-lg border-t border-stone-300 bg-[#f3f0e9] px-4 py-3 sm:sticky sm:bottom-0 sm:z-10 dark:border-stone-700 dark:bg-stone-950">
						<div className="flex flex-wrap items-center gap-x-2">
							<span
								className="text-sm text-stone-700 dark:text-stone-300"
								role="status"
							>
								{saveError === "conflict"
									? "Changed in another tab. Copy your edits before reloading."
									: saveError
										? "Could not save."
										: uploads
											? "Uploading image…"
											: dirty
												? "Saving…"
												: "Saved"}
							</span>
							{saveError === "failed" && (
								<Button onClick={() => setSaveError(undefined)} type="button">
									Retry
								</Button>
							)}
							{!dirty && (
								<button
									className="min-h-9 px-1 text-sm text-stone-600 underline underline-offset-2 disabled:opacity-50 dark:text-stone-400"
									disabled={!canSwitch}
									onClick={remove}
									type="button"
								>
									Delete draft
								</button>
							)}
						</div>
						<div className="flex flex-wrap items-center gap-2">
							<CopyButton
								className="bg-slate-600! text-white! hover:bg-slate-700! dark:bg-slate-700! dark:hover:bg-slate-600!"
								label={draft.posts.length === 1 ? "Copy post" : "Copy thread"}
								text={postTexts.filter(Boolean).join("\n\n")}
							/>
							<Button
								aria-pressed={draft.status === "ready"}
								className={
									draft.status === "ready"
										? "bg-amber-100! text-amber-900! hover:bg-amber-200! dark:bg-amber-950! dark:text-amber-200! dark:hover:bg-amber-900!"
										: undefined
								}
								disabled={busy}
								onClick={() =>
									setDraft({
										...draft,
										status: draft.status === "ready" ? "draft" : "ready",
									})
								}
								type="button"
							>
								{draft.status === "ready" ? "Ready to post" : "Mark ready"}
							</Button>
						</div>
					</footer>
				</div>
			) : (
				<div className="px-5 py-14 text-center">
					<p className="font-book text-2xl">Start with one post</p>
					<p className="mt-2 text-sm text-stone-600 dark:text-stone-400">
						Create a draft to jot down an idea. Add more posts if it turns into
						a thread.
					</p>
				</div>
			)}
		</section>
	);
}
