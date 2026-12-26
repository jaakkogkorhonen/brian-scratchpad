# Asiakastapaamisen kirjaaminen

Valitse **Esikatsele yhteenvetoa** tarkistaaksesi sovitut asiat. Esikatselu ei lähetä tietoja. **Lisää toimintoja → Tyhjennä luonnos** tyhjentää lomakkeen. Valitse **Peru tyhjennys** ennen kuin aloitat uuden kirjauksen, poistut näkymästä tai lataat sivun uudelleen.

Tapaamisen **Jatka kirjauksissa** avaa paikallisesti tallennetun kirjauksen Kirjauksissa. Tapaamisen lähdetietuetta ei muuteta.

Tila. Ehdotus. Pääpolku.

## Käyttö ilman Briania

Kirjaa omat havainnot ja jaettava teksti eri kenttiin. Luonnos tallentuu SQLiteen. Voit esikatsella yhteenvetoa ja tehdä jatkotehtävän. Tapaamisen haku ja julkaisu HubSpotiin ovat tavoitetilaa.

## Toimija

Asiakkuutta hoitava työntekijä. [Luvitusmatriisi][matriisi] ja [luvitusmalli][luvitus] rajaavat haun. HubSpot ratkaisee oikeuden muuttaa tapaamista.

## Tilanne

Asiakastapaaminen päättyy. Muistiinpanoissa on sekä tiimin tarvitsemia päätöksiä että työntekijän omia keskeneräisiä ajatuksia.

## Tavoite

Kun asiakkaan kanssa sovitaan jatkosta, haluan kirjata sovitun oikealle tapaamiselle, jotta tiimi löytää päätöksen ja minä muistan oman tehtäväni.

## Vaiheet

Tapaamisen kirjauksen konkreettinen pivot on **Jatka Kirjauksissa**. Se tallentaa tapaamiskirjauksen ensin paikallisella `POST /api/save` -reitillä ja avaa sen sitten Kirjauksissa lähteeksi. Valitse siellä **Jatka tästä** -kohdasta **+ Tehtävä** tai **+ Lupaus**, jolloin uusi kirjaus säilyttää lähdeviitteen. Lähderivi näkyy vain luettavana. Tapaamiskirjaus tai uusi Kirjausten kirjaus ei päivitä HubSpotia.

| Vaihe | Toimijan teko | Järjestelmä | Brianin osuus | Näyttö |
|---|---|---|---|---|
| Haku | Etsii omat kirjauksensa ja luonnostelee sovitut asiat. Voi vaihtaa tavoitteeksi oman jatkotehtävän ilman julkaisua. | Muistilehtiö | Ei kutsua. | [Paikallinen työ][paikallinen] |
| Lähteen tarkistus | Etsii asiakkaan ja tapaamisen ajankohdan perusteella. | Muistilehtiö ja Brian | Työkalu `query` hakee sallitut tapaamiset polulla `asiakkuuden-hoito`. | [Asiakkuuden hoito][asiakkuus] |
| Kohdistus | Tarkistaa otsikon, ajan ja yritysliitoksen HubSpotista. Valitsee tapaamisen. | Oma MCP-asiakas ja HubSpot | Välittää saatavilla olevan lähdeviitteen. | [Kohdistus][kohde] |
| Epäselvä kohde | Avaa tapaamisen suoraan HubSpotissa tai jättää kirjauksen omaksi luonnokseksi. | HubSpot ja Muistilehtiö | Ei päättele asiakasta osallistujista. | [Asiakkuuden hoito][asiakkuus] |
| Erottelu | Merkitsee sovitun asian tiimille ja jatkotoimen itselleen. | Muistilehtiö | Ei saa omaa luonnosta. | [Tietoraja][raja] |
| Esikatselu | Vertaa nykyistä sisäistä merkintää ehdotettuun lopputulokseen. Tarkistaa näkyvyyden. | Oma MCP-asiakas | Voi ehdottaa kohdetta. | [HubSpotin kentät][hubspot] |
| Peruutus | Säilyttää oman jatkotoimen ja jättää tapaamisen ennalleen. | Muistilehtiö | Ei kirjoitusta. | [Julkaisu][julkaisu] |
| Julkaisu | Päättää muutoksesta ja päivittää valitun tapaamisen sisäiset muistiinpanot omalla MCP-asiakkaallaan. | HubSpot | Ei kirjoita. | [Tiedon lajit][lajit] |
| Tarkistus | Lukee tapaamisen uudelleen ja avaa oman jatkotoimensa. | HubSpot ja Muistilehtiö | Seuraava lähdeluku on erillinen tapahtuma. | [Tapaamisen koe][koe] |

