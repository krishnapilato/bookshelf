/**
 * A failure that does not stop the page (no WebGL, a model that does not come): who reads the simple version,
 * who maintains finds in the console where it happened and why. Unique point of the site that writes in the
 * console.
 */
export function report(where: string, error: unknown): void {
	console.warn(`[bookshelf] ${where}:`, error);
}
