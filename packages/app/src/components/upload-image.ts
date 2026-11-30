/** Uploads an image to the app's image store and returns its URL. */
export const uploadImage = async (file: File) => {
	const form = new FormData();
	form.set("image", file);
	const response = await fetch("/api/writing-images", {
		method: "POST",
		body: form,
	});
	const body: { url?: string; error?: string } = await response.json();
	if (!response.ok || !body.url)
		throw new Error(body.error ?? "Upload failed.");
	return body.url;
};
