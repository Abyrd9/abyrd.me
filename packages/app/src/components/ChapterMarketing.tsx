import { useBlocker } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState } from "react";
import { type ChapterMarketing, chapterMarketing } from "#/chapter-marketing";
import {
	getChapterMarketing,
	updateChapterMarketing,
} from "#/server/chapter-marketing-functions";
import { CopyButton } from "./CopyButton";
import { uploadImage } from "./upload-image";

const input =
	"mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-600 focus:ring-2 focus:ring-slate-300 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:focus:ring-slate-600";
const button =
	"inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:hover:bg-slate-800";
const imageUrl = (name: string) =>
	`/api/writing-images/${encodeURIComponent(name)}`;
const errorMessage = (error: unknown) =>
	error instanceof Error ? error.message : "Something went wrong. Try again.";

export const ChapterMarketingDialog = ({
	chapterId,
	chapterTitle,
	onClose,
}: {
	chapterId: number;
	chapterTitle: string;
	onClose: () => void;
}) => {
	const dialog = useRef<HTMLDialogElement>(null);
	const id = useId();
	const [record, setRecord] = useState<{
		revision: number;
		marketing: ChapterMarketing;
	} | null>(null);
	const [draft, setDraft] = useState<ChapterMarketing | null>(null);
	const [error, setError] = useState("");
	const [notice, setNotice] = useState("");
	const [saving, setSaving] = useState(false);
	const [uploading, setUploading] = useState(false);
	const [attempt, setAttempt] = useState(0);
	const dirty =
		draft !== null &&
		record !== null &&
		JSON.stringify(draft) !== JSON.stringify(record.marketing);
	const busy = saving || uploading;

	useEffect(() => {
		const element = dialog.current;
		element?.showModal();
		const previous = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		return () => {
			element?.close();
			document.body.style.overflow = previous;
		};
	}, []);

	useEffect(() => {
		// A failed initial load can be retried without closing the dialog.
		void attempt;
		let active = true;
		setError("");
		void getChapterMarketing({ data: { chapterId } })
			.then((result) => {
				if (!active) return;
				setRecord(result);
				setDraft(result.marketing);
			})
			.catch((error: unknown) => {
				if (active) setError(errorMessage(error));
			});
		return () => {
			active = false;
		};
	}, [chapterId, attempt]);

	useBlocker({
		shouldBlockFn: () =>
			busy ||
			(dirty &&
				!window.confirm("Discard unsaved publishing and marketing changes?")),
		enableBeforeUnload: dirty || busy,
	});

	const close = () => {
		if (busy) return;
		if (
			dirty &&
			!window.confirm("Discard unsaved publishing and marketing changes?")
		)
			return;
		onClose();
	};
	const change = (patch: Partial<ChapterMarketing>) => {
		setDraft((current) => (current ? { ...current, ...patch } : current));
		setNotice("");
	};
	const save = async () => {
		if (!draft || !record || busy) return;
		setError("");
		setNotice("");
		const parsed = chapterMarketing.safeParse({
			...draft,
			tags: draft.tags.map((tag) => tag.trim()).filter(Boolean),
			links: draft.links.map((link) => link.trim()).filter(Boolean),
		});
		if (!parsed.success) {
			setError(
				parsed.error.issues[0]?.message ?? "Check the publishing details.",
			);
			return;
		}
		setSaving(true);
		try {
			const result = await updateChapterMarketing({
				data: {
					chapterId,
					revision: record.revision,
					marketing: parsed.data,
				},
			});
			setRecord(result);
			setDraft(result.marketing);
			setNotice("Changes saved. Nothing has been published.");
		} catch (error) {
			setError(`${errorMessage(error)} Your edits are still here.`);
		} finally {
			setSaving(false);
		}
	};
	const upload = async (files: FileList | null) => {
		if (!files?.length || busy) return;
		setUploading(true);
		setError("");
		setNotice("");
		try {
			for (const file of Array.from(files)) {
				const url = await uploadImage(file);
				const name = decodeURIComponent(
					url.substring(url.lastIndexOf("/") + 1),
				);
				setDraft((current) =>
					current
						? {
								...current,
								images: [...current.images, { name, alt: "" }],
							}
						: current,
				);
			}
		} catch (error) {
			setError(errorMessage(error));
		} finally {
			setUploading(false);
		}
	};

	return (
		<dialog
			ref={dialog}
			aria-labelledby={`${id}-title`}
			aria-describedby={`${id}-intro`}
			onCancel={(event) => {
				event.preventDefault();
				close();
			}}
			className="m-auto max-h-[94dvh] w-[calc(100%-1rem)] max-w-4xl overflow-hidden rounded-xl bg-white p-0 font-book text-slate-900 backdrop:bg-slate-950/50 dark:bg-slate-950 dark:text-slate-100"
		>
			<div className="flex max-h-[94dvh] flex-col">
				<header className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-5 sm:px-8 dark:border-slate-800">
					<div className="min-w-0">
						<h2 id={`${id}-title`} className="text-xl font-semibold">
							Publishing &amp; marketing
						</h2>
						<p className="mt-1 truncate text-sm text-slate-600 dark:text-slate-400">
							{chapterTitle}
						</p>
					</div>
					<button
						type="button"
						className={button}
						disabled={busy}
						onClick={close}
					>
						Close
					</button>
				</header>
				<form
					className="flex min-h-0 flex-1 flex-col"
					onSubmit={(event) => {
						event.preventDefault();
						void save();
					}}
				>
					<div className="overflow-y-auto px-5 py-6 sm:px-8">
						<p
							id={`${id}-intro`}
							className="mb-7 text-sm leading-6 text-slate-600 dark:text-slate-400"
						>
							Prepare the details, artwork, and copy you need to share this
							chapter. Saving here does not publish anything.
						</p>
						{!draft && !error && (
							<p
								role="status"
								className="py-12 text-slate-600 dark:text-slate-400"
							>
								Loading publishing details…
							</p>
						)}
						{!draft && error && (
							<button
								type="button"
								className={button}
								onClick={() => setAttempt((value) => value + 1)}
							>
								Try loading again
							</button>
						)}
						{draft && (
							<fieldset
								disabled={busy}
								className="min-w-0 space-y-9 disabled:opacity-70"
							>
								<section aria-labelledby={`${id}-details`}>
									<h3 id={`${id}-details`} className="text-base font-semibold">
										Publishing details
									</h3>
									<div className="mt-4 space-y-4">
										<label className="block text-sm font-medium">
											Title
											<input
												className={input}
												value={draft.title}
												placeholder={chapterTitle}
												onChange={(event) =>
													change({ title: event.target.value })
												}
											/>
										</label>
										<label className="block text-sm font-medium">
											Subtitle
											<input
												className={input}
												value={draft.subtitle}
												onChange={(event) =>
													change({ subtitle: event.target.value })
												}
											/>
										</label>
										<label className="block text-sm font-medium">
											Description
											<textarea
												className={input}
												rows={4}
												value={draft.description}
												onChange={(event) =>
													change({ description: event.target.value })
												}
											/>
										</label>
										<div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
											<label className="block text-sm font-medium">
												Tags{" "}
												<span className="font-normal text-slate-600 dark:text-slate-400">
													(separate with commas)
												</span>
												<input
													className={input}
													value={draft.tags.join(",")}
													onChange={(event) =>
														change({ tags: event.target.value.split(",") })
													}
												/>
											</label>
											<label className="block text-sm font-medium">
												Status
												<select
													className={input}
													value={draft.status}
													onChange={(event) => {
														const status = event.target.value;
														if (
															status === "draft" ||
															status === "ready" ||
															status === "published"
														)
															change({ status });
													}}
												>
													<option value="draft">Draft</option>
													<option value="ready">Ready to publish</option>
													<option value="published">Published elsewhere</option>
												</select>
											</label>
										</div>
										<label className="block text-sm font-medium">
											Published URLs{" "}
											<span className="font-normal text-slate-600 dark:text-slate-400">
												(one per line)
											</span>
											<textarea
												className={input}
												rows={3}
												value={draft.links.join("\n")}
												placeholder="https://…"
												onChange={(event) =>
													change({ links: event.target.value.split("\n") })
												}
											/>
										</label>
									</div>
								</section>
								<section
									aria-labelledby={`${id}-images`}
									className="border-t border-slate-200 pt-7 dark:border-slate-800"
								>
									<div className="flex flex-wrap items-center justify-between gap-3">
										<div>
											<h3 id={`${id}-images`} className="font-semibold">
												Artwork
											</h3>
											<p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
												Upload images, then choose a cover.
											</p>
										</div>
										<label
											className={`${button} relative cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-slate-500`}
										>
											{uploading ? "Uploading…" : "Upload images"}
											<input
												type="file"
												accept="image/jpeg,image/png,image/webp,image/gif"
												multiple
												className="absolute inset-0 w-full cursor-pointer opacity-0"
												aria-label="Upload marketing images"
												onChange={(event) => {
													void upload(event.target.files);
													event.target.value = "";
												}}
											/>
										</label>
									</div>
									{draft.images.length === 0 && (
										<p className="mt-5 rounded-lg bg-slate-50 p-5 text-sm text-slate-600 dark:bg-slate-900 dark:text-slate-400">
											No artwork yet. Add a cover or promotional image to keep
											it with this chapter.
										</p>
									)}
									<div className="mt-5 space-y-6">
										{draft.images.map((image, index) => (
											<div
												key={image.name}
												className="grid gap-4 sm:grid-cols-[10rem_1fr]"
											>
												<a
													href={imageUrl(image.name)}
													target="_blank"
													rel="noreferrer"
													className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 dark:bg-slate-900"
													aria-label={`Preview image ${index + 1} in a new tab`}
												>
													<img
														src={imageUrl(image.name)}
														alt={image.alt}
														className="max-h-full w-full object-contain"
														loading="lazy"
													/>
												</a>
												<div className="min-w-0">
													<label className="block text-sm font-medium">
														Image {index + 1} alt text
														<input
															className={input}
															value={image.alt}
															placeholder="Describe the image for readers who cannot see it"
															onChange={(event) =>
																change({
																	images: draft.images.map((item, position) =>
																		position === index
																			? { ...item, alt: event.target.value }
																			: item,
																	),
																})
															}
														/>
													</label>
													<div className="mt-3 flex flex-wrap items-center gap-2">
														<button
															type="button"
															className={button}
															aria-pressed={draft.cover === image.name}
															onClick={() =>
																change({
																	cover:
																		draft.cover === image.name
																			? null
																			: image.name,
																})
															}
														>
															{draft.cover === image.name
																? "✓ Cover · clear"
																: "Use as cover"}
														</button>
														<a
															href={imageUrl(image.name)}
															download={image.name}
															className={button}
														>
															Download
														</a>
														<button
															type="button"
															className={`${button} text-red-700 dark:text-red-400`}
															onClick={() =>
																change({
																	images: draft.images.filter(
																		(_, position) => position !== index,
																	),
																	cover:
																		draft.cover === image.name
																			? null
																			: draft.cover,
																})
															}
														>
															Remove
															<span className="sr-only">
																{" "}
																image {index + 1}
															</span>
														</button>
													</div>
												</div>
											</div>
										))}
									</div>
									{draft.images.length > 0 && (
										<p className="mt-4 text-xs leading-5 text-slate-600 dark:text-slate-400">
											Removing an image detaches it from this chapter; it does
											not delete the uploaded file.
										</p>
									)}
								</section>
								<section
									aria-labelledby={`${id}-copy`}
									className="border-t border-slate-200 pt-7 dark:border-slate-800"
								>
									<div className="flex flex-wrap items-center justify-between gap-3">
										<div>
											<h3 id={`${id}-copy`} className="font-semibold">
												Promotional copy
											</h3>
											<p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
												Keep separate drafts for each place you share.
											</p>
										</div>
										<button
											type="button"
											className={button}
											onClick={() =>
												change({
													copy: [...draft.copy, { label: "", text: "" }],
												})
											}
										>
											Add copy draft
										</button>
									</div>
									{draft.copy.length === 0 && (
										<p className="mt-5 text-sm text-slate-600 dark:text-slate-400">
											Add a draft for a newsletter, social post, or launch
											announcement.
										</p>
									)}
									<div className="mt-5 space-y-6">
										{draft.copy.map((copy, index) => (
											// biome-ignore lint/suspicious/noArrayIndexKey: These fully controlled fields hold no row-local state.
											<div key={index} className="space-y-3">
												<label className="block text-sm font-medium">
													Draft {index + 1} name
													<input
														className={input}
														value={copy.label}
														placeholder="e.g. Newsletter introduction"
														onChange={(event) =>
															change({
																copy: draft.copy.map((item, position) =>
																	position === index
																		? { ...item, label: event.target.value }
																		: item,
																),
															})
														}
													/>
												</label>
												<label className="block text-sm font-medium">
													Copy
													<textarea
														className={input}
														rows={5}
														value={copy.text}
														onChange={(event) =>
															change({
																copy: draft.copy.map((item, position) =>
																	position === index
																		? { ...item, text: event.target.value }
																		: item,
																),
															})
														}
													/>
												</label>
												<div className="flex gap-2">
													<CopyButton
														label="Copy text"
														text={copy.text}
														className={button}
													/>
													<button
														type="button"
														className={button}
														onClick={() =>
															change({
																copy: draft.copy.filter(
																	(_, position) => position !== index,
																),
															})
														}
													>
														Remove draft
														<span className="sr-only"> {index + 1}</span>
													</button>
												</div>
											</div>
										))}
									</div>
								</section>
							</fieldset>
						)}
					</div>
					<footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-4 sm:px-8 dark:border-slate-800 dark:bg-slate-900">
						<div className="min-w-0 flex-1 text-sm">
							{error ? (
								<p role="alert" className="text-red-700 dark:text-red-400">
									{error}
								</p>
							) : (
								<p role="status" className="text-slate-600 dark:text-slate-400">
									{notice ||
										(uploading
											? "Uploading artwork…"
											: !draft
												? "Loading…"
												: dirty
													? "Unsaved changes"
													: "All changes saved")}
								</p>
							)}
						</div>
						<button
							type="submit"
							disabled={!draft || !dirty || busy}
							className={`${button} border-slate-900! bg-slate-900 text-white hover:bg-slate-700! dark:border-slate-100! dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white!`}
						>
							{saving ? "Saving…" : "Save changes"}
						</button>
					</footer>
				</form>
			</div>
		</dialog>
	);
};
