import { $isLinkNode, LinkNode } from "@lexical/link";
import {
	$getRoot,
	$isElementNode,
	createEditor,
	type LexicalNode,
} from "lexical";

export const isPostLink = (url: string) =>
	/^https?:\/\//i.test(url) && URL.canParse(url);

const nodeText = (node: LexicalNode): string => {
	if ($isLinkNode(node)) {
		const label = node.getTextContent();
		const url = node.getURL();
		return label === url || !isPostLink(url) ? label : `${label} (${url})`;
	}
	if ($isElementNode(node)) return node.getChildren().map(nodeText).join("");
	return node.getTextContent();
};

export const POST_LIMIT = 280;

/** Length as X counts it, roughly: every link costs 23 characters. */
export const postLength = (text: string) =>
	[...text.replace(/https?:\/\/[^\s)]+/gi, "x".repeat(23))].length;

export const $postText = () =>
	$getRoot().getChildren().map(nodeText).join("\n").trim();

export const readPostText = (content: string | null) => {
	if (content === null) return "";
	const editor = createEditor({
		nodes: [LinkNode],
		onError: (error) => {
			throw error;
		},
	});
	return editor.parseEditorState(content).read($postText);
};
