import { createFileRoute, useBlocker } from "@tanstack/react-router";
import { useContext, useEffect, useMemo, useState } from "react";
import { CopyButton } from "#/components/CopyButton";
import { KindleDraftContext } from "#/components/KindleDraftContext";
import { Button } from "#/components/primitives/button";
import { quietButton, XDraftEditor } from "#/components/XDraftEditor";
import { XDraftImage } from "#/components/XDraftImage";
import {
	POST_LIMIT,
	postLength,
	readPostText,
} from "#/components/x-draft-text";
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
	draft: "text-slate-500",
	ready: "text-amber-700 dark:text-amber-300",
};

// Shown in the reader's own time zone, so the server's render can differ.
const postedDate = (time: number) =>
	new Date(time).toLocaleDateString("en-US", {
		month: "short",
		day: "numeric",
		year: "numeric",
	});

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
				text: item.posts.map(({ content }) => readPostText(content)).join(" "),
			})),
		[drafts],
	);
	const search = query.trim().toLowerCase();
	const visible = previews.filter(({ text }) =>
		text.toLowerCase().includes(search),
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
		<section className="flex flex-1 flex-col py-10 sm:py-14">
			<header className="flex flex-wrap items-end justify-between gap-4">
				<div>
					<h1 className="font-book text-4xl text-slate-950">X Drafts</h1>
					<p className="mt-2 text-sm text-slate-500">
						Write posts and threads to share on X.
					</p>
				</div>
				<Button disabled={!canSwitch} onClick={create} type="button">
					New draft
				</Button>
			</header>
			<aside
				aria-label="Best times to post"
				className="mt-6 rounded-lg bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-700"
			>
				<p>
					<span className="font-medium text-slate-950">
						Best times to post:
					</span>{" "}
					Tuesday to Thursday, about 9 a.m. to 1 p.m. in your readers' time
					zone. Engagement peaks from noon to 6 p.m., so a late-morning post is
					still fresh when it hits. Saturdays and late evenings are slowest.
				</p>
				<p className="mt-1 text-xs text-slate-500">
					From 2025–26 studies by{" "}
					<a
						className="underline underline-offset-2 hover:text-slate-950"
						href="https://buffer.com/resources/best-time-to-post-on-twitter-x/"
						rel="noreferrer"
						target="_blank"
					>
						Buffer
					</a>
					,{" "}
					<a
						className="underline underline-offset-2 hover:text-slate-950"
						href="https://blog.hootsuite.com/best-time-to-post-on-social-media/"
						rel="noreferrer"
						target="_blank"
					>
						Hootsuite
					</a>
					, and{" "}
					<a
						className="underline underline-offset-2 hover:text-slate-950"
						href="https://sproutsocial.com/insights/best-times-to-post-on-twitter/"
						rel="noreferrer"
						target="_blank"
					>
						Sprout Social
					</a>
					. Your own analytics beat any average.
				</p>
			</aside>
			{actionError && (
				<p className="mt-4 text-sm text-red-700 dark:text-red-300" role="alert">
					{actionError}
				</p>
			)}
			{draft ? (
				<div className="mt-8 grid items-start border-t border-slate-200 md:grid-cols-[minmax(15rem,28%)_minmax(0,1fr)]">
					<aside className="min-w-0 self-stretch border-b border-slate-200 py-4 md:border-r md:border-b-0 md:pr-5">
						<div className="border-b border-slate-300 focus-within:border-slate-700">
							<input
								aria-label="Search drafts"
								className="min-h-9 w-full min-w-0 bg-transparent text-sm! text-slate-950 outline-none placeholder:text-slate-500"
								onChange={(event) => setQuery(event.target.value)}
								placeholder="Search"
								type="search"
								value={query}
							/>
						</div>
						<ul className="mt-3 max-h-44 space-y-1 overflow-y-auto md:max-h-[65dvh]">
							{visible.map(({ item, preview }) => (
								<li key={item.id}>
									<button
										aria-current={item.id === draft.id ? "true" : undefined}
										className={`w-full rounded-md px-2.5 py-2 text-left text-slate-950 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-slate-500 disabled:cursor-default ${item.id === draft.id ? "bg-slate-100" : "hover:bg-slate-200"}`}
										disabled={!canSwitch && item.id !== draft.id}
										onClick={() => {
											if (canSwitch && item.id !== draft.id) select(item);
										}}
										type="button"
									>
										<span
											className={`line-clamp-3 wrap-anywhere text-sm ${preview ? "text-slate-950" : "text-slate-500 italic"}`}
										>
											{preview || "Empty post"}
										</span>
										<span className="mt-1.5 flex items-center justify-between gap-2 text-xs text-slate-500">
											<span>
												{item.posts.length === 1
													? "Single post"
													: `Thread · ${item.posts.length} posts`}
											</span>
											{item.postedAt ? (
												<span
													className="text-emerald-700 dark:text-emerald-300"
													suppressHydrationWarning
												>
													Posted {postedDate(item.postedAt)}
												</span>
											) : (
												<span className={statusStyle[item.status]}>
													{item.status === "ready" ? "Ready" : "Draft"}
												</span>
											)}
										</span>
									</button>
								</li>
							))}
						</ul>
						{!visible.length && (
							<p className="mt-2 text-sm text-slate-500">No matching drafts.</p>
						)}
					</aside>
					<div className="min-w-0" key={draft.id}>
						<div className="mx-auto max-w-xl pt-7 pb-6 md:px-8" inert={busy}>
							<p className="text-sm text-slate-500">
								{draft.posts.length === 1
									? "Single post"
									: `Thread · ${draft.posts.length} posts`}
							</p>
							<ol className="mt-5">
								{draft.posts.map((post, index) => {
									const number = index + 1;
									const isThread = draft.posts.length > 1;
									const length = postLength(postTexts[index]);
									const isTooLong = length > POST_LIMIT;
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
											className="group/post grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 sm:gap-x-4"
											key={post.id}
										>
											{/* The numbered marker and rail draw the thread. */}
											<div
												aria-hidden="true"
												className="flex flex-col items-center"
											>
												<span className="grid size-7 shrink-0 place-items-center rounded-full border border-slate-300 text-xs font-medium text-slate-600 tabular-nums transition-[border-color,box-shadow] duration-150 group-focus-within/post:border-current group-focus-within/post:shadow-[0_0_0_1px_currentColor]">
													{number}
												</span>
												<span className="mt-1.5 w-px flex-1 bg-slate-200 dark:bg-white/15" />
											</div>
											<div className="min-w-0 space-y-3 pt-0.5 pb-8">
												<XDraftEditor
													actions={
														!post.imageUrl && (
															<XDraftImage
																onImageUrl={(imageUrl) => edit({ imageUrl })}
																onUpload={(active) =>
																	setUploads(
																		(count) => count + (active ? 1 : -1),
																	)
																}
															/>
														)
													}
													attachment={
														post.imageUrl && (
															<figure className="w-fit max-w-full overflow-hidden rounded-lg border border-slate-200">
																<img
																	alt={`Attached to post ${number}`}
																	className="max-h-72 max-w-full object-contain"
																	src={post.imageUrl}
																/>
																<figcaption className="flex gap-1 border-t border-slate-200 p-1">
																	<a
																		className={quietButton}
																		download
																		href={post.imageUrl}
																	>
																		Download
																	</a>
																	<button
																		className={quietButton}
																		onClick={() => edit({ imageUrl: null })}
																		type="button"
																	>
																		Remove
																	</button>
																</figcaption>
															</figure>
														)
													}
													autoFocus={focusId === post.id}
													initialContent={post.content}
													meta={
														<>
															<span
																className={`px-1 text-xs tabular-nums ${isTooLong ? "font-medium text-red-700 dark:text-red-300" : length > POST_LIMIT - 20 ? "text-amber-700 dark:text-amber-300" : "text-slate-500"}`}
																title="Links count as 23 characters on X"
															>
																{isTooLong
																	? `${length - POST_LIMIT} over`
																	: `${length}/${POST_LIMIT}`}
															</span>
															{isThread && (
																<>
																	<CopyButton
																		className="min-h-8! bg-transparent! px-2! hover:bg-slate-100! dark:hover:bg-white/10!"
																		label="Copy"
																		text={postTexts[index]}
																	/>
																	<span
																		aria-hidden="true"
																		className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-white/15"
																	/>
																	<button
																		aria-label={`Move post ${number} earlier`}
																		className={`${quietButton} px-1.5`}
																		disabled={!index || busy}
																		onClick={() => move(-1)}
																		type="button"
																	>
																		↑
																	</button>
																	<button
																		aria-label={`Move post ${number} later`}
																		className={`${quietButton} px-1.5`}
																		disabled={
																			number === draft.posts.length || busy
																		}
																		onClick={() => move(1)}
																		type="button"
																	>
																		↓
																	</button>
																	<button
																		aria-label={`Delete post ${number}`}
																		className={`${quietButton} px-1.5 hover:text-red-700 dark:hover:text-red-300`}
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
																	</button>
																</>
															)}
														</>
													}
													number={number}
													onChange={(content) => edit({ content })}
												/>
											</div>
										</li>
									);
								})}
							</ol>
							<button
								className="group/add grid w-full grid-cols-[1.75rem_minmax(0,1fr)] items-center gap-x-3 rounded-md text-left text-sm text-slate-500 transition-colors hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 disabled:opacity-40 sm:gap-x-4"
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
								<span
									aria-hidden="true"
									className="grid size-7 place-items-center rounded-full border border-dashed border-slate-300 transition-colors group-hover/add:border-slate-500"
								>
									+
								</span>
								{draft.posts.length === 1 ? "Turn into a thread" : "Add post"}
							</button>
						</div>
						<footer className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-slate-200 bg-[#fff] py-3 sm:sticky sm:bottom-0 sm:z-10 md:px-8 dark:bg-[#0a0a0a]">
							<div className="flex flex-wrap items-center gap-x-1">
								<span className="pr-1 text-sm text-slate-500" role="status">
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
									<button
										className={quietButton}
										onClick={() => setSaveError(undefined)}
										type="button"
									>
										Retry
									</button>
								)}
								{!dirty && (
									<button
										className={`${quietButton} hover:text-red-700 dark:hover:text-red-300`}
										disabled={!canSwitch}
										onClick={remove}
										type="button"
									>
										Delete draft
									</button>
								)}
							</div>
							<div className="flex flex-wrap items-center gap-2">
								{draft.postedAt ? (
									<>
										<span
											className="text-sm text-emerald-700 dark:text-emerald-300"
											suppressHydrationWarning
										>
											Posted {postedDate(draft.postedAt)}
										</span>
										<button
											className={quietButton}
											disabled={busy}
											onClick={() => setDraft({ ...draft, postedAt: null })}
											type="button"
										>
											Undo
										</button>
									</>
								) : (
									<>
										<Button
											aria-pressed={draft.status === "ready"}
											className="gap-2"
											disabled={busy}
											onClick={() =>
												setDraft({
													...draft,
													status: draft.status === "ready" ? "draft" : "ready",
												})
											}
											type="button"
										>
											<span
												aria-hidden="true"
												className={`size-2 rounded-full ${draft.status === "ready" ? "bg-amber-500" : "border border-slate-400"}`}
											/>
											{draft.status === "ready"
												? "Ready to post"
												: "Mark ready"}
										</Button>
										<Button
											disabled={busy}
											onClick={() =>
												setDraft({ ...draft, postedAt: Date.now() })
											}
											type="button"
										>
											Mark posted
										</Button>
									</>
								)}
								<CopyButton
									className="bg-slate-900! text-white! hover:bg-slate-700! dark:bg-slate-100! dark:text-slate-950! dark:hover:bg-white!"
									label={draft.posts.length === 1 ? "Copy post" : "Copy thread"}
									text={postTexts.filter(Boolean).join("\n\n")}
								/>
							</div>
						</footer>
					</div>
				</div>
			) : (
				<div className="mt-8 border-t border-slate-200 pt-6">
					<h2 className="font-book text-xl text-slate-950">No drafts yet</h2>
					<p className="mt-2 text-sm text-slate-500">
						Start with an idea. You can add more posts if it turns into a
						thread.
					</p>
				</div>
			)}
		</section>
	);
}
