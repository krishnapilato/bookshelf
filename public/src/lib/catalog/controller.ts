import { hasCriteria, type Criteria } from './criteria.ts';
import type { Book, SearchPage } from './types.ts';

type ReadPage = (criteria: Criteria, offset: number) => Promise<SearchPage>;

/** Una sessione per ricerca. L'offset conta le righe lette, anche se il link ha anticipato un libro. */
export class CatalogController {
	private pending = false;
	private offset: number;
	private readonly known: Set<string>;
	private total: number | null;

	constructor(
		private readonly criteria: Criteria,
		initial: readonly Book[],
		total: number | null,
		private readonly read: ReadPage,
		offset = initial.length
	) {
		this.offset = offset;
		this.total = total;
		this.known = new Set(initial.map((book) => book.id));
	}

	async more(): Promise<Book[]> {
		if (this.pending || this.total === null || this.offset >= this.total || !hasCriteria(this.criteria))
			return [];
		this.pending = true;
		try {
			const { books, total } = await this.read(this.criteria, this.offset);
			this.total = books.length ? total : this.offset;
			this.offset += books.length;
			return books.filter((book) => {
				if (this.known.has(book.id)) return false;
				this.known.add(book.id);
				return true;
			});
		} finally {
			this.pending = false;
		}
	}
}
