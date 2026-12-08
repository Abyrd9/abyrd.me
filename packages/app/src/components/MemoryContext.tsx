import type { MemoryContext as Context } from "#/server/database/schema";

export const MemoryContext = ({
	verses,
}: {
	verses: Context["before"] | undefined;
}) =>
	verses?.length ? (
		<div className="my-6 space-y-2 text-sm leading-7 text-slate-500">
			{verses.map(({ verse, text }) => (
				<p key={verse}>
					<sup className="mr-1">{verse}</sup>
					{text}
				</p>
			))}
		</div>
	) : null;
