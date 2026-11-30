import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CopyButton } from "#/components/CopyButton";
import { formatKindleCitation, formatQuotation } from "#/components/citation";
import { loadKindleLibrary } from "#/server/kindle-functions";

type Library = Awaited<ReturnType<typeof loadKindleLibrary>>;

export const SidebarKindle = () => {
	const [library, setLibrary] = useState<Library | null>(null);
	const [error, setError] = useState("");
	const [query, setQuery] = useState("");

	useEffect(() => {
		let ignore = false;
		void loadKindleLibrary()
			.then((result) => {
				if (!ignore) setLibrary(result);
			})
			.catch(() => {
				if (!ignore) setError("Could not load your Kindle library.");
			});
		return () => {
			ignore = true;
		};
	}, []);

	const search = query.trim().toLowerCase();
	const books = (library?.books ?? []).filter(
		(book) =>
			book.archivedAt === null &&
			(!search ||
				book.title.toLowerCase().includes(search) ||
				book.author.toLowerCase().includes(search)),
	);

	return (
		<section
			aria-label="Kindle"
			className="h-full overflow-y-auto px-3 pb-8 text-stone-700 dark:text-stone-300"
		>
			<h2 className="font-book text-[22px] text-stone-900 dark:text-stone-100">
				Kindle
			</h2>
			<label className="mt-3 flex items-center gap-2 border-b border-stone-300 pb-1 text-sm text-stone-500 focus-within:border-stone-600 dark:border-stone-700">
				<span className="sr-only">Find Kindle books</span>
				<input
					className="min-w-0 flex-1 bg-transparent text-stone-900 outline-none placeholder:text-stone-500 dark:text-stone-100 dark:placeholder:text-stone-400"
					onChange={(event) => setQuery(event.target.value)}
					placeholder="Find books by title or author"
					type="search"
					value={query}
				/>
			</label>
			{error ? (
				<p className="mt-4 text-sm" role="alert">
					{error}
				</p>
			) : !library ? (
				<p className="mt-4 text-sm">Loading Kindle library…</p>
			) : !books.length ? (
				<p className="mt-4 text-sm">
					{search ? "No books match your search." : "No Kindle books yet."}
				</p>
			) : (
				<div className="mt-3">
					{books.map((book) => {
						const annotations = library.annotations.filter(
							(item) => item.bookAsin === book.asin && item.archivedAt === null,
						);
						return (
							<details
								className="border-b border-stone-200 dark:border-stone-800"
								key={book.asin}
							>
								<summary className="cursor-pointer py-3">
									<span className="font-book text-stone-900 dark:text-stone-100">
										{book.title}
									</span>
									<span className="mt-1 block text-xs text-stone-500 dark:text-stone-400">
										{book.author} · {annotations.length}{" "}
										{annotations.length === 1 ? "annotation" : "annotations"}
									</span>
								</summary>
								<div className="space-y-3 pb-3">
									{!annotations.length && (
										<p className="text-sm">No active annotations.</p>
									)}
									{annotations.map((item) => (
										<div
											className="rounded-lg bg-stone-50 p-3 dark:bg-stone-900"
											key={item.id}
										>
											{item.highlight && (
												<blockquote className="font-book whitespace-pre-wrap text-sm leading-relaxed text-stone-900 dark:text-stone-100">
													{formatQuotation(item.highlight)}
												</blockquote>
											)}
											{item.note && (
												<p className="mt-2 rounded bg-stone-100 p-2 whitespace-pre-wrap text-sm dark:bg-stone-800">
													{item.note}
												</p>
											)}
											<p className="mt-2 text-xs text-stone-500 dark:text-stone-400">
												{item.location
													? `Location ${item.location}`
													: item.page
														? `Page ${item.page}`
														: ""}
											</p>
											<div className="mt-2 flex flex-wrap gap-2">
												<CopyButton
													label="Copy quote"
													text={
														item.highlight
															? formatQuotation(item.highlight)
															: ""
													}
												/>
												<CopyButton
													label="Copy citation"
													text={formatKindleCitation({
														author: book.author,
														title: book.title,
														location: item.location,
														page: item.page,
													})}
												/>
											</div>
										</div>
									))}
								</div>
							</details>
						);
					})}
				</div>
			)}
			<Link
				className="mt-6 inline-block text-sm underline underline-offset-4 hover:text-stone-900 dark:hover:text-stone-100"
				to="/kindle"
			>
				Open full Kindle library
			</Link>
		</section>
	);
};
