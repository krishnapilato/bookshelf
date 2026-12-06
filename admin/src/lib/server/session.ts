/** Chi sta usando il gestionale. */
export interface Staff {
	name: string;
	initials: string;
	/** L'email con cui è entrato: in cima al menu del profilo, come negli account Google. */
	email: string | null;
	/** Falso nella prova locale con il catalogo finto: non c'è da dove uscire. */
	signedIn: boolean;
}

function initialsOf(name: string): string {
	return name
		.split(/\s+/)
		.map((word) => word.charAt(0).toUpperCase())
		.join('')
		.slice(0, 2);
}

export function staffMember(name: string, email: string | null = null): Staff {
	return { name, initials: initialsOf(name), email, signedIn: true };
}

/** La prova locale, senza Supabase: nessuno è entrato davvero. */
export function demoStaff(): Staff {
	return { ...staffMember('Prova locale'), signedIn: false };
}
