package proxy

import (
	"net/http"
	"net/http/httptest"
	"slices"
	"testing"
)

// Le forme vere del catalogo: ristampe con lo stesso ISBN, un anno e un autore sbagliati, un'altra edizione e un film.
const sbnFound = `{"briefRecords":[
 {"codiceIdentificativo":"IT\\ICCU\\A\\1","isbn":"978-88-04-66829-9","tipo":"Testo a stampa","titolo":"T","autorePrincipale":"Levi, Primo <1919-1987>","pubblicazione":"Milano : Mondadori, 2019"},
 {"codiceIdentificativo":"IT\\ICCU\\A\\2","isbn":"978-88-04-66829-9","tipo":"Testo a stampa","titolo":"Se questo / P. L.","autorePrincipale":"Levi, Primo <1919-1987>","pubblicazione":"Torino : Einaudi, 2016"},
 {"codiceIdentificativo":"IT\\ICCU\\A\\3","isbn":"978-88-04-66829-9","tipo":"Testo a stampa","titolo":"T","autorePrincipale":"Levi, Primo <1919-1987>","pubblicazione":"Milano : Mondadori, 1914"},
 {"codiceIdentificativo":"IT\\ICCU\\A\\6","isbn":"978-88-04-66829-9","tipo":"Testo a stampa","titolo":"T","autorePrincipale":"Primo, Levi","pubblicazione":"Milano : Mondadori, 2017"},
 {"codiceIdentificativo":"IT\\ICCU\\A\\4","isbn":"0-306-40615-2","tipo":"Testo a stampa","titolo":"Altro","pubblicazione":"Roma : X, 2017"},
 {"codiceIdentificativo":"IT\\ICCU\\A\\5","isbn":"978-88-04-66829-9","tipo":"Documento da proiettare o video","titolo":"Film","pubblicazione":"Roma : X, 2018"}]}`

func sbnServer(t *testing.T, full string) sbn {
	t.Helper()
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/opacmobilegw/search.json" {
			_, _ = w.Write([]byte(sbnFound))
			return
		}
		if full == "" || r.URL.Query().Get("bid") != `IT\ICCU\A\2` {
			w.WriteHeader(http.StatusInternalServerError)
			return
		}
		_, _ = w.Write([]byte(full))
	}))
	t.Cleanup(server.Close)
	return sbn{Client: server.Client(), Base: server.URL}
}

func TestSBNReadsTheMedianEdition(t *testing.T) {
	src := sbnServer(t, `{"titolo":"\u00881: \u0089L'\u0089uomo : romanzo / Primo Levi ; a cura di C. Segre",
		"nomi":["[Autore]  Levi, Primo <1919-1987>","[Autore]  Droste, Annette : von","[Autore della postfazione, colophon, ecc.]  Segre, Cesare"],
		"pubblicazione":"Torino : Einaudi ; Roma : Altri, \\2016!","descrizioneFisica":"XII, 219 p. ; 21 cm",
		"classificazioneDewey":"853.914 (23.) NARRATIVA ITALIANA"}`)
	got, err := src.ByISBN(t.Context(), "9788804668299")
	if err != nil || len(got) != 1 {
		t.Fatalf("voglio un libro, ho %+v, %v", got, err)
	}
	c := clean(got[0])
	if c.Title != "L'uomo" || !slices.Equal(c.Authors, []string{"Primo Levi", "Annette von Droste"}) || c.Publisher != "Einaudi" ||
		c.Year != 2016 || c.Pages != 219 || !slices.Equal(c.Subjects, []string{"narrativa italiana"}) {
		t.Errorf("scheda letta male: %+v", c)
	}
}

func TestSBNKeepsTheBookWithoutItsFullCard(t *testing.T) {
	got, err := sbnServer(t, "").ByISBN(t.Context(), "9788804668299")
	if err != nil || len(got) != 1 {
		t.Fatalf("voglio un libro, ho %+v, %v", got, err)
	}
	c := clean(got[0])
	if c.Title != "Se questo" || c.Year != 2016 || !slices.Equal(c.Authors, []string{"Primo Levi"}) || len(c.Subjects) != 0 {
		t.Errorf("scheda breve letta male: %+v", c)
	}
}

func TestSBNPublisherAndYear(t *testing.T) {
	cases := map[string]struct {
		publisher string
		year      int
	}{
		"Milano : Bompiani, [2014]":       {"Bompiani", 2014},
		"Milano : Sonzogno, stampa 1949":  {"Sonzogno", 1949},
		"Roma : Edizioni 1900, [193.]":    {"Edizioni 1900", 0},
		"[S.l.] : [Tipografia Rossi], 88": {"Tipografia Rossi", 0},
		"Milano, 1980":                    {"", 1980},
		"":                                {"", 0},
	}
	for in, want := range cases {
		if publisher, year := sbnPublisher(in), sbnYear(in); publisher != want.publisher || year != want.year {
			t.Errorf("%q = %q %d, voglio %q %d", in, publisher, year, want.publisher, want.year)
		}
	}
}

func TestSameForgivesTheFormNotTheBook(t *testing.T) {
	cases := []struct {
		a, b string
		want bool
	}{
		{"Il signore degli anelli", "Il Signore degli Anelli. Trilogia", true},
		{"J.R.R. Tolkien", "J. R. R. Tolkien", true},
		{"JRR Tolkien", "Tolkien", true},
		{"Perché no", "perche no", true},
		{"Un libro", "Un altro titolo", false},
		{"Mario Rossi", "Mario Bianchi", false},
		{"V.", "V", true},
		{"V.", "Il nome della rosa", false},
	}
	for _, c := range cases {
		if same(c.a, c.b) != c.want || same(c.b, c.a) != c.want {
			t.Errorf("same(%q, %q) deve essere %v", c.a, c.b, c.want)
		}
	}
}

func TestSBNTriesTheTenDigitsOfAnOldBook(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("isbn") == "8806114395" {
			_, _ = w.Write([]byte(`{"briefRecords":[{"codiceIdentificativo":"A","isbn":"88-06-11439-5","tipo":"Testo a stampa","titolo":"Vecchio"}]}`))
			return
		}
		_, _ = w.Write([]byte(`{"briefRecords":[]}`))
	}))
	defer server.Close()
	got, err := sbn{Client: server.Client(), Base: server.URL}.ByISBN(t.Context(), "9788806114398")
	if err != nil || len(got) != 1 || got[0].Title != "Vecchio" || got[0].ISBN != "9788806114398" {
		t.Errorf("voglio il libro con le dieci cifre, ho %+v, %v", got, err)
	}
	if code := isbn10("9788807810282"); code != "880781028X" {
		t.Errorf("la cifra di controllo può essere X, ho %q", code)
	}
	if code := isbn10("9791220100007"); code != "" {
		t.Errorf("un 979 non ha dieci cifre, ho %q", code)
	}
}
