# Asiakastiedon korjaaminen

Tarkistuksen tallennettu vertailu näkyy Kirjauksissa ja avautuu omassa editorissaan.

Tila. Ehdotus. Pääpolku.

## Käyttö ilman Briania

Kirjoita yritys, maa, lähde ja muutosehdotus. Vertailun luonnos säilyy SQLitessä. Käyttäjä tarkistaa ja tekee mahdollisen muutoksen lähdejärjestelmässä. Brian-haku ja suora julkaisu ovat tavoitetilaa.

## Toimija

Asiakastietoa ylläpitävä työntekijä. Haun rajat määräävät [luvitusmatriisi][matriisi] ja [luvitusmalli][luvitus].

## Tilanne

Työntekijä huomaa asiakastiedon poikkeavan vahvistetusta lähteestä.

## Tavoite

Kun löydän ristiriidan, haluan korjata oikean yrityksen tiedon, jotta muut voivat käyttää tarkistettua arvoa.

## Vaiheet

| Vaihe | Toimijan teko | Järjestelmä | Brianin osuus | Näyttö |
|---|---|---|---|---|
| Haku | Etsii oman havaintonsa ja vertailee vaihtoehtoisia selityksiä paikallisesti. Voi jättää asian selvitettäväksi. | Muistilehtiö | Ei kutsua. | [Paikallinen työ][paikallinen] |
| Lähteen tarkistus | Hakee yrityksen ja tarkistaa lähteet. | Brian | `query` hakee `organization`-tiedot polulla `master-datan-yllapito`. | [Ylläpito][yllapito] |
| Vertailu | Vertaa tunnusta, maata ja lähdeavainta. | Muistilehtiö | Rajaa ehdokkaat käyttäjän oikeuksilla. | [Täsmäytys][vertailu] |
| Epäselvä osuma | Tarkistaa alkuperäisen tunnuksen tai jättää asian avoimeksi. | Muistilehtiö | Ei yhdistä tietueita. | [Täsmäytys][vertailu] |
| Päätös | Tarkistaa yrityksen, kentän, vanhan arvon ja muutoksen. Peruutus päättää polun ilman kirjoitusta. | Oma MCP-asiakas | Ehdottaa kohdetta. | [Masterit][masterit] |
| Korjaus | Päättää korjauksesta ja päivittää kentän omalla MCP-asiakkaallaan. | HubSpot | Ei kirjoita. | [Ylläpito][yllapito] |
| Tarkistus | Lukee muuttuneen yrityksen ja säilyttää kuittiviitteen. | HubSpot ja Muistilehtiö | Lukee päivitetyn tiedon myöhemmin lähdeketjun kautta. | [Korjauksen koe][koe] |

## Ongelmat

[Brianin maatunnuskorjaus][maa] koskee vertailua, jossa eri maiden tunnukset voivat näyttää samoilta numeromuodossa.

## Onnistuminen

Vain valitun yrityksen tarkistettu kenttä muuttuu ja uudelleenluku vahvistaa arvon.

## Esimerkki

Asiakasvastaava löytää samat numerot kahden maan yritystunnuksista. Hän tarkistaa lähteestä maan ennen kuin korjaa suomalaisen yrityksen nimen.

## Oletukset

Kohdejärjestelmä sallii valitun kentän päivityksen käyttäjän oikeuksilla. Tämän osoittaa [korjauksen koe][koe].

## Tarvittava tieto

[Yrityksen skeema][yritys] ja [täsmäytyssäännöt][saannot] määrittävät vertailun. Tunnus alkuperäisessä muodossaan ja lähdeviite tarvitaan ennen kohteen valintaa.

## Testit

[Korjauksen koe][koe] kuvaa sopimuksen. Polun omaa automatisoitua testiä ei ole tässä repossa.

[vertailu]: ../tekninen-design.md#täsmäytys
[koe]: ../tekninen-design.md#korjauksen-koe
[luvitus]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/docs/luvitus.md
[maa]: https://github.com/Gapps-Oy/brian/pull/69
[masterit]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/config/masterit.yaml
[matriisi]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/config/luvitus.yaml
[saannot]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/config/tasmaytys.yaml
[yllapito]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/docs/polut/master-datan-yllapito.md
[yritys]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/komponentit/bigquery/skeemat/gold_core/organization.json
[paikallinen]: ../tekninen-design.md#paikallinen-työskentely-ja-suunnan-vaihtaminen

## Jatka keskeneräistä vertailua selainversiossa

Kirjoita yritys ja lähdeviite. Odota paikallista kuittausta. Voit palata **Asiakastiedon tarkistus** -näkymään samassa Chrome-profiilissa ilman yhteyttä. Täydennä nykyinen ja ehdotettu arvo vasta, kun olet tarkistanut ne. Valitse **Näytä vertailu** ja tallenna vertailu paikallisesti. Tarkista muutos Kirjauksista ennen lähdejärjestelmän avaamista.
