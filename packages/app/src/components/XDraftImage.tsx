import { useRef, useState } from "react";
import { uploadImage } from "#/components/upload-image";
import { quietButton } from "#/components/XDraftEditor";

/** Uploads one image for an X post. The post shows the preview itself. */
export const XDraftImage = ({
	onImageUrl,
	onUpload,
}: {
	onImageUrl: (url: string) => void;
	onUpload: (active: boolean) => void;
}) => {
	const input = useRef<HTMLInputElement>(null);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);

	return (
		<>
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
			<button
				className={quietButton}
				disabled={busy}
				onClick={() => input.current?.click()}
				type="button"
			>
				<svg
					aria-hidden="true"
					className="size-4"
					fill="none"
					stroke="currentColor"
					strokeLinejoin="round"
					strokeWidth="1.6"
					viewBox="0 0 16 16"
				>
					<rect height="11" rx="1.5" width="12" x="2" y="2.5" />
					<path d="m2.5 11 3.5-3.5 3 3 2-2 2.5 2.5" />
					<circle cx="10.5" cy="5.5" r="1" />
				</svg>
				{busy ? "Uploading…" : "Image"}
			</button>
			{error && (
				<span className="text-sm text-red-700 dark:text-red-300" role="alert">
					{error}
				</span>
			)}
		</>
	);
};
