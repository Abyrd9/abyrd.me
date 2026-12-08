import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import {
	MemoryCardForm,
	MemoryCardRow,
	type MemoryChange,
	MemoryDeckForm,
} from "#/components/MemoryForms";
import { MemoryPractice, primaryButton } from "#/components/MemoryPractice";
import { Button } from "#/components/primitives/button";
import { changeMemoryDeck, listMemoryDecks } from "#/server/memory-functions";

export const Route = createFileRoute("/_authenticated/memorize")({
	head: () => ({ meta: [{ title: "Memorize · abyrd.me" }] }),
	validateSearch: z.object({
		deck: z.number().int().positive().optional().catch(undefined),
		mode: z
			.enum(["flashcards", "unblur", "letters"])
			.optional()
			.catch(undefined),
	}),
	loader: () => listMemoryDecks(),
	// Switching decks or practice modes only changes the search params; the
	// decks are already loaded. Edits call router.invalidate() to refresh.
	staleTime: Number.POSITIVE_INFINITY,
	component: () => <MemorizePage />,
});

const MemorizePage = () => {
	const decks = Route.useLoaderData();
	const search = Route.useSearch();
	const navigate = Route.useNavigate();
	const router = useRouter();
	const [creating, setCreating] = useState(false);
	const [editing, setEditing] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const deck = decks.find((deck) => deck.id === search.deck);
	const change: MemoryChange = async (data) => {
		setBusy(true);
		setError("");
		try {
			const result = await changeMemoryDeck({ data });
			if (result.error) {
				setError(result.error);
				return false;
			}
			await router.invalidate();
			return true;
		} catch {
			setError("Couldn't save your changes. Try again.");
			return false;
		} finally {
			setBusy(false);
		}
	};
	return (
		<section className="memorize flex flex-1 flex-col py-8 sm:py-10">
			{/* While practicing, the verse comes first; the page title steps aside. */}
			<div
				className={
					deck && search.mode
						? "sr-only"
						: "flex flex-wrap items-start justify-between gap-4"
				}
			>
				<div>
					<h1 className="font-book text-4xl tracking-tight text-slate-950">
						Memorize
					</h1>
					<p className="mt-3 text-slate-600">
						Keep Scripture close, one verse at a time.
					</p>
				</div>
				{!deck && (
					<Button
						className="min-h-11"
						disabled={busy}
						onClick={() => setCreating(!creating)}
					>
						New deck
					</Button>
				)}
			</div>
			{error && (
				<p role="alert" className="mt-5 text-sm text-red-700 dark:text-red-300">
					{error}
				</p>
			)}
			<fieldset
				disabled={busy}
				className={`min-w-0 flex-1 ${deck && search.mode ? "" : "mt-8"}`}
			>
				{!deck ? (
					<>
						{search.deck && (
							<p role="status" className="mb-5 text-slate-600">
								That deck is no longer here. Choose another or create a new one.
							</p>
						)}
						{creating && (
							<MemoryDeckForm
								onSave={change}
								onCancel={() => setCreating(false)}
							/>
						)}
						{!decks.length && !creating && (
							<div className="border-y border-slate-200 py-12">
								<h2 className="font-book text-2xl text-slate-950">
									Start with a few verses.
								</h2>
								<p className="mt-3 max-w-lg leading-7 text-slate-600">
									Create a deck for a passage, a theme, or the verses you want
									to carry with you. Then practice with hints, unblur, or first
									letters.
								</p>
								<Button
									className={`mt-5 min-h-11 ${primaryButton}`}
									onClick={() => setCreating(true)}
								>
									Create your first deck
								</Button>
							</div>
						)}
						<div className="border-t border-slate-200">
							{decks.map((deck) => (
								<Link
									key={deck.id}
									to="/memorize"
									search={{ deck: deck.id }}
									className="flex min-h-20 items-center justify-between gap-5 border-b border-slate-200 px-4 py-5 no-underline transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-slate-500 motion-reduce:transition-none dark:hover:bg-white/5"
								>
									<div className="min-w-0">
										<h2 className="break-words font-book text-2xl text-slate-950">
											{deck.title}
										</h2>
										{deck.description && (
											<p className="mt-2 break-words text-sm leading-6 text-slate-600">
												{deck.description}
											</p>
										)}
										<p className="mt-2 text-xs text-slate-500">
											{deck.cards.length}{" "}
											{deck.cards.length === 1 ? "card" : "cards"}
										</p>
									</div>
									<span aria-hidden="true" className="text-slate-500">
										→
									</span>
								</Link>
							))}
						</div>
					</>
				) : (
					<>
						<div className="flex flex-wrap gap-2">
							<Link
								to="/memorize"
								search={{}}
								className="inline-flex min-h-11 items-center text-sm text-slate-600 hover:text-slate-950"
								onClick={() => setEditing(false)}
							>
								← All decks
							</Link>
							{search.mode && (
								<Link
									to="/memorize"
									search={{ deck: deck.id }}
									className="ml-auto inline-flex min-h-11 items-center text-sm text-slate-600 hover:text-slate-950"
								>
									Back to cards
								</Link>
							)}
						</div>
						<div
							className={`flex flex-wrap items-start justify-between gap-3 ${search.mode ? "mt-1" : "mt-4"}`}
						>
							<div className="min-w-0">
								<h2
									className={
										search.mode
											? "break-words text-sm font-medium text-slate-600"
											: "break-words font-book text-3xl text-slate-950"
									}
								>
									{deck.title}
								</h2>
								{!search.mode && deck.description && (
									<p className="mt-2 break-words leading-7 text-slate-600">
										{deck.description}
									</p>
								)}
							</div>
							{!search.mode && (
								<div className="flex flex-wrap gap-2">
									<Button
										className="min-h-11"
										onClick={() => setEditing(!editing)}
									>
										Edit deck
									</Button>
									<Button
										className="min-h-11"
										onClick={async () => {
											if (
												confirm(
													`Delete “${deck.title}” and all ${deck.cards.length} cards? This cannot be undone.`,
												) &&
												(await change({ action: "deleteDeck", id: deck.id }))
											) {
												setEditing(false);
												await navigate({ search: {} });
											}
										}}
									>
										Delete deck
									</Button>
								</div>
							)}
						</div>
						{!search.mode && editing && (
							<MemoryDeckForm
								key={deck.id}
								deck={deck}
								onSave={change}
								onCancel={() => setEditing(false)}
							/>
						)}
						{search.mode ? (
							<>
								<fieldset
									aria-label="Practice mode"
									className="mt-4 flex w-fit max-w-full flex-wrap gap-1 rounded-lg bg-slate-100 p-1"
								>
									{(
										[
											{ id: "flashcards", label: "Flashcards" },
											{ id: "unblur", label: "Unblur" },
											{ id: "letters", label: "First letters" },
										] satisfies {
											id: NonNullable<typeof search.mode>;
											label: string;
										}[]
									).map((mode) => (
										<Button
											key={mode.id}
											className={`min-h-11 ${search.mode === mode.id ? "memory-mode-selected text-slate-950" : ""}`}
											aria-pressed={search.mode === mode.id}
											onClick={() =>
												navigate({ search: { deck: deck.id, mode: mode.id } })
											}
										>
											{mode.label}
										</Button>
									))}
								</fieldset>
								<MemoryPractice
									key={`${deck.id}-${search.mode}`}
									cards={deck.cards}
									mode={search.mode}
								/>
							</>
						) : (
							<>
								{deck.cards.length > 0 && (
									<Link
										to="/memorize"
										search={{ deck: deck.id, mode: "flashcards" }}
										className={`mt-6 inline-flex min-h-11 items-center rounded-md px-4 text-sm ${primaryButton}`}
									>
										Practice deck →
									</Link>
								)}
								{deck.cards.length === 0 && (
									<p className="mt-6 leading-7 text-slate-600">
										Your deck is ready. Add your first verse below.
									</p>
								)}
								<ol className="mt-4">
									{deck.cards.map((card) => (
										<MemoryCardRow key={card.id} card={card} onSave={change} />
									))}
								</ol>
								<MemoryCardForm
									key={deck.id}
									deckId={deck.id}
									onSave={change}
								/>
							</>
						)}
					</>
				)}
			</fieldset>
			<p className="mt-12 border-t border-slate-200 pt-5 text-xs leading-5 text-slate-500">
				Scripture quoted by permission. Quotations designated (NET) are from the
				NET Bible® copyright ©1996, 2019 by Biblical Studies Press, L.L.C.
				http://netbible.com All rights reserved.
			</p>
		</section>
	);
};
