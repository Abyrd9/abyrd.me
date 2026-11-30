import { configExtension, defineExtension } from "@lexical/extension";
import {
	$createLinkNode,
	$toggleLink,
	ClickableLinkExtension,
	LinkNode,
} from "@lexical/link";
import { AutoFocusPlugin } from "@lexical/react/LexicalAutoFocusPlugin";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
import { LexicalExtensionComposer } from "@lexical/react/LexicalExtensionComposer";
import { HistoryPlugin } from "@lexical/react/LexicalHistoryPlugin";
import { LinkPlugin } from "@lexical/react/LexicalLinkPlugin";
import { OnChangePlugin } from "@lexical/react/LexicalOnChangePlugin";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import {
	$createTextNode,
	$getRoot,
	$getSelection,
	$isRangeSelection,
	$setSelection,
	type RangeSelection,
} from "lexical";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { isPostLink } from "#/components/x-draft-text";

/** Low-emphasis text button for the composer's secondary controls. */
export const quietButton =
	"inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 text-sm text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-slate-500 disabled:pointer-events-none disabled:opacity-35 dark:hover:bg-white/10";

export const XDraftEditor = ({
	initialContent,
	number,
	autoFocus,
	onChange,
	attachment,
	actions,
	meta,
}: {
	initialContent: string | null;
	number: number;
	autoFocus: boolean;
	onChange: (content: string) => void;
	/** Shown under the text, such as an attached image. */
	attachment?: ReactNode;
	/** Extra controls after "Link" in the post's toolbar. */
	actions?: ReactNode;
	/** Right-aligned details in the toolbar, such as the character count. */
	meta?: ReactNode;
}) => {
	const [extension] = useState(() =>
		defineExtension({
			name: "XDraft",
			namespace: "XDraft",
			nodes: () => [LinkNode],
			dependencies: [configExtension(ClickableLinkExtension, { newTab: true })],
			theme: { link: "text-slate-600 underline underline-offset-2" },
			$initialEditorState: initialContent ?? undefined,
		}),
	);
	const lastContent = useRef(initialContent);

	return (
		<LexicalExtensionComposer contentEditable={null} extension={extension}>
			<div className="relative">
				<RichTextPlugin
					contentEditable={
						<ContentEditable
							aria-label={`Post ${number} text`}
							className="min-h-14 text-[15px] leading-7 whitespace-pre-wrap wrap-anywhere text-slate-950 outline-none"
							spellCheck
						/>
					}
					placeholder={
						<p className="pointer-events-none absolute inset-0 text-[15px] leading-7 text-slate-500">
							{number === 1 ? "What do you want to say?" : "Keep going…"}
						</p>
					}
					ErrorBoundary={LexicalErrorBoundary}
				/>
			</div>
			{attachment}
			<div className="-ml-2 flex flex-wrap items-center gap-x-1 gap-y-2">
				<XDraftLink />
				{actions}
				{meta && <div className="ml-auto flex items-center gap-1">{meta}</div>}
			</div>
			{autoFocus && <AutoFocusPlugin />}
			<HistoryPlugin />
			<LinkPlugin validateUrl={isPostLink} />
			<OnChangePlugin
				ignoreSelectionChange
				onChange={(state) => {
					const content = JSON.stringify(state.toJSON());
					if (content === lastContent.current) return;
					lastContent.current = content;
					onChange(content);
				}}
			/>
		</LexicalExtensionComposer>
	);
};

const XDraftLink = () => {
	const [editor] = useLexicalComposerContext();
	const field = useRef<HTMLInputElement>(null);
	const selection = useRef<RangeSelection | null>(null);
	const [url, setUrl] = useState<string | null>(null);
	const open = url !== null;

	useEffect(() => {
		if (open) field.current?.focus();
	}, [open]);

	if (url === null)
		return (
			<button
				className={quietButton}
				onMouseDown={(event) => event.preventDefault()}
				onClick={() => {
					selection.current = editor.getEditorState().read(() => {
						const current = $getSelection();
						return $isRangeSelection(current) ? current.clone() : null;
					});
					setUrl("");
				}}
				type="button"
			>
				<LinkIcon />
				Link
			</button>
		);

	return (
		<form
			className="ml-2 flex w-full flex-wrap items-center gap-1"
			onKeyDown={(event) => {
				if (event.key !== "Escape") return;
				event.preventDefault();
				setUrl(null);
				editor.focus();
			}}
			onSubmit={(event) => {
				event.preventDefault();
				const address = url.trim();
				if (!isPostLink(address)) return;
				editor.update(() => {
					$setSelection(selection.current);
					const current = $getSelection();
					if ($isRangeSelection(current) && !current.isCollapsed()) {
						$toggleLink(address);
					} else {
						const link = $createLinkNode(address);
						link.append($createTextNode(address));
						if ($isRangeSelection(current)) current.insertNodes([link]);
						else $getRoot().selectEnd().insertNodes([link]);
					}
				});
				setUrl(null);
				editor.focus();
			}}
		>
			<input
				aria-label="Link address"
				className="min-h-8 min-w-0 flex-1 border-b border-slate-300 bg-transparent text-sm! text-slate-950 outline-none placeholder:text-slate-500 focus:border-slate-700"
				onChange={(event) => setUrl(event.target.value)}
				placeholder="Paste a link, then press Enter"
				ref={field}
				type="url"
				value={url}
			/>
			<button
				className={`${quietButton} font-medium text-slate-950`}
				disabled={!isPostLink(url.trim())}
				type="submit"
			>
				Add
			</button>
			<button
				className={quietButton}
				onClick={() => {
					setUrl(null);
					editor.focus();
				}}
				type="button"
			>
				Cancel
			</button>
		</form>
	);
};

const LinkIcon = () => (
	<svg
		aria-hidden="true"
		className="size-4"
		fill="none"
		stroke="currentColor"
		strokeLinecap="round"
		strokeWidth="1.6"
		viewBox="0 0 16 16"
	>
		<path d="M6.5 9.5 9.5 6.5M7 4.5l1-1a2.83 2.83 0 0 1 4 4l-1 1M9 11.5l-1 1a2.83 2.83 0 0 1-4-4l1-1" />
	</svg>
);
