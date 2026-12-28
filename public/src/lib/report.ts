/**
 * Log recoverable failures, such as a missing model or unavailable WebGL.
 */
export function report(where: string, error: unknown): void {
	console.warn(`[bookshelf] ${where}:`, error);
}
