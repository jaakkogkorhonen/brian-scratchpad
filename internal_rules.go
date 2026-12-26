package main

import "strings"

// classifyWork makes a conservative, title-only classification for internal
// time entries. It deliberately avoids identifying customers or inferring a
// customer project from a generic technical subject.
func classifyWork(title string) (purpose, project, task, reason string) {
	// Finnish titles in this workflow are commonly unaccented in exports.
	s := strings.ToLower(strings.TrimSpace(title))
	s = strings.NewReplacer("ä", "a", "å", "a", "ö", "o").Replace(s)
	has := func(words ...string) bool {
		for _, w := range words {
			if strings.Contains(s, w) {
				return true
			}
		}
		return false
	}

	// Clear customer delivery signals take precedence over broad technical
	// topics. Customer-specific learning remains learning when explicitly named.
	if has("koulutus", "training", "osaamisen kehitt", "osaamisen", "learning and development", "skill development", "devops-kaytanto", "appops-kaytanto", "toteutusvaihtoehto", "uhkien mallintamisen", "projektikaytantojen sparraus") {
		return "learning", "INT - Gapps Internal hours", "Learning & development work", "Otsikko kuvaa koulutusta, osaamisen kehittämistä tai sisäisten käytäntöjen oppimista."
	}

	// Readiness alone is ambiguous: an explicit internal sales preparation cue
	// is needed before assigning a presales project.
	if has("esimyynti", "pre-sales", "presales", "cep- ja secops", "pienkehitysehdot", "tyopajan agendan") {
		return "presales", "INT - Pre-sales", "", "Otsikko viittaa myynnin valmisteluun tai myyntityöpajan valmisteluun."
	}

	if has("webinaari", "webinar", "kumppanitiimille varattu esitys", "kumppanitiimin esitys", "partner presentation") {
		return "marketing", "Growth Internal Work (5719)", "", "Otsikko kuvaa kumppaniviestintää tai webinaarin suunnittelua."
	}

	if has("palvelun yllapito", "paivitysten hallin", "kustannusoptimoin", "tietoturvaraport", "managed service", "service maintenance", "cloud cost optimization") {
		return "managed", "INT - Managed services", "", "Otsikko kuvaa palvelun ylläpitoa tai hallittua palvelutyötä."
	}

	if has("tiimin paivitt", "daily team", "tiimin yhteensovitus", "tiimin koordinointi", "resursointi", "cloud and security team", "pilvi- ja tietoturvatiimin", "tiimin ratkaisujen", "tiimin tyoskentelyn", "tyojon", "julkaisun katselmointi") {
		return "internal", "Delivery Internal Work (5720)", "", "Otsikko kuvaa tiimin koordinointia, yhteistä suunnittelua tai sisäistä priorisointia."
	}

	return "unknown", "", "", "Otsikko ei yksin osoita sisäistä tarkoitusta tai yksiselitteistä kohdetta."
}
