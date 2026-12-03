import { useEffect, useRef, useState } from "react";
import { NoteEditor } from "#/components/NoteEditor";
import {
	loadWritingNote,
	updateWritingNote,
} from "#/server/writing-notes-functions";
import { shareProjectNote } from "#/server/writing-projects-functions";

type Note = NonNullable<Awaited<ReturnType<typeof loadWritingNote>>>;
type SaveStatus = "saved" | "unsaved" | "saving" | "error";

const SAVE_DELAY_MS = 1000;
const RETRY_DELAY_MS = 5000;
/** How often an open note checks for changes made elsewhere, like by an agent. */
const REFRESH_MS = 15_000;

/** Names a chapter the way the editor's title bar does. */
export const chapterLabel = (chapter: { title: string; position: number }) =>
	chapter.title || `Chapter ${chapter.position + 1}`;

/**
 * One note beside the chapter: where it sits, its title, and its text.
 * Mount it with a key per note so each note saves on its own.
 */
export const NotePane = ({
	noteId,
	currentChapter,
	canGoBack,
	onBack,
	onShowContents,
	onOpenNote,
	onOpenChapter,
	onTitleChange,
	onKeptEdits,
	projectId,
	onShared,
	wikiNoteIds,
}: {
	noteId: number;
	/** The chapter on the page, to show whether this note is tied to it. */
	currentChapter?: { id: number; title: string; position: number };
	projectId?: number | null;
	onShared?: () => void;
	/** Restricts wiki navigation to notes explicitly shared with this project. */
	wikiNoteIds?: ReadonlySet<number>;
	canGoBack: boolean;
	onBack: () => void;
	/** Returns to the notes contents. */
	onShowContents: () => void;
	onOpenNote: (id: number) => void;
	onOpenChapter?: (chapterId: number) => void;
	/** Lets the binder show a renamed note right away. */
	onTitleChange: (id: number, title: string) => void;
	/**
	 * A save found the note changed elsewhere, so the unsaved edits were kept
	 * as a new note beside it.
	 */
	onKeptEdits: (noteId: number) => void;
}) => {
	const [note, setNote] = useState<Note | null | undefined>(undefined);
	const [status, setStatus] = useState<SaveStatus>("saved");
	const [includeSubnotes, setIncludeSubnotes] = useState(false);
	const [sharing, setSharing] = useState(false);
	const [shareError, setShareError] = useState(false);
	const pending = useRef<string | null>(null);
	const saving = useRef(false);
	const timer = useRef<number | undefined>(undefined);
	// The saved text version the editor started from; see contentRevision.
	const revision = useRef<string | undefined>(undefined);
	// Bumped to reload the editor with text that changed elsewhere.
	const [reloads, setReloads] = useState(0);

	const show = (loaded: Note | null) => {
		if (loaded && wikiNoteIds && !wikiNoteIds.has(loaded.id)) loaded = null;
		revision.current = loaded?.revision;
		setNote(loaded);
	};

	// biome-ignore lint/correctness/useExhaustiveDependencies: show only sets state and refs.
	useEffect(() => {
		void loadWritingNote({ data: { id: noteId } })
			.then(show)
			.catch(() => setNote(null));
	}, [noteId]);

	// Read through a ref so the parent's new callback each render doesn't
	// restart the refresh timer.
	const titleChanged = useRef(onTitleChange);
	titleChanged.current = onTitleChange;

	// Picks up changes made elsewhere while there's nothing unsaved here.
	// biome-ignore lint/correctness/useExhaustiveDependencies: show only sets state and refs.
	useEffect(() => {
		const check = async () => {
			if (document.visibilityState !== "visible") return;
			if (pending.current !== null || saving.current) return;
			const loaded = await loadWritingNote({ data: { id: noteId } }).catch(
				() => undefined,
			);
			if (loaded === undefined || pending.current !== null || saving.current)
				return;
			if (loaded?.revision === revision.current) return;
			show(loaded);
			if (loaded) titleChanged.current(loaded.id, loaded.title);
			setReloads((count) => count + 1);
		};
		const interval = window.setInterval(() => void check(), REFRESH_MS);
		return () => window.clearInterval(interval);
	}, [noteId]);

	// Saves the newest text; edits made during a save follow right after it.
	async function save() {
		window.clearTimeout(timer.current);
		if (saving.current || pending.current === null) return;
		const content = pending.current;
		pending.current = null;
		saving.current = true;
		setStatus("saving");
		try {
			const result = await updateWritingNote({
				data: { id: noteId, content, baseRevision: revision.current },
			});
			if (result?.conflict) {
				// The note changed elsewhere. The server kept these edits as a new
				// note; anything typed since joins it, and the newer text loads.
				const keptId = "keptNoteId" in result ? result.keptNoteId : undefined;
				const newer = pending.current;
				pending.current = null;
				if (keptId && newer !== null && newer !== content)
					await updateWritingNote({ data: { id: keptId, content: newer } });
				revision.current = result.revision;
				setNote(
					(current) =>
						current && {
							...current,
							title: result.title,
							content: result.content,
						},
				);
				setReloads((count) => count + 1);
				if (keptId) onKeptEdits(keptId);
				setStatus("saved");
				return;
			}
			if (result) revision.current = result.revision;
			setStatus(pending.current === null ? "saved" : "unsaved");
		} catch {
			pending.current ??= content;
			setStatus("error");
			timer.current = window.setTimeout(() => void save(), RETRY_DELAY_MS);
			return;
		} finally {
			saving.current = false;
		}
		if (pending.current !== null) void save();
	}

	// biome-ignore lint/correctness/useExhaustiveDependencies: save only reads refs.
	useEffect(() => {
		const warn = (event: BeforeUnloadEvent) => {
			if (pending.current !== null || saving.current) event.preventDefault();
		};
		window.addEventListener("beforeunload", warn);
		return () => {
			window.removeEventListener("beforeunload", warn);
			void save();
		};
	}, []);

	const crumb =
		"min-w-0 truncate rounded px-1 text-left text-stone-500 hover:bg-stone-200 hover:text-stone-900 dark:hover:bg-stone-800 dark:hover:text-stone-100";

	// Tied when the note is one of this chapter's own, or the chapter links to it.
	const tie =
		!note || !currentChapter
			? null
			: note.chapterId === currentChapter.id
				? `Belongs to ${chapterLabel(currentChapter)}`
				: note.backlinks.some(
							(link) =>
								link.kind === "chapter" && link.id === currentChapter.id,
						)
					? `${chapterLabel(currentChapter)} links here`
					: null;
	const tieLabel =
		tie ??
		(currentChapter
			? `Not tied to ${chapterLabel(currentChapter)}`
			: "Project wiki");

	// The note's controls run down a slim column to the right of its paper, so
	// the paper itself starts level with the chapter's page. On phones they
	// sit in a row above it.
	const rail = (
		<aside
			aria-label="Note controls"
			className="flex shrink-0 gap-3 text-xs text-stone-500 max-sm:items-center max-sm:px-3 max-sm:py-2 sm:w-36 sm:flex-col sm:items-start sm:pl-4"
		>
			<button
				className="inline-flex shrink-0 items-center gap-1 rounded-full bg-stone-200/80 py-1 pr-3 pl-1.5 text-stone-800 hover:bg-stone-300/80 dark:bg-stone-800 dark:text-stone-200 dark:hover:bg-stone-700"
				onClick={onShowContents}
				type="button"
			>
				<svg
					aria-hidden="true"
					fill="none"
					height="14"
					stroke="currentColor"
					strokeLinecap="round"
					strokeLinejoin="round"
					strokeWidth="2"
					viewBox="0 0 24 24"
					width="14"
				>
					<path d="m15 18-6-6 6-6" />
				</svg>
				Contents
			</button>
			{canGoBack ? (
				<button
					className="inline-flex items-center gap-1.5 rounded px-1 py-0.5 hover:bg-stone-200 hover:text-stone-900 dark:hover:bg-stone-800 dark:hover:text-stone-100"
					onClick={onBack}
					type="button"
				>
					<svg
						aria-hidden="true"
						fill="none"
						height="14"
						stroke="currentColor"
						strokeLinecap="round"
						strokeLinejoin="round"
						strokeWidth="2"
						viewBox="0 0 24 24"
						width="14"
					>
						<path d="M9 14 4 9l5-5" />
						<path d="M4 9h11a5 5 0 0 1 0 10h-3" />
					</svg>
					Previous note
				</button>
			) : null}
			{note ? (
				<nav
					aria-label="Where this note sits"
					className="flex min-w-0 flex-col gap-0.5 max-sm:hidden"
				>
					{note.chapter && onOpenChapter && !wikiNoteIds ? (
						<button
							className={crumb}
							onClick={() => note.chapter && onOpenChapter(note.chapter.id)}
							type="button"
						>
							{chapterLabel(note.chapter)}
						</button>
					) : (
						<span className="truncate px-1 text-stone-500">
							{wikiNoteIds || note.projectId
								? "Project wiki"
								: "The whole book"}
						</span>
					)}
					{note.ancestors
						.filter((ancestor) => !wikiNoteIds || wikiNoteIds.has(ancestor.id))
						.map((ancestor, depth) => (
							<button
								className={crumb}
								key={ancestor.id}
								onClick={() => onOpenNote(ancestor.id)}
								style={{ marginLeft: (depth + 1) * 8 }}
								type="button"
							>
								<span aria-hidden="true" className="text-stone-300">
									›{" "}
								</span>
								{ancestor.title || "Untitled"}
							</button>
						))}
				</nav>
			) : null}
			<span className="px-1 text-stone-400 max-sm:ml-auto" role="status">
				{status === "saving"
					? "Saving…"
					: status === "unsaved"
						? "Edited"
						: status === "error"
							? "Not saved, retrying"
							: note
								? "Saved"
								: ""}
			</span>
			{projectId &&
			note &&
			(!note.projectId || note.projectId === projectId) ? (
				<div className="space-y-2 px-1">
					<label className="flex items-start gap-2">
						<input
							type="checkbox"
							checked={includeSubnotes}
							onChange={(event) => setIncludeSubnotes(event.target.checked)}
						/>
						Include sub-notes
					</label>
					<button
						type="button"
						disabled={
							sharing ||
							status !== "saved" ||
							(!!note.projectId && !includeSubnotes)
						}
						className="text-stone-800 hover:underline disabled:opacity-50 dark:text-stone-200"
						onClick={async () => {
							setSharing(true);
							setShareError(false);
							try {
								await shareProjectNote({ data: { noteId, includeSubnotes } });
								const loaded = await loadWritingNote({ data: { id: noteId } });
								show(loaded);
								setIncludeSubnotes(false);
								onShared?.();
							} catch {
								setShareError(true);
							} finally {
								setSharing(false);
							}
						}}
					>
						{sharing
							? "Sharing…"
							: note.projectId && !includeSubnotes
								? "Shared with project"
								: "Share with project"}
					</button>
					{shareError ? <p role="alert">Could not share. Try again.</p> : null}
				</div>
			) : null}
		</aside>
	);

	const pageHeight = useChapterPageHeight();

	return (
		<section
			aria-label="Note"
			className="relative flex h-full flex-col-reverse bg-stone-100 sm:flex-row dark:bg-[#0a0a0a]"
		>
			{note && currentChapter ? (
				<SeamLink label={tieLabel} tied={tie !== null} />
			) : null}

			<div className="min-h-0 min-w-0 flex-1 overflow-y-auto pb-6">
				{note === undefined || note === null ? (
					<div className="mx-auto w-full max-w-[40rem] bg-white px-5 py-12 text-sm text-stone-500 shadow-[0_1px_3px_rgba(0,0,0,0.08),0_8px_24px_rgba(0,0,0,0.06)] sm:px-10">
						{note === undefined
							? "Opening note…"
							: "This note no longer exists. It may have been deleted."}
					</div>
				) : (
					<NoteEditor
						wiki={{
							currentWritingId: note.writingId,
							currentChapterId: note.chapterId,
							currentNoteId: note.id,
							currentParentId: note.parentId,
							onOpenNote,
						}}
						autoFocus={false}
						height={pageHeight}
						header={
							<input
								aria-label="Note title"
								className="font-book w-full bg-transparent leading-tight text-stone-900 outline-none placeholder:text-stone-300 dark:text-stone-100"
								defaultValue={note.title}
								// Follows renames made elsewhere.
								key={note.title}
								onBlur={(event) => {
									const title = event.target.value.trim();
									if (title === note.title) return;
									setNote({ ...note, title });
									onTitleChange(note.id, title);
									void updateWritingNote({ data: { id: note.id, title } });
								}}
								onKeyDown={(event) => {
									if (event.key === "Enter") event.currentTarget.blur();
								}}
								placeholder="Untitled"
								style={{ fontSize: "1.6em" }}
								// A new note opens on its title, ready to name.
								ref={(element) => {
									if (element && !note.title && !element.dataset.focused) {
										element.dataset.focused = "true";
										element.focus();
									}
								}}
							/>
						}
						initialContent={note.content}
						key={reloads}
						onChange={(content) => {
							if (content === note.content && pending.current === null) return;
							pending.current = content;
							setStatus((current) =>
								current === "saving" ? current : "unsaved",
							);
							window.clearTimeout(timer.current);
							timer.current = window.setTimeout(
								() => void save(),
								SAVE_DELAY_MS,
							);
						}}
					/>
				)}
			</div>
			{rail}
		</section>
	);
};

