/**
 * I libri sul tavolo visti dall'alto, gli stessi dell'app (ui/welcome/BooksFromAbove.kt), in un disegno largo 400:
 * tela (il posto in `CLOTHS`), stampa, titolo, autore, centro x e y, gradi, larghezza e altezza.
 */
export type Print = 'frame' | 'label' | 'band';

export const TABLE_BOOKS: readonly (readonly [
	number,
	Print,
	string,
	string,
	number,
	number,
	number,
	number,
	number
])[] = [
	[4, 'frame', 'Moby Dick', 'Melville', 372, -14, -14, 116, 168],
	[2, 'frame', 'Cuore', 'De Amicis', 32, -22, 11, 116, 168],
	[6, 'band', 'Pinocchio', 'Collodi', 206, 18, 81, 116, 168],
	[0, 'label', 'Odissea', 'Omero', 14, 352, -36, 116, 168],
	[1, 'frame', 'Walden', 'Thoreau', 398, 408, 31, 116, 168],
	[5, 'band', 'Dracula', 'Stoker', 212, 452, 68, 116, 168],
	[2, 'band', 'Candido', 'Voltaire', 20, 620, -17, 116, 168],
	[9, 'frame', 'Faust', 'Goethe', 388, 640, 22, 116, 168],
	[1, 'frame', 'Persuasione', 'Austen', 200, 640, -78, 116, 168],
	[8, 'label', 'Decameron', 'Boccaccio', 16, 860, 33, 116, 168],
	[6, 'frame', 'Germinal', 'Zola', 392, 900, -28, 116, 168],
	[4, 'band', 'Iliade', 'Omero', 210, 930, 12, 116, 168],
	[0, 'frame', 'I promessi sposi', 'Manzoni', 108, 108, -13, 124, 176],
	[9, 'frame', 'Jane Eyre', 'Brontë', 300, 128, 16, 120, 172],
	[8, 'band', 'Il piacere', 'D’Annunzio', 36, 214, 27, 104, 152],
	[2, 'label', 'Middlemarch', 'Eliot', 384, 262, -19, 112, 164],
	[3, 'frame', 'I Malavoglia', 'Verga', 118, 350, 14, 118, 170],
	[1, 'label', 'La divina commedia', 'Dante', 288, 350, -9, 126, 180],
	[6, 'frame', 'Orlando furioso', 'Ariosto', 198, 226, -31, 112, 160],
	[7, 'frame', 'Emma', 'Austen', 70, 492, -12, 116, 168],
	[3, 'label', 'Don Chisciotte', 'Cervantes', 330, 520, 17, 122, 176],
	[5, 'frame', 'Frankenstein', 'Shelley', 122, 740, 24, 120, 172],
	[0, 'band', 'Zanna Bianca', 'London', 300, 760, -15, 118, 170],
	[8, 'frame', 'Il fu Mattia Pascal', 'Pirandello', 204, 596, 9, 118, 168],
	[3, 'frame', 'Amleto', 'Shakespeare', 96, 960, -21, 116, 168],
	[7, 'label', 'Le Operette morali', 'Leopardi', 306, 960, 26, 122, 174]
];
