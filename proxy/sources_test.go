package proxy

import (
	"context"
	"errors"
	"strings"
	"testing"
	"testing/synctest"
	"time"
)

// timedSource risponde dopo un po', con un libro, con niente o con un errore.
type timedSource struct {
	name  string
	after time.Duration
	book  *candidate
	err   error
}

func (f timedSource) Name() string { return f.name }

func (f timedSource) ByISBN(ctx context.Context, _ string) ([]candidate, error) {
	select {
	case <-ctx.Done():
		return nil, ctx.Err()
	case <-time.After(f.after):
	}
	if f.book == nil {
		return nil, f.err
	}
	book := *f.book
	book.Sources = []string{f.name}
	return []candidate{book}, f.err
}

func (timedSource) ByText(context.Context, string) ([]candidate, error) { return nil, nil }

func TestLookupISBNAsksTheOthersOnlyForWhatIsMissing(t *testing.T) {
	// Anni prima del 2000: è lì che parte il tempo simulato di synctest, e un anno futuro verrebbe scartato.
	const isbn, ms = "9788804668299", time.Millisecond
	whole := &candidate{ISBN: isbn, Title: "Il libro", Authors: []string{"Anna Rossi"}, Publisher: "Einaudi", Year: 1996, Pages: 219, Subjects: []string{"narrativa"}}
	noPages := &candidate{ISBN: isbn, Title: "Il libro", Authors: []string{"Anna Rossi"}, Publisher: "Bompiani", Year: 1994, Subjects: []string{"narrativa"}}
	noSubject := &candidate{ISBN: isbn, Title: "Il libro", Authors: []string{"Anna Rossi"}, Publisher: "Bompiani", Year: 1994, Pages: 100}
	otherEdition := &candidate{ISBN: "9780306406157", Title: "Il libro", Authors: []string{"Anna Rossi"}, Publisher: "Altri", Year: 1999, Pages: 9, Subjects: []string{"x"}}
	broken := errors.New("guasta")
	const never = time.Hour

	cases := map[string]struct {
		first, second, third timedSource
		took                 time.Duration
		from, publisher      string
		settled              bool
	}{
		"la prima sa tutto":                  {timedSource{after: 200 * ms, book: whole}, timedSource{book: whole}, timedSource{book: whole}, 200 * ms, "1", "Einaudi", true},
		"mancano le pagine":                  {timedSource{after: 200 * ms, book: noPages}, timedSource{after: 300 * ms, book: whole}, timedSource{after: never}, 500 * ms, "1,2", "Bompiani", true},
		"manca l'argomento":                  {timedSource{after: 200 * ms, book: noSubject}, timedSource{after: never}, timedSource{after: 100 * ms, book: whole}, 300 * ms, "1,3", "Bompiani", true},
		"si completano in tre":               {timedSource{book: noPages}, timedSource{after: 100 * ms, book: noPages}, timedSource{after: 200 * ms, book: noSubject}, 200 * ms, "1,2,3", "Bompiani", true},
		"la prima non lo conosce":            {timedSource{after: 100 * ms}, timedSource{after: 100 * ms, book: whole}, timedSource{after: never}, 200 * ms, "2", "Einaudi", true},
		"la prima è guasta":                  {timedSource{err: broken}, timedSource{after: 100 * ms, book: whole}, timedSource{after: never}, 100 * ms, "2", "Einaudi", true},
		"la prima è lenta":                   {timedSource{after: 3 * time.Second, book: whole}, timedSource{after: 500 * ms, book: whole}, timedSource{after: never}, 1500 * ms, "2", "Einaudi", true},
		"la prima è lenta, ma l'unica":       {timedSource{after: 3 * time.Second, book: whole}, timedSource{}, timedSource{}, 3 * time.Second, "1", "Einaudi", true},
		"nessuno sa le pagine":               {timedSource{book: noPages}, timedSource{after: 100 * ms, book: noPages}, timedSource{}, 100 * ms, "1,2", "Bompiani", true},
		"incompleto con una fonte guasta":    {timedSource{book: noPages}, timedSource{err: broken}, timedSource{after: 100 * ms}, 100 * ms, "1", "Bompiani", false},
		"incompleto e le altre non arrivano": {timedSource{book: noPages}, timedSource{after: never}, timedSource{after: never}, sourceTimeout, "1", "Bompiani", false},
		"un'altra edizione non conta":        {timedSource{book: otherEdition}, timedSource{after: 100 * ms, book: whole}, timedSource{after: never}, 100 * ms, "2", "Einaudi", true},
		"nessuno lo conosce":                 {timedSource{}, timedSource{}, timedSource{}, 0, "", "", true},
		"tutte guaste":                       {timedSource{err: broken}, timedSource{err: broken}, timedSource{err: broken}, 0, "", "", false},
		"nessuna arriva":                     {timedSource{after: never}, timedSource{after: never}, timedSource{after: never}, stepPatience + sourceTimeout, "", "", false},
	}
	for name, c := range cases {
		t.Run(name, func(t *testing.T) {
			synctest.Test(t, func(t *testing.T) {
				c.first.name, c.second.name, c.third.name = "1", "2", "3"
				start := time.Now()
				found, settled := lookupISBN(t.Context(), [][]source{{c.first}, {c.second, c.third}}, isbn)
				if took := time.Since(start); took != c.took {
					t.Errorf("tempo %v, voglio %v", took, c.took)
				}
				if settled != c.settled {
					t.Errorf("definitivo %v, voglio %v", settled, c.settled)
				}
				var from, publisher string
				if len(found) > 0 {
					from, publisher = strings.Join(found[0].Sources, ","), found[0].Publisher
				}
				if len(found) > 1 || from != c.from || publisher != c.publisher {
					t.Errorf("trovato %+v, voglio le fonti %q e l'editore %q", found, c.from, c.publisher)
				}
			})
		})
	}
	if found, _ := lookupISBN(t.Context(), nil, isbn); len(found) != 0 {
		t.Errorf("senza fonti non c'è nessun libro: %+v", found)
	}
}

// Open Library mescola le edizioni: anche se è la più svelta, vale solo per ciò che i cataloghi non sanno.
func TestLookupISBNTrustsTheLibrariesFirst(t *testing.T) {
	const isbn = "9783423130851"
	right := &candidate{ISBN: isbn, Title: "Il libro", Authors: []string{"Anna Rossi"}, Publisher: "dtv", Year: 1996, Pages: 614}
	wrong := &candidate{ISBN: isbn, Title: "Il libro", Authors: []string{"Anna Rossi"}, Publisher: "Chicago", Year: 1990, Pages: 580, Subjects: []string{"biography"}}
	for name, c := range map[string]struct {
		library   timedSource
		took      time.Duration
		publisher string
	}{
		"il catalogo risponde":     {timedSource{after: 600 * time.Millisecond, book: right}, 600 * time.Millisecond, "dtv"},
		"il catalogo non risponde": {timedSource{after: time.Hour}, stepPatience, "Chicago"},
	} {
		t.Run(name, func(t *testing.T) {
			synctest.Test(t, func(t *testing.T) {
				start := time.Now()
				found, settled := lookupISBN(t.Context(), [][]source{{timedSource{}}, {c.library}, {timedSource{book: wrong}}}, isbn)
				if len(found) != 1 || found[0].Publisher != c.publisher || !settled || len(found[0].Subjects) != 1 {
					t.Errorf("ho %+v, %v", found, settled)
				}
				if took := time.Since(start); took != c.took {
					t.Errorf("ci ha messo %v, voglio %v", took, c.took)
				}
			})
		})
	}
}