/**
 * The link icon between the chapter and the side panel's card: midway across
 * the gap between them, and level with the middle of the chapter's visible
 * page. Blue when an open note is tied to the chapter; faded when the panel
 * shows something that can't be tied, like the dictionary.
 */
export const SeamLink = ({
	tied,
	faded = false,
	label,
}: {
	tied: boolean;
	faded?: boolean;
	label: string;
}) => {
	const [position, setPosition] = useState<{
		left: number;
		top: number;
	} | null>(null);

	useEffect(() => {
		const place = () => {
			const chapter = document
				.querySelector("[data-chapter-paper]")
				?.getBoundingClientRect();
			// The first card that's showing; hidden tabs can stay mounted.
			const note = [...document.querySelectorAll("[data-side-paper]")]
				.map((paper) => paper.getBoundingClientRect())
				.find((rect) => rect.width > 0);
			if (!chapter || !note || note.left <= chapter.right) {
				setPosition(null);
				return;
			}
			// Below the top bar, the chapter's page fills whatever of the screen it reaches.
			const top = Math.max(chapter.top, 48);
			const bottom = Math.min(chapter.bottom, window.innerHeight);
			// Centre in the gap past the chapter column's scrollbar, not on it.
			const scroller = document
				.querySelector("[data-chapter-scroll]")
				?.getBoundingClientRect();
			const start = Math.max(chapter.right, scroller?.right ?? 0);
			setPosition({
				left: (Math.min(start, note.left) + note.left) / 2,
				top: (top + bottom) / 2,
			});
		};
		place();
		const observer = new ResizeObserver(place);
		// The chapter shrinks to fit with CSS zoom, which resizing doesn't report.
		const zoom = new MutationObserver(place);
		for (const paper of document.querySelectorAll(
			"[data-chapter-paper], [data-side-paper]",
		)) {
			observer.observe(paper);
			zoom.observe(paper, { attributes: true, attributeFilter: ["style"] });
		}
		window.addEventListener("resize", place);
		window.addEventListener("scroll", place, { capture: true, passive: true });
		return () => {
			observer.disconnect();
			zoom.disconnect();
			window.removeEventListener("resize", place);
			window.removeEventListener("scroll", place, { capture: true });
		};
	}, []);

	if (!position) return null;
	return (
		<span
			aria-label={label}
			className={`fixed z-20 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border shadow-sm ${faded ? "opacity-40" : ""} ${tied ? "border-blue-200 bg-blue-50 text-blue-600 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-400" : "border-stone-200 bg-white text-stone-400 dark:border-stone-700"}`}
			role="img"
			style={position}
			title={label}
		>
			<svg
				aria-hidden="true"
				fill="none"
				height="16"
				stroke="currentColor"
				strokeLinecap="round"
				strokeWidth="2"
				viewBox="0 0 24 24"
				width="16"
			>
				<path d="M10 13a5 5 0 0 0 7.07 0l2-2A5 5 0 0 0 12 3.93l-1.15 1.15" />
				<path d="M14 11a5 5 0 0 0-7.07 0l-2 2A5 5 0 0 0 12 20.07l1.14-1.14" />
			</svg>
		</span>
	);
};

/**
 * The height of one of the chapter's pages as drawn, so the note's paper can
 * match it. Follows page size changes and the shrink-to-fit scaling.
 */
const useChapterPageHeight = () => {
	const [height, setHeight] = useState<number | undefined>(undefined);
	useEffect(() => {
		const measure = () => {
			const page = document.querySelector("[data-chapter-page]");
			setHeight(
				page ? Math.round(page.getBoundingClientRect().height) : undefined,
			);
		};
		measure();
		const paper = document.querySelector("[data-chapter-paper]");
		const observer = new ResizeObserver(measure);
		// The chapter shrinks to fit with CSS zoom, which resizing doesn't report.
		const zoom = new MutationObserver(measure);
		if (paper) {
			observer.observe(paper);
			zoom.observe(paper, { attributes: true, attributeFilter: ["style"] });
		}
		window.addEventListener("resize", measure);
		return () => {
			observer.disconnect();
			zoom.disconnect();
			window.removeEventListener("resize", measure);
		};
	}, []);
	return height;
};
