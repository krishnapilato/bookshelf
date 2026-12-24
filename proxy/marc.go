package proxy

import (
	"cmp"
	"context"
	"encoding/xml"
	"errors"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"slices"
	"strconv"
	"strings"
)

// marc è un catalogo di biblioteche che risponde in MARC 21, il formato con cui le biblioteche si scambiano le schede:
// gratis e senza chiave. Address è l'indirizzo della ricerca, a cui manca solo l'ISBN.
type marc struct {
	Client  *http.Client
	Label   string
	Address string
}

func (m marc) Name() string { return m.Label }

type marcField struct {
	Tag    string `xml:"tag,attr"`
	Second string `xml:"ind2,attr"`
	Parts  []struct {
		Code string `xml:"code,attr"`
		Text string `xml:",chardata"`
	} `xml:"subfield"`
}

// all sono i valori di un sottocampo, senza la punteggiatura che lo lega al successivo ("Milano :").
func (f marcField) all(code string) []string {
	var out []string
	for _, p := range f.Parts {
		if p.Code == code {
			out = append(out, strings.Trim(marcMarks.Replace(tidy(p.Text)), " /:;,="))
		}
	}
	return out
}

func (f marcField) one(code string) string { return first(f.all(code)) }

var (
	// Ciò che racchiude "Il " in "Il gattopardo", per l'ordine: caratteri invisibili, o << >> nel catalogo svizzero.
	marcMarks = strings.NewReplacer("\u0098", "", "\u009c", "", "\u0088", "", "\u0089", "", "<<", "", ">>", "")
	// "XII, 341 S.", "176 pagine", "435 s.": non "1 streaming" né "2 Schallplatten".
	marcLeaves = regexp.MustCompile(`(?i)(\d+)\]? *(?:p|pp|s|pages?|pagin[ae]|seiten|sidor)\b`)
)

// ByISBN tiene, tra le schede con questo codice, quella che dice di più.
func (m marc) ByISBN(ctx context.Context, isbn string) ([]candidate, error) {
	var books []candidate
	err := get(ctx, m.Client, m.Address+url.QueryEscape(isbn), "application/xml", func(body io.Reader) error {
		records, err := marcRecords(body)
		for _, fields := range records {
			if book := marcBook(fields); slices.Contains(marcCodes(fields), isbn) && book.Title != "" {
				book.ISBN, book.Sources = isbn, []string{m.Label}
				books = append(books, book)
			}
		}
		return err
	})
	if err != nil || len(books) == 0 {
		return nil, err
	}
	return []candidate{slices.MaxFunc(books, func(a, b candidate) int { return cmp.Compare(known(a), known(b)) })}, nil
}

// ByText non cerca: come SBN, questi cataloghi darebbero troppi risultati per le parole di un frontespizio.
func (marc) ByText(context.Context, string) ([]candidate, error) { return nil, nil }

// marcRecords legge le schede dei libri a stampa, qualunque sia la busta in cui ogni catalogo le mette.
func marcRecords(body io.Reader) ([][]marcField, error) {
	var records [][]marcField
	printed := false
	decoder := xml.NewDecoder(body)
	for {
		token, err := decoder.Token()
		if errors.Is(err, io.EOF) {
			return records, nil
		}
		if err != nil {
			return nil, err
		}
		start, ok := token.(xml.StartElement)
		if !ok {
			continue
		}
		switch start.Name.Local {
		case "leader":
			// Ogni scheda comincia da qui; il settimo carattere dice che cos'è: "a" è un testo.
			var leader string
			if err := decoder.DecodeElement(&leader, &start); err != nil {
				return nil, err
			}
			if printed = len(leader) > 6 && leader[6] == 'a'; printed {
				records = append(records, nil)
			}
		case "datafield":
			var field marcField
			if err := decoder.DecodeElement(&field, &start); err != nil {
				return nil, err
			}
			if printed {
				records[len(records)-1] = append(records[len(records)-1], field)
			}
		}
	}
}

func marcCodes(fields []marcField) []string {
	var codes []string
	for _, f := range fields {
		if f.Tag == "020" {
			codes = append(codes, normalizeISBN(f.one("a")))
		}
	}
	return codes
}

func marcBook(fields []marcField) candidate {
	var c candidate
	for _, f := range fields {
		switch f.Tag {
		case "245":
			c.Title = f.one("a")
		case "100", "700":
			// Nel 700 ci sono anche traduttori e curatori: vale solo chi è detto autore. Con $t è un'altra opera.
			if f.Tag == "100" || (slices.Contains(f.all("4"), "aut") && f.one("t") == "") {
				name := f.one("a")
				if last, given, ok := strings.Cut(name, ", "); ok {
					name = given + " " + last
				}
				c.Authors = append(c.Authors, name)
			}
		case "260", "264":
			// Il 264 vale anche per la stampa e il copyright: l'editore è il secondo indicatore 1.
			if (f.Tag == "260" || f.Second == "1") && c.Publisher == "" {
				c.Publisher, c.Year = strings.Trim(f.one("b"), "[]"), leadingYear(f.one("c"))
			}
		case "300":
			if found := marcLeaves.FindStringSubmatch(f.one("a")); found != nil {
				// Una cifra troppo lunga dà zero, cioè "non si sa".
				c.Pages, _ = strconv.Atoi(found[1])
			}
		case "082":
			if s := deweySubject(f.one("a")); s != "" {
				c.Subjects = append(c.Subjects, s)
			}
		case "650", "655":
			// Solo i soggetti in inglese (secondo indicatore 0): negli altri il database non riconosce il genere.
			if f.Second == "0" {
				c.Subjects = append(c.Subjects, strings.Join(append(f.all("a"), f.all("v")...), " "))
			}
		}
	}
	return c
}

// known conta quante cose si sanno di un libro.
func known(c candidate) int {
	n := 0
	for _, yes := range []bool{len(c.Authors) > 0, c.Publisher != "", c.Year != 0, c.Pages != 0, len(c.Subjects) > 0} {
		if yes {
			n++
		}
	}
	return n
}

var (
	// La letteratura è 8, lingua, forma: 823 è narrativa inglese, 851 poesia italiana. 80 è la critica.
	deweyLetters = regexp.MustCompile(`^8[1-9]([013])`)
	deweyForms   = map[string]string{"0": "literature", "1": "poetry", "3": "fiction"}
	// Il primo che combacia: i più precisi stanno sopra.
	deweyClasses = []struct{ prefix, subject string }{
		{"15", "psychology"}, {"1", "philosophy"}, {"2", "religion"}, {"33", "economics"}, {"398", "folklore"},
		{"56", "natural history"}, {"57", "natural history"}, {"58", "natural history"}, {"59", "natural history"},
		{"5", "science"}, {"641", "cooking"}, {"65", "business"}, {"91", "travel"}, {"92", "biography"}, {"9", "history"},
	}
)

// deweySubject dà alla classe Dewey, un numero uguale in ogni lingua, la parola da cui il database ricava il genere.
func deweySubject(class string) string {
	if form := deweyLetters.FindStringSubmatch(class); form != nil {
		return deweyForms[form[1]]
	}
	for _, d := range deweyClasses {
		if strings.HasPrefix(class, d.prefix) {
			return d.subject
		}
	}
	return ""
}
