/** In the mock catalog every book has only one genre, or no one: here it takes the true form. */
export function withGenres({ genre, ...book }: { genre: string | null }): object {
	return { ...book, genres: genre ? [genre] : [] };
}
