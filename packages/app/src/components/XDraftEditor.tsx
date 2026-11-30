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
import { Button } from "#/components/primitives/button";
import { isPostLink } from "#/components/x-draft-text";

export const XDraftEditor = ({
	initialContent,
	number,
	autoFocus,
	onChange,
	actions,
}: {
	initialContent: string | null;
	number: number;
	autoFocus: boolean;
	onChange: (content: string) => void;
	actions: ReactNode;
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
							className="min-h-12 rounded wrap-anywhere outline-none focus-visible:ring-2 focus-visible:ring-slate-500"
							spellCheck
						/>
					}
					placeholder={
						<p className="pointer-events-none absolute inset-0 text-stone-600 dark:text-stone-400">
							What do you want to say?
						</p>
					}
					ErrorBoundary={LexicalErrorBoundary}
				/>
			</div>
			<div className="flex flex-wrap items-start gap-2">
				{actions}
				<XDraftLink />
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
			<Button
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
				Add link
			</Button>
		);

	return (
		<form
			className="flex w-full flex-wrap items-center gap-2"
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
				className="min-h-9 min-w-0 flex-1 rounded-md border border-stone-300 px-2 dark:border-stone-600"
				onChange={(event) => setUrl(event.target.value)}
				placeholder="https://example.com"
				ref={field}
				type="url"
				value={url}
			/>
			<Button disabled={!isPostLink(url.trim())} type="submit">
				Add
			</Button>
			<Button
				onClick={() => {
					setUrl(null);
					editor.focus();
				}}
				type="button"
			>
				Cancel
			</Button>
		</form>
	);
};
