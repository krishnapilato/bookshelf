package proxy

import (
	"net/http"
	"net/http/httptest"
	"slices"
	"testing"
)

// Le forme vere dei tre cataloghi: buste e prefissi diversi, una scheda povera, un film e un altro libro.
const marcFound = `<?xml version="1.0"?><r:searchRetrieveResponse xmlns:r="x"><r:records>
<r:record><r:recordData><record xmlns="http://www.loc.gov/MARC21/slim"><leader>00870nam a2200265 c 4500</leader>
 <datafield tag="020" ind1=" " ind2=" "><subfield code="a">0141439513</subfield></datafield>
 <datafield tag="245" ind1="0" ind2="0"><subfield code="a">Scheda povera</subfield></datafield></record></r:recordData></r:record>
<r:record><r:recordData><m:record xmlns:m="http://www.loc.gov/MARC21/slim"><m:leader>     cam a       7a 4500</m:leader>
 <m:datafield tag="020" ind1=" " ind2=" "><m:subfield code="a">978-0-14-143951-8</m:subfield><m:subfield code="q">hft.</m:subfield></m:datafield>
 <m:datafield tag="082" ind1="0" ind2="0"><m:subfield code="a">823/.7</m:subfield></m:datafield>
 <m:datafield tag="100" ind1="1" ind2=" "><m:subfield code="a">Austen, Jane,</m:subfield><m:subfield code="4">aut</m:subfield></m:datafield>
 <m:datafield tag="245" ind1="1" ind2="0"><m:subfield code="a">&lt;&lt;The&gt;&gt; Pride /</m:subfield><m:subfield code="c">Jane Austen</m:subfield></m:datafield>
 <m:datafield tag="264" ind1=" " ind2="4"><m:subfield code="b">Copyright</m:subfield><m:subfield code="c">1999</m:subfield></m:datafield>
 <m:datafield tag="264" ind1=" " ind2="1"><m:subfield code="a">London :</m:subfield><m:subfield code="b">Penguin Books,</m:subfield><m:subfield code="c">[2003]</m:subfield></m:datafield>
 <m:datafield tag="300" ind1=" " ind2=" "><m:subfield code="a">xlii, 435 s. :</m:subfield></m:datafield>
 <m:datafield tag="650" ind1=" " ind2="0"><m:subfield code="a">Sisters</m:subfield><m:subfield code="v">Fiction</m:subfield></m:datafield>
 <m:datafield tag="655" ind1=" " ind2="7"><m:subfield code="a">Skönlitteratur</m:subfield></m:datafield>
 <m:datafield tag="700" ind1="1" ind2=" "><m:subfield code="a">Jones, Vivien</m:subfield><m:subfield code="4">edt</m:subfield></m:datafield></m:record></r:recordData></r:record>
<r:record><r:recordData><record><leader>00870ngm a2200265 c 4500</leader>
 <datafield tag="020"><subfield code="a">9780141439518</subfield></datafield><datafield tag="245"><subfield code="a">Film</subfield></datafield></record></r:recordData></r:record>
<r:record><r:recordData><record><leader>00870nam a2200265 c 4500</leader>
 <datafield tag="020"><subfield code="a">9780306406157</subfield></datafield><datafield tag="245"><subfield code="a">Altro</subfield></datafield></record></r:recordData></r:record>
</r:records></r:searchRetrieveResponse>`

func marcServer(t *testing.T, body string) marc {
	t.Helper()
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte(body))
	}))
	t.Cleanup(server.Close)
	return marc{Client: server.Client(), Label: "Prova", Address: server.URL + "/?isbn="}
}

func TestMARCKeepsTheRichestRecord(t *testing.T) {
	got, err := marcServer(t, marcFound).ByISBN(t.Context(), "9780141439518")
	if err != nil || len(got) != 1 {
		t.Fatalf("voglio un libro, ho %+v, %v", got, err)
	}
	c := clean(got[0])
	if c.Title != "The Pride" || !slices.Equal(c.Authors, []string{"Jane Austen"}) || c.Publisher != "Penguin Books" ||
		c.Year != 2003 || c.Pages != 435 || !slices.Equal(c.Subjects, []string{"fiction", "Sisters Fiction"}) {
		t.Errorf("scheda letta male: %+v", c)
	}
}

func TestMARCWithoutTheBook(t *testing.T) {
	if got, err := marcServer(t, marcFound).ByISBN(t.Context(), "9788804668299"); err != nil || len(got) != 0 {
		t.Errorf("un altro libro non conta: %+v, %v", got, err)
	}
	if _, err := marcServer(t, "<html><p>manutenzione").ByISBN(t.Context(), "9788804668299"); err == nil {
		t.Error("una risposta rotta è una fonte guasta, non un libro sconosciuto")
	}
}

func TestDeweySubject(t *testing.T) {
	for class, want := range map[string]string{
		"823/.7": "fiction", "851": "poetry", "830": "literature", "809": "", "852": "", "641.5": "cooking", "640": "",
		"155.4": "psychology", "170": "philosophy", "598": "natural history", "530": "science", "914.5": "travel", "945": "history", "": "",
	} {
		if got := deweySubject(class); got != want {
			t.Errorf("%q = %q, voglio %q", class, got, want)
		}
	}
}
