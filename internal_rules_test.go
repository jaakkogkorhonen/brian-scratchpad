package main

import "testing"

func TestClassifyWork(t *testing.T) {
	tests := []struct {
		name, title, purpose, project, task string
	}{
		{"team coordination", "Tiimin päivittäinen koordinointi ja resursointi", "internal", "Delivery Internal Work (5720)", ""},
		{"team decisions", "Tiimin ratkaisujen suunnittelu", "internal", "Delivery Internal Work (5720)", ""},
		{"cloud security team", "Pilvi- ja tietoturvatiimin teknisten kysymysten käsittely", "internal", "Delivery Internal Work (5720)", ""},
		{"learning", "Google Cloud -osaamisen kehittäminen", "learning", "INT - Gapps Internal hours", "Learning & development work"},
		{"customer topic training", "Asiakasprojektin johtamisen koulutus", "learning", "INT - Gapps Internal hours", "Learning & development work"},
		{"project practice coaching", "Asiakasprojektin johtamisen ja projektikäytäntöjen sparraus", "learning", "INT - Gapps Internal hours", "Learning & development work"},
		{"threat modeling review", "Uhkien mallintamisen yhteiskatselmus", "learning", "INT - Gapps Internal hours", "Learning & development work"},
		{"presales preparation", "CEP- ja SecOps-työpajan agendan valmistelu", "presales", "INT - Pre-sales", ""},
		{"generic readiness is ambiguous", "Toteutusvalmiuden arviointi", "unknown", "", ""},
		{"marketing", "Kumppanitiimille varatun webinaarin suunnittelu", "marketing", "Growth Internal Work (5719)", ""},
		{"partner presentation", "Partner presentation for internal team", "marketing", "Growth Internal Work (5719)", ""},
		{"managed services", "Tietoturvaraporttien hallinta palvelun ylläpidossa", "managed", "INT - Managed services", ""},
		{"technical customer work is ambiguous", "BigQuery-tietoturvan toteutus", "unknown", "", ""},
		{"generic development is ambiguous", "Development planning", "unknown", "", ""},
		{"empty", "", "unknown", "", ""},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			purpose, project, task, _ := classifyWork(tt.title)
			if purpose != tt.purpose || project != tt.project || task != tt.task {
				t.Fatalf("classifyWork(%q) = (%q, %q, %q), want (%q, %q, %q)", tt.title, purpose, project, task, tt.purpose, tt.project, tt.task)
			}
		})
	}
}

func TestFinnishManagedReviewForms(t *testing.T) {
	for _, title := range []string{"Päivitysten hallinnan arviointi", "Kustannusoptimoinnin suunnittelu", "Kustannusoptimointi", "Päivitysten hallinta"} {
		if p, _, _, _ := classifyWork(title); p != "managed" {
			t.Fatal(title, p)
		}
	}
}
