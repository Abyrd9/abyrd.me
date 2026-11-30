import { useRef, useState } from "react";
import { Button } from "#/components/primitives/button";
import { uploadImage } from "#/components/upload-image";

/** One optional image for an X post. */
export const XDraftImage = ({
	imageUrl,
	onImageUrl,
	onUpload,
}: {
	imageUrl: string | null;
	onImageUrl: (url: string | null) => void;
	onUpload: (active: boolean) => void;
}) => {
	const input = useRef<HTMLInputElement>(null);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);

	return (
		<div
			className={`flex flex-wrap items-center gap-2 text-stone-600 dark:text-stone-300 ${imageUrl ? "w-full" : ""}`}
		>
			<input
				accept="image/png,image/jpeg,image/webp,image/gif"
				className="hidden"
				onChange={async (event) => {
					const file = event.target.files?.[0];
					event.target.value = "";
					if (!file) return;
					setBusy(true);
					onUpload(true);
					setError(null);
					try {
						onImageUrl(await uploadImage(file));
					} catch (uploadError) {
						setError(
							uploadError instanceof Error
								? uploadError.message
								: "Could not upload that image.",
						);
					} finally {
						setBusy(false);
						onUpload(false);
					}
				}}
				ref={input}
				type="file"
			/>
			{imageUrl ? (
				<>
					<img
						alt="Post attachment preview"
						className="max-h-48 w-full rounded-md object-contain object-left"
						src={imageUrl}
					/>
					<a
						className="inline-flex min-h-9 items-center rounded-md px-2 text-sm text-slate-700 underline underline-offset-2 focus-visible:outline-2"
						download
						href={imageUrl}
					>
						Download image
					</a>
					<Button onClick={() => onImageUrl(null)} type="button">
						Remove image
					</Button>
				</>
			) : (
				<Button
					disabled={busy}
					onClick={() => input.current?.click()}
					type="button"
				>
					{busy ? "Uploading…" : "Add image"}
				</Button>
			)}
			{error && (
				<span className="text-sm text-red-700 dark:text-red-300" role="alert">
					{error}
				</span>
			)}
		</div>
	);
};
