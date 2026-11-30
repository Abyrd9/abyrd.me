import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { CopyButton } from "#/components/CopyButton";
import {
	cleanSourceUrl,
	formatQuotation,
	formatQuoteCitation,
} from "#/components/citation";
import { loadQuotes } from "#/server/quotes-functions";

type Quote = Awaited<ReturnType<typeof loadQuotes>>[number];

export const SidebarQuotes = () => {
	const [quotes, setQuotes] = useState<Quote[]>([]);
	const [query, setQuery] = useState("");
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

	const groups = useMemo(() => {
		const search = query.trim().toLowerCase();
		const sources = new Map<string, Quote[]>();
		for (const quote of quotes) {
			if (
				search &&
				![
					quote.text,
					quote.attribution,
					quote.sourceTitle,
					quote.sourceUrl,
					quote.sourceNote,
				]
					.filter(Boolean)
					.join(" ")
					.toLowerCase()
					.includes(search)
			)
				continue;
			const key = quote.sourceUrl
				? `url:${cleanSourceUrl(quote.sourceUrl)}`
				: quote.sourceTitle
					? `title:${quote.sourceTitle.toLowerCase()}`
					: `by:${quote.attribution?.toLowerCase() ?? ""}`;
			sources.set(key, [...(sources.get(key) ?? []), quote]);
		}
		return [...sources].map(([key, items]) => ({ key, items }));
	}, [query, quotes]);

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
				<div className="mt-4 grid gap-6">
					{groups.map(({ key, items }) => {
						const title = items.find((quote) => quote.sourceTitle)?.sourceTitle;
						const author = items.find(
							(quote) => quote.attribution,
						)?.attribution;
						const url = items.find((quote) => quote.sourceUrl)?.sourceUrl;
						const hostname =
							url && URL.canParse(url)
								? new URL(url).hostname.replace(/^www\./, "")
								: null;
						const heading = title || hostname || author || "No source";
						return (
							<section aria-label={heading} className="grid gap-2" key={key}>
								<header>
									<h3 className="font-book text-base">{heading}</h3>
									<p className="mt-1 flex flex-wrap gap-x-3 text-xs text-stone-500 dark:text-stone-400">
										{author ? <span>{author}</span> : null}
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
										<span>
											{items.length} {items.length === 1 ? "quote" : "quotes"}
										</span>
									</p>
								</header>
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
