import { useState } from "react";
import {
	type changeMemoryDeck,
	type MemoryCard,
	type MemoryDeck,
	previewMemoryVerse,
} from "#/server/memory-functions";
import { MemoryContext } from "./MemoryContext";
import { Button } from "./primitives/button";

export type MemoryChange = (
	data: NonNullable<Parameters<typeof changeMemoryDeck>[0]>["data"],
) => Promise<boolean>;

export const MemoryDeckForm = ({
	deck,
	onSave,
	onCancel,
}: {
	deck?: MemoryDeck;
	onSave: MemoryChange;
	onCancel: () => void;
}) => {
	const [title, setTitle] = useState(deck?.title ?? "");
	const [description, setDescription] = useState(deck?.description ?? "");
	return (
		<form
			className="my-6 space-y-4"
			onSubmit={async (event) => {
				event.preventDefault();
				if (
					await onSave(
						deck
							? { action: "updateDeck", id: deck.id, title, description }
							: { action: "createDeck", title, description },
					)
				)
					onCancel();
			}}
		>
			<label className="block text-sm text-slate-700">
				Deck title
				<input
					className="memory-field mt-2"
					required
					maxLength={300}
					value={title}
					onChange={(event) => setTitle(event.target.value)}
				/>
			</label>
			<label className="block text-sm text-slate-700">
				Description <span className="text-slate-500">(optional)</span>
				<textarea
					className="memory-field mt-2"
					rows={2}
					maxLength={1000}
					value={description}
					onChange={(event) => setDescription(event.target.value)}
				/>
			</label>
			<div className="flex gap-2">
				<Button type="submit" className="min-h-11" disabled={!title.trim()}>
					{deck ? "Save deck" : "Create deck"}
				</Button>
				<Button className="min-h-11" onClick={onCancel}>
					Cancel
				</Button>
			</div>
		</form>
	);
};

export const MemoryCardForm = ({
	deckId,
	onSave,
}: {
	deckId: number;
	onSave: MemoryChange;
}) => {
	const [reference, setReference] = useState("");
	const [hint, setHint] = useState("");
	const [preview, setPreview] = useState<{ reference: string; text: string }>();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	return (
		<form
			className="mt-8 border-t border-slate-200 pt-6"
			onSubmit={async (event) => {
				event.preventDefault();
				setBusy(true);
				setError("");
				try {
					const result = await previewMemoryVerse({ data: { reference } });
					if (result.text) setPreview({ reference, text: result.text });
					else setError(result.error ?? "Couldn't load the verse.");
				} catch {
					setError("Couldn't load the verse. Try again.");
				} finally {
					setBusy(false);
				}
			}}
		>
			<h2 className="font-book text-2xl text-slate-950">Add a verse</h2>
			<p className="mt-2 text-sm text-slate-600">
				Enter a reference to preview the NET Bible text.
			</p>
			<fieldset disabled={busy} className="mt-5 space-y-4">
				<label className="block text-sm text-slate-700">
					Reference
					<input
						className="memory-field mt-2"
						required
						maxLength={300}
						placeholder="Ephesians 5:21"
						value={reference}
						onChange={(event) => {
							setReference(event.target.value);
							setPreview(undefined);
							setError("");
						}}
					/>
				</label>
				<label className="block text-sm text-slate-700">
					Hint <span className="text-slate-500">(optional context clue)</span>
					<input
						className="memory-field mt-2"
						maxLength={2000}
						value={hint}
						onChange={(event) => setHint(event.target.value)}
					/>
				</label>
				<Button className="min-h-11" type="submit" disabled={!reference.trim()}>
					{busy
						? "Loading NET text…"
						: preview
							? "Preview again"
							: "Preview verse"}
				</Button>
				{preview && (
					<div className="border-t border-slate-200 pt-5">
						<p className="text-sm text-slate-500">{preview.reference} · NET</p>
						<p className="mt-3 font-book text-xl leading-relaxed text-slate-950">
							{preview.text}
						</p>
						<Button
							className="mt-4 min-h-11"
							onClick={async () => {
								setBusy(true);
								try {
									if (
										await onSave({
											action: "addCard",
											deckId,
											reference: preview.reference,
											hint,
										})
									) {
										setReference("");
										setHint("");
										setPreview(undefined);
									}
								} finally {
									setBusy(false);
								}
							}}
						>
							Save card
						</Button>
					</div>
				)}
			</fieldset>
			{error && (
				<p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-300">
					{error}
				</p>
			)}
		</form>
	);
};

export const MemoryCardRow = ({
	card,
	onSave,
}: {
	card: MemoryCard;
	onSave: MemoryChange;
}) => {
	const [editing, setEditing] = useState(false);
	const [hint, setHint] = useState(card.hint ?? "");
	return (
		<li className="border-b border-slate-200 py-6">
			<div className="flex flex-wrap items-baseline justify-between gap-2">
				<h3 className="font-medium text-slate-950">
					{card.reference}{" "}
					<span className="ml-1 text-xs font-normal text-slate-500">NET</span>
				</h3>
				<div className="flex flex-wrap gap-1">
					<Button
						className="min-h-11 bg-transparent! hover:bg-slate-100! dark:hover:bg-white/10!"
						onClick={() => setEditing(!editing)}
					>
						Edit hint
					</Button>
					<Button
						className="min-h-11 bg-transparent! hover:bg-slate-100! dark:hover:bg-white/10!"
						onClick={() => onSave({ action: "refetchCard", id: card.id })}
					>
						Refetch
					</Button>
					<Button
						className="min-h-11 bg-transparent! hover:bg-slate-100! dark:hover:bg-white/10!"
						onClick={() => {
							if (confirm(`Delete ${card.reference} from this deck?`))
								void onSave({ action: "deleteCard", id: card.id });
						}}
					>
						Delete card
					</Button>
				</div>
			</div>
			<MemoryContext verses={card.context?.before} />
			<p className="mt-3 font-book text-xl leading-relaxed text-slate-950">
				{card.text}
			</p>
			<MemoryContext verses={card.context?.after} />
			{!editing && card.hint && (
				<p className="mt-3 text-sm text-slate-600">Hint: {card.hint}</p>
			)}
			{editing && (
				<form
					className="mt-4"
					onSubmit={async (event) => {
						event.preventDefault();
						if (await onSave({ action: "updateHint", id: card.id, hint }))
							setEditing(false);
					}}
				>
					<label className="block text-sm text-slate-700">
						Context clue
						<input
							className="memory-field mt-2"
							maxLength={2000}
							value={hint}
							onChange={(event) => setHint(event.target.value)}
						/>
					</label>
					<div className="mt-3 flex gap-2">
						<Button className="min-h-11" type="submit">
							Save hint
						</Button>
						<Button
							className="min-h-11"
							onClick={() => {
								setHint(card.hint ?? "");
								setEditing(false);
							}}
						>
							Cancel
						</Button>
					</div>
				</form>
			)}
		</li>
	);
};
