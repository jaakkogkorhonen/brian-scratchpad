package main

import (
	"strings"
	"testing"
)

func TestPriorMappingNeedsExplicitLinkAndOpenTask(t *testing.T) {
	text := "ABC · Laitteiston tarkistus\nOdoo-projekti ____   Tehtävä ____   Toteutuneet minuutit ____\n" + evidencePrefix + "Alpha Beta Cloud · Laitteiston tarkistus → S01234 (projekti 11), Tarkistus (42)."
	ps := []odooProject{{ID: 11, Name: "S01234", Customer: odooRef{ID: 1, Name: "Alpha Beta Cloud Oy"}, Tasks: []odooTask{{ID: 42, Name: "Tarkistus", Project: odooRef{ID: 11}}}}}
	if got := priorQueries(text); len(got) != 1 || got[0] != "S01234" {
		t.Fatal(got)
	}
	got, n := matchEvidence(text, ps)
	if n != 1 || !strings.Contains(got, "tehtävä Tarkistus [42]") {
		t.Fatal(got)
	}
	for _, s := range []string{"Jos aihe on avoin.", "Jätä auki.", "Tarkistus tai toteutus."} {
		if _, n := matchEvidence(text+" "+s, ps); n != 0 {
			t.Fatal(s)
		}
	}
	for _, part := range []string{"S01234", "projekti 11", "(42)", "ABC ·", "Alpha Beta Cloud", "____"} {
		if _, n := matchEvidence(strings.Replace(text, part, "X", 1), ps); n != 0 {
			t.Fatal(part)
		}
	}
	ps[0].Tasks[0].Closed = true
	if _, n := matchEvidence(text, ps); n != 0 {
		t.Fatal("closed task")
	}
}
