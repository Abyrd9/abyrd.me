import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { CopyButton } from "#/components/CopyButton";
import {
	cleanSourceUrl,
	formatQuotation,
	formatQuoteCitation,
} from "#/components/citation";
import { compareSourceOrder } from "#/components/quote-order";
import { loadQuotes } from "#/server/quotes-functions";

type Quote = Awaited<ReturnType<typeof loadQuotes>>[number];

export const SidebarQuotes = () => {
	const [quotes, setQuotes] = useState<Quote[]>([]);
	const [query, setQuery] = useState("");
	const [expanded, setExpanded] = useState<Set<string>>(new Set());
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		let active = true;
		void loadQuotes()
			.then((items) => {
				if (active) setQuotes(items);
			})
			.catch(() => {
				if (active)
					setError("Could not load your quotes. Refresh and try again.");
			})
			.finally(() => {
				if (active) setLoading(false);
			});
		return () => {
			active = false;
		};
	}, []);

	const search = query.trim().toLowerCase();
	const groups = useMemo(() => {
		const sources = new Map<string, Quote[]>();
		for (const quote of quotes) {
			const key = quote.sourceUrl
				? `url:${cleanSourceUrl(quote.sourceUrl)}`
				: quote.sourceTitle
					? `title:${quote.sourceTitle.toLowerCase()}`
					: `by:${quote.attribution?.toLowerCase() ?? ""}`;
			sources.set(key, [...(sources.get(key) ?? []), quote]);
		}
		return [...sources]
			.map(([key, items]) => {
				const title = items.find((quote) => quote.sourceTitle)?.sourceTitle;
				const author = items.find((quote) => quote.attribution)?.attribution;
				const url = items.find((quote) => quote.sourceUrl)?.sourceUrl;
				const hostname =
					url && URL.canParse(url)
						? new URL(url).hostname.replace(/^www\./, "")
						: null;
				const heading = title || hostname || author || "No source";
				const matchesSource = [heading, author, url]
					.filter(Boolean)
					.join(" ")
					.toLowerCase()
					.includes(search);
				const matches = search
					? items.filter(
							(quote) =>
								matchesSource ||
								[
									quote.text,
									quote.attribution,
									quote.sourceTitle,
									quote.sourceNote,
								]
									.filter(Boolean)
									.join(" ")
									.toLowerCase()
									.includes(search),
						)
					: items;
				return {
					key,
					items: [...matches].sort(compareSourceOrder),
					title,
					author,
					url,
					heading,
				};
			})
			.filter(({ items }) => items.length > 0);
	}, [search, quotes]);

	return (
		<section
			aria-label="Quotes"
			className="h-full overflow-y-auto px-3 pb-8 text-stone-700 dark:text-stone-300"
		>
			<h2 className="font-book text-[22px] text-stone-900 dark:text-stone-100">
				Quotes
			</h2>
			<label className="mt-3 flex items-center gap-2 border-b border-stone-300 pb-1 text-sm text-stone-500 focus-within:border-stone-600 dark:border-stone-700">
				<span className="sr-only">Find quotes</span>
				<input
					className="min-w-0 flex-1 bg-transparent text-sm text-stone-700 outline-none placeholder:text-stone-500 dark:text-stone-300"
					onChange={(event) => setQuery(event.target.value)}
					placeholder="Find quotes"
					type="search"
					value={query}
				/>
			</label>
			{loading ? (
				<p className="mt-4 text-sm">Loading quotes…</p>
			) : error ? (
				<p className="mt-4 text-sm">{error}</p>
			) : groups.length === 0 ? (
				<p className="mt-4 text-sm">
					{quotes.length ? "No quotes match your search." : "No quotes yet."}
				</p>
			) : (
				<div className="mt-4 grid">
					{groups.map(({ key, items, title, author, url, heading }) => {
						const open = Boolean(search) || expanded.has(key);
						return (
							<section
								aria-label={heading}
								className="border-b border-stone-200 py-2 dark:border-stone-700"
								key={key}
							>
								<h3>
									<button
										aria-expanded={open}
										className="flex w-full items-start gap-2 rounded-sm py-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-500"
										onClick={() =>
											setExpanded((previous) => {
												const next = new Set(previous);
												if (next.has(key)) next.delete(key);
												else next.add(key);
												return next;
											})
										}
										type="button"
									>
										<span
											aria-hidden="true"
											className="mt-0.5 text-xs text-stone-500"
										>
											{open ? "▾" : "▸"}
										</span>
										<span className="min-w-0 flex-1">
											<span className="block font-book text-base leading-snug">
												{heading}
											</span>
											<span className="mt-1 flex flex-wrap gap-x-3 text-xs text-stone-500 dark:text-stone-400">
												{author ? <span>{author}</span> : null}
												<span>
													{items.length}{" "}
													{items.length === 1 ? "quote" : "quotes"}
												</span>
											</span>
										</span>
									</button>
								</h3>
								{open ? (
									<div className="mt-2 grid gap-2 pb-2">
										{url ? (
											<a
												className="underline underline-offset-2"
												href={url}
												rel="noreferrer"
												target="_blank"
											>
												Open source
											</a>
										) : null}
										{items.map((quote) => (
											<article
												className="rounded-xl border border-stone-200 bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.05)] dark:border-stone-700 dark:bg-stone-900"
												key={quote.id}
											>
												<blockquote className="whitespace-pre-wrap text-sm leading-relaxed">
													{formatQuotation(quote.text)}
												</blockquote>
												{quote.attribution && quote.attribution !== author ? (
													<p className="mt-2 text-xs text-stone-500 dark:text-stone-400">
														— {quote.attribution}
													</p>
												) : null}
												{quote.sourceNote ? (
													<p className="mt-2 text-xs text-stone-500 dark:text-stone-400">
														{quote.sourceNote}
													</p>
												) : null}
												<div className="mt-3 flex flex-wrap gap-2">
													<CopyButton
														label="Copy quote"
														text={formatQuotation(quote.text)}
													/>
													<CopyButton
														label="Copy citation"
														text={formatQuoteCitation({
															attribution: quote.attribution ?? author ?? null,
															sourceTitle: quote.sourceTitle ?? title ?? null,
															sourceUrl: quote.sourceUrl,
														})}
													/>
												</div>
											</article>
										))}
									</div>
								) : null}
							</section>
						);
					})}
				</div>
			)}
			<Link
				className="mt-6 inline-block text-sm underline underline-offset-4"
				to="/quotes"
			>
				Open full quote library
			</Link>
		</section>
	);
};