## Ongelmat

[HubSpotin lähdekuvauksessa][lahde] tapaamisten luku puuttuu. [Asiakkuuden hoidon][asiakkuus] mukaan goldista puuttuu tapaamisen asiakaskenttä. Kumpikin rajaa hakua ja kohdistusta.

## Onnistuminen

HubSpotissa oikean tapaamisen sisäisessä merkinnässä näkyy sovittu lisäys kerran, aiempi teksti säilyy ja oma luonnos sekä osallistujien kuvaus pysyvät erillään.

## Esimerkki

Asiakasvastaava kirjaa tiimille, että asiakas pyysi päivitetyn tarjouksen perjantaiksi. Hän jättää omaan Muistilehtiöön tehtävän tarkistaa resursointi ennen tarjousta.

## Oletukset

Käyttäjän HubSpot-liitäntä osaa lukea yritysliitoksen ja päivittää sisäisen kentän. [Tapaamisen koe][koe] vahvistaa tämän.

## Tarvittava tieto

[Myyntitapaamisen skeemasta][skeema] tarvitaan nimi, alkuaika ja lähdeavain. [Kenttäkuvaus][kohde] erottaa sisäisen tekstin ja yritysliitoksen. Puutteiden seuranta kuuluu [HubSpotin lähdeadapterin kysymyksiin][adapteri] ja [polkujen tarvitsemiin kenttiin][kentat].

## Testit

[Tapaamisen koe][koe] kuvaa sopimuksen. Polun omaa automatisoitua testiä ei ole tässä repossa.

[kohde]: ../tekninen-design.md#tapaamisen-kohdistus
[raja]: ../tekninen-design.md#työn-tila
[julkaisu]: ../tekninen-design.md#julkaisu-ja-tarkistus
[koe]: ../tekninen-design.md#tapaamisen-koe
[adapteri]: https://github.com/Gapps-Oy/brian/issues/31
[asiakkuus]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/docs/polut/asiakkuuden-hoito.md
[hubspot]: https://developers.hubspot.com/docs/api-reference/legacy/crm/activities/meetings/guide
[kentat]: https://github.com/Gapps-Oy/brian/issues/48
[lahde]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/docs/lahteet/hubspot.md
[lajit]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/docs/tietomallit.md
[luvitus]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/docs/luvitus.md
[matriisi]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/config/luvitus.yaml
[skeema]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/komponentit/bigquery/skeemat/gold_core/sales_meeting.json
[paikallinen]: ../tekninen-design.md#paikallinen-työskentely-ja-suunnan-vaihtaminen

## Tee tapaamisesta tuntiluonnos myös offline-tilassa

Kirjoita **Tapaamisen kirjaus** -näkymässä omat muistiinpanot ja sovitut asiat erikseen. Valitse **Jatka tästä → Tunnit**. Lähde tallentuu ja uusi lomake avautuu. Tarkista työkuvaus, johon kopioituu vain tiimille tarkoitettu teksti. Minuutit jäävät tyhjiksi. Valitse **Tallenna kirjauksiin**. Voit avata lähteen ja luonnoksen myöhemmin Kirjauksissa. Tallennus ei lähetä tunteja Odoohon.
