import { z } from "zod";

const imageName = z
	.string()
	.regex(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.(png|jpg|webp|gif)$/);

export const chapterMarketing = z
	.strictObject({
		title: z.string().max(300),
		subtitle: z.string().max(500),
		description: z.string().max(5000),
		tags: z.array(z.string().trim().min(1).max(100)).max(50),
		status: z.enum(["draft", "ready", "published"]),
		links: z.array(z.string().trim().max(2048).pipe(z.httpUrl())).max(30),
		images: z
			.array(z.object({ name: imageName, alt: z.string().max(2000) }))
			.max(50),
		cover: imageName.nullable(),
		copy: z
			.array(
				z.object({
					label: z.string().trim().min(1, "Give each draft a name.").max(150),
					text: z.string().max(50000),
				}),
			)
			.max(50),
	})
	.refine(
		(data) =>
			!data.cover || data.images.some((image) => image.name === data.cover),
		"Select a cover from this chapter’s images.",
	)
	.refine(
		(data) =>
			new Set(data.images.map((image) => image.name)).size ===
			data.images.length,
		"Each image can appear only once.",
	);

export type ChapterMarketing = z.infer<typeof chapterMarketing>;

export const emptyChapterMarketing: ChapterMarketing = {
	title: "",
	subtitle: "",
	description: "",
	tags: [],
	status: "draft",
	links: [],
	images: [],
	cover: null,
	copy: [],
};
