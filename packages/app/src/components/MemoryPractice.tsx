import { useEffect, useState } from "react";
import type { MemoryCard } from "#/server/memory-functions";
import { MemoryContext } from "./MemoryContext";
import { memoryHints } from "./memory-hints";
import { memoryFirstLetter, splitMemoryWords } from "./memory-words";
import { Button } from "./primitives/button";

export type MemoryMode = "flashcards" | "unblur" | "letters";

/** The one main action in each practice state. Matches X Drafts' Copy button. */
export const primaryButton =
	"bg-slate-900! text-white! hover:bg-slate-700! dark:bg-slate-100! dark:text-slate-950! dark:hover:bg-white!";

export const MemoryPractice = ({
	cards,
	mode,
}: {
	cards: MemoryCard[];
	mode: MemoryMode;
}) => {
	const [order, setOrder] = useState(cards);
	const [shuffled, setShuffled] = useState(false);
	const [index, setIndex] = useState(0);
	const [answers, setAnswers] = useState<Record<number, boolean>>({});
	const [finished, setFinished] = useState(false);
	const card = order[index];
	const restart = () => {
		setIndex(0);
		setAnswers({});
		setFinished(false);
	};
	if (!card)
		return (
			<p className="py-10 text-slate-600">
				Add a verse before practicing this deck.
			</p>
		);

	return (
		<div className="mt-6">
			<div className="flex flex-wrap items-center justify-between gap-4 text-sm text-slate-600">
				<p aria-live="polite">
					{finished ? "Session complete" : `${index + 1} of ${order.length}`}
				</p>
				<label className="flex min-h-11 cursor-pointer items-center gap-2">
					<input
						type="checkbox"
						checked={shuffled}
						onChange={(event) => {
							const next = [...cards];
							if (event.target.checked) {
								for (let i = next.length - 1; i > 0; i--) {
									const j = Math.floor(Math.random() * (i + 1));
									[next[i], next[j]] = [next[j], next[i]];
								}
							}
							setOrder(next);
							setShuffled(event.target.checked);
							restart();
						}}
					/>
					Shuffle
				</label>
			</div>
			{finished ? (
				<div className="py-16 text-center">
					<h2 className="font-book text-3xl text-slate-950">
						{mode === "flashcards"
							? `You recalled ${Object.values(answers).filter(Boolean).length} of ${order.length}`
							: "Practice complete"}
					</h2>
					<p className="mt-3 text-sm text-slate-600">
						{mode === "flashcards" && Object.keys(answers).length < order.length
							? `${order.length - Object.keys(answers).length} not marked. `
							: ""}
						Nothing from this session is stored.
					</p>
					<Button className="mt-6 min-h-11" onClick={restart}>
						Practice again
					</Button>
				</div>
			) : (
				<PracticeCard
					key={`${card.id}-${mode}`}
					card={card}
					mode={mode}
					answer={answers[card.id]}
					onGrade={(recalled) => {
						setAnswers((current) => ({ ...current, [card.id]: recalled }));
						if (index === order.length - 1) setFinished(true);
						else setIndex(index + 1);
					}}
					onPrevious={index > 0 ? () => setIndex(index - 1) : undefined}
					onNext={() => {
						if (index === order.length - 1) setFinished(true);
						else setIndex(index + 1);
					}}
					isLast={index === order.length - 1}
				/>
			)}
		</div>
	);
};

const PracticeCard = ({
	card,
	mode,
	answer,
	onGrade,
	onPrevious,
	onNext,
	isLast,
}: {
	card: MemoryCard;
	mode: MemoryMode;
	answer: boolean | undefined;
	onGrade: (recalled: boolean) => void;
	onPrevious: (() => void) | undefined;
	onNext: () => void;
	isLast: boolean;
}) => {
	const [hints, setHints] = useState(0);
	const [shown, setShown] = useState(false);
	const [count, setCount] = useState(0);
	const [revealed, setRevealed] = useState<number[]>([]);
	const words = splitMemoryWords(card.text);
	const clues = memoryHints(card.text, card.hint);

	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			if (event.altKey || event.ctrlKey || event.metaKey || event.repeat)
				return;
			const target = event.target;
			if (
				target instanceof HTMLElement &&
				(target.isContentEditable ||
					target.closest("input, textarea, select, a"))
			)
				return;
			const isActivation = event.key === " " || event.key === "Enter";
			// Let focused buttons keep their native keyboard activation. Clicked
			// buttons drop focus (see below), so this only covers Tab users.
			if (
				isActivation &&
				target instanceof HTMLElement &&
				target.closest("button")
			)
				return;
			if (mode === "unblur" && (isActivation || event.key === "ArrowRight")) {
				event.preventDefault();
				setCount((current) => Math.min(words.length, current + 1));
			} else if (mode === "unblur" && event.key === "ArrowLeft") {
				event.preventDefault();
				setCount((current) => Math.max(0, current - 1));
			} else if (mode === "flashcards" && event.key.toLowerCase() === "h") {
				event.preventDefault();
				setHints((current) => Math.min(clues.length, current + 1));
			} else if (mode === "flashcards" && isActivation) {
				event.preventDefault();
				setShown(true);
			} else if (mode === "letters" && isActivation) {
				event.preventDefault();
				const next = words.findIndex((_, i) => !revealed.includes(i));
				if (next >= 0) setRevealed((current) => [...current, next]);
			} else if (event.key === "ArrowLeft") {
				event.preventDefault();
				onPrevious?.();
			} else if (event.key === "ArrowRight") {
				event.preventDefault();
				onNext();
			}
		};
		// A mouse or touch click leaves the button focused, and Space would press
		// it again instead of practicing. Drop that focus; keyboard clicks
		// (detail 0) keep it.
		const onClick = (event: MouseEvent) => {
			if (event.detail === 0 || !(event.target instanceof Element)) return;
			const button = event.target.closest("button");
			if (button instanceof HTMLElement) button.blur();
		};
		window.addEventListener("click", onClick, true);
		window.addEventListener("keydown", onKey);
		return () => {
			window.removeEventListener("click", onClick, true);
			window.removeEventListener("keydown", onKey);
		};
	}, [mode, words, clues.length, revealed, onPrevious, onNext]);

	return (
		<>
			<div className="min-h-72 py-10 sm:py-14">
				<h2 className="font-book text-3xl text-slate-950 sm:text-4xl">
					{card.reference}
				</h2>
				<p className="mt-2 text-sm text-slate-500">NET</p>
				{(mode !== "flashcards" || shown) && (
					<MemoryContext verses={card.context?.before} />
				)}
				{mode === "flashcards" && (
					<>
						{!shown && (
							<p className="mt-8 text-slate-600">
								Say the verse from memory. Use a hint if you need one.
							</p>
						)}
						<div className="mt-8 space-y-4" aria-live="polite">
							{!shown &&
								clues.slice(0, hints).map((clue, i) => (
									<p
										// biome-ignore lint/suspicious/noArrayIndexKey: Hints are a fixed sequence for this keyed card.
										key={`${i}-${clue}`}
										className="break-words text-lg leading-8 text-slate-700"
									>
										{clue}
									</p>
								))}
							{shown && (
								<p className="font-book text-2xl leading-relaxed text-slate-950 sm:text-3xl">
									{card.text}
								</p>
							)}
						</div>
						{shown && <MemoryContext verses={card.context?.after} />}
						<div className="mt-8 flex flex-wrap gap-2">
							{!shown ? (
								<>
									<Button
										className="min-h-11"
										disabled={hints >= clues.length}
										onClick={() => setHints(hints + 1)}
									>
										Hint
									</Button>
									<Button
										className={`min-h-11 ${primaryButton}`}
										onClick={() => setShown(true)}
									>
										Show verse
									</Button>
								</>
							) : (
								<>
									<Button
										className={`min-h-11 ${primaryButton}`}
										onClick={() => onGrade(true)}
									>
										Got it
									</Button>
									<Button className="min-h-11" onClick={() => onGrade(false)}>
										Missed it
									</Button>
								</>
							)}
						</div>
						{answer !== undefined && (
							<p className="mt-3 text-sm text-slate-500">
								Previously marked: {answer ? "Got it" : "Missed it"}
							</p>
						)}
					</>
				)}
				{mode === "unblur" && (
					<>
						<p className="mt-6 text-sm text-slate-600">
							Guess the next word, then reveal it.
						</p>
						<p
							className="mt-6 break-words font-book text-2xl leading-loose text-slate-950 sm:text-3xl"
							aria-hidden="true"
						>
							{words.map((word, i) => (
								<button
									type="button"
									tabIndex={-1}
									onClick={() => setCount(Math.max(count, i + 1))}
									// biome-ignore lint/suspicious/noArrayIndexKey: Words never reorder within this keyed card.
									key={`${i}-${word}`}
									className={`inline-block cursor-pointer motion-safe:transition-[filter] motion-safe:duration-150 ${i >= count ? "memory-hidden-word select-none blur-[6px]" : ""}`}
								>
									{word}&nbsp;
								</button>
							))}
						</p>
						<p className="sr-only" aria-live="polite" aria-atomic="true">
							{words.slice(0, count).join(" ") || "No words revealed."}
						</p>
						<MemoryContext verses={card.context?.after} />
						<p className="mt-4 text-sm text-slate-500">
							{count} of {words.length} words revealed
						</p>
						<div className="mt-6 flex flex-wrap gap-2">
							<Button
								className={`min-h-11 ${primaryButton}`}
								disabled={count === words.length}
								onClick={() => setCount(count + 1)}
							>
								Next word
							</Button>
							<Button
								className="min-h-11"
								disabled={count === 0}
								onClick={() => setCount(count - 1)}
							>
								Back one word
							</Button>
							<Button
								className="min-h-11"
								onClick={() => setCount(words.length)}
							>
								Reveal all
							</Button>
							<Button className="min-h-11" onClick={() => setCount(0)}>
								Reset
							</Button>
						</div>
					</>
				)}
				{mode === "letters" && (
					<>
						<p className="mt-6 text-sm text-slate-600">
							Use the first letters to recall the verse. Tap a word to check it.
						</p>
						<div className="mt-6 flex flex-wrap gap-x-0.5 font-book text-2xl leading-none text-slate-950 sm:text-3xl">
							{words.map((word, i) => (
								<button
									type="button"
									// biome-ignore lint/suspicious/noArrayIndexKey: Word positions identify fixed reveal targets.
									key={`${i}-${word}`}
									aria-label={`Word ${i + 1}: ${revealed.includes(i) ? word : memoryFirstLetter(word)}`}
									aria-pressed={revealed.includes(i)}
									className="min-h-11 rounded-md px-1.5 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500"
									onClick={() =>
										setRevealed((current) =>
											current.includes(i) ? current : [...current, i],
										)
									}
								>
									{revealed.includes(i) ? word : memoryFirstLetter(word)}
								</button>
							))}
						</div>
						<MemoryContext verses={card.context?.after} />
						<div className="mt-6 flex flex-wrap gap-2">
							<Button
								className="min-h-11"
								onClick={() => setRevealed(words.map((_, i) => i))}
							>
								Reveal all
							</Button>
							<Button className="min-h-11" onClick={() => setRevealed([])}>
								Reset
							</Button>
						</div>
					</>
				)}
			</div>
			<footer className="border-t border-slate-200 py-4">
				<div className="flex items-center justify-between gap-3">
					<Button
						className="min-h-11"
						disabled={!onPrevious}
						onClick={onPrevious}
					>
						← Previous
					</Button>
					<Button className="min-h-11" onClick={onNext}>
						{isLast ? "Finish" : "Next →"}
					</Button>
				</div>
				<p className="mt-4 text-xs leading-5 text-slate-500">
					{mode === "unblur"
						? "Space / Enter / → next word · ← back one word"
						: mode === "flashcards"
							? "Space / Enter show verse · H hint · ← → cards"
							: "Space / Enter next word · ← → cards"}
				</p>
			</footer>
		</>
	);
};
