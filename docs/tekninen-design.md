# Scratchpadin tekninen suunnitelma

## Yhteinen Chrome-sovellus

Mac, Linux, Windows ja ChromeOS käyttävät yhtä PWA-pakettia. Jakelun yksikkö on sama staattinen hakemisto. Käyttäjä avaa sen sivuston juuresta omalla Chrome-profiilillaan. Työaseman Go-palvelu, Git, Node.js ja Brian eivät kuulu selaimen paikalliseen lukupolkuun.

```mermaid
flowchart LR
  UI[Chrome ja yhteiset näkymät] --> A[Paikallinen sovitin]
  A --> W[Web Worker]
  W --> S[(SQLite WASM ja OPFS)]
  UI -->|Käyttäjän valinta| G[Google API]
  UI -->|Käyttäjän valinta| R[Saman sivuston välitys]
  R --> O[Odoo-testi]
  R --> T[Yksityinen Gitea]
```

`scripts/build-web.mjs` yhdistää näkymät hakemistosta `web/` ja selaimen sovittimet hakemistosta `chromeos/`. Hakemiston nimi on historiallinen. Sama resurssiluettelo, manifestin tunniste `./`, palvelutyöntekijä ja tietokannan sijainti säilyvät. Vanhat koonti- ja palvelukomennot kutsuvat samoja moduuleja. Käyttöjärjestelmää ei valita selaimen tunnisteesta. Työtilan käynnistys tarkistaa suojatun yhteyden, Web Locksin ja OPFS:n. Yksi omistava tietokantatyöntekijä käyttää OPFS-kantaa. Kaikki välilehdet voivat avautua, ja BroadcastChannel välittää niiden tietokantapyynnöt työntekijälle sekä palauttaa tulokset pyytävään välilehteen. Kirjaukset-lista päivittyy paikallisista toisen välilehden tallennuksista automaattisesti; muut käyttöliittymän näkymät eivät synkronoidu yleisesti.

**Kirjaukset** päivittää paikallisen listansa toisen välilehden tallennusten jälkeen ilman käyttäjän painamaa päivitystä. Tämä välilehtien välinen ilmoitus koskee vain paikallista Kirjaukset-näkymää; se ei käynnistä ulkoista synkronointia tai lähdehakua. Avoimen editorin luonnosta ei korvata listan päivityksellä. Muut käyttöliittymän näkymät eivät synkronoidu yleisesti. **Työtila → Avaa uusi välilehti** avaa rinnakkaisen näkymän. **Siirry avoimeen työtilaan** pyytää Chromea vaihtamaan välilehteä. Jos Chrome estää vaihtamisen, sen otsikkoon tulee merkki ● Työtila. Linkit avautuvat välilehdessä, josta käyttäjä ne avasi. Tietueiden versiotarkistus torjuu vanhaan versioon perustuvat kirjoitukset ristiriitana, joten vanha muokkaus ei peitä uudempaa tallennusta.

Palvelutyöntekijä säilyttää sovellustiedostot. Työaineisto säilyy erikseen SQLite-kannassa. Laitteen, Chrome-profiilin tai alkuperän vaihto edellyttää [työtilan siirtoa](polut/tyotilan-palautus.md). Natiivikannan ja selainvarmistuksen välistä muunnosta ei oleteta. Sovelluksen päivitys ei käynnistä lähdehakua. [Yhteydet](polut/yhteydet.md) avataan tarvittaessa. Gitean suora yhteys on myös mahdollinen, kun palvelun selainasetukset sallivat sen.

Alla kuvatut Mac-käynnistin, prosessiprofiilit ja Go-rajapinnat koskevat vanhaa natiivijakelua. [Selainversion yksityiskohdat](chromeos.md) koskevat kaikkia neljää työpöytäalustaa.

## Mac-sovellus

[Asennuspaketti](mac-asennus.md) sijoittaa Swift-käynnistimen, paikallisen Go-palvelun, selaimen käyttöliittymän ja yhteysapurit käyttäjän omaan sovelluskansioon. Käynnistin lukee kertakoodin lapsiprosessin putkesta ja näyttää sen sovellusikkunassa. Selain saa vain paikallisen osoitteen. Sovelluksen päivitys korvaa ohjelmat. SQLite, ulkoiset valtuutukset ja varmistukset sijaitsevat sovelluksen ulkopuolella.

## Käyttäjäkohtainen työtila ja istunto

Paikallinen prosessi valitsee yhden profiilin ennen kannan avaamista. Nimetty profiili eristää SQLite-kannan, Google-valtuutusten polun ja Odoon tilahakemiston. Gitean osoite tallennetaan profiilin kantaan. Nimetty profiili ei peri oletusprofiilin Gitea-osoitetta tai Brain-apuria. Git käyttää Mac-käyttäjän omaa tunnistetietojen hallintaa. Käyttöjärjestelmän käyttäjätili on paikallisten tiedostojen suojausraja.

Palvelu kuuntelee vain paikallisessa osoitteessa. Käynnistimen kertakoodi vaihdetaan kerran istuntoevästeeseen saman alkuperän POST-pyynnöllä. Eväste on HttpOnly ja SameSite=Strict. Myös lukupyynnöt edellyttävät istuntoa. Prosessin vaihto mitätöi vanhan istunnon. Älä käytä samaa selainprofiilia eri henkilöille. Sulje vanhat välilehdet käyttäjää vaihtaessasi.

[Palautus](tallennus.md) tarkistaa SQLite-kopion ja vaatii tyhjän kohteen. Kun kopio palautetaan eri nimiseen profiiliin, määritä yhteydet uudelleen. Tarkista lähdetili ennen ensimmäistä päivitystä. Kalenterin tilinvaihtoa saman profiilin sisällä ei tunnisteta automaattisesti.

## Ensikäyttö ilman yhteyksiä

Kun paikallisessa työtilassa ei ole kirjauksia, työnäkymän rivejä tai muuta keskeneräistä työtä, selain avaa muistiinpanon. Suora dokumenttilinkki avaa edelleen valitun dokumentin. Ensimmäisen muistiinpanon luonnos käyttää SQLiten avainta `editor:scratchpad`. Selain näyttää tallennuskuittauksen vasta paikallisen vastauksen jälkeen. Käynnistyksessä sama avain palauttaa keskeneräisen tekstin.

**Jatka tästä → Tehtävä** ja **Jatka tästä → Tunnit** tallentavat lähteen ja avaavat erillisen työnäkymän lomakkeen. Muuttumaton tallennettu lähde säilyttää versionumeronsa. Tehtävän aihe tulee seuraavasta teosta tai muistiinpanon otsikosta. Tuntiriviin ei päätellä toteutunutta kestoa. **Tallenna kirjauksiin** säilyttää lähdeviitteen ja version paikallisesti.

Chrome-kokeessa erillinen tyhjä kanta avattiin ilman ulkoisten palvelujen asetuksia. Palvelun uudelleenkäynnistyksen jälkeen alkuperäinen teksti palautui. Tehtävä ja tuntiluonnos viittasivat molemmat saman muistiinpanon ensimmäiseen versioon. Koe ei kattanut puhdasta Mac-käyttäjätiliä tai fyysistä verkkokatkoa.

## Oma Drive

[Drive-sovitin ja versiointi](drive.md) käyttävät pysyvää tiedostotunnistetta. Tiedostot säilyvät yksityisessä Giteassa. SQLite FTS5 palvelee paikallista hakua. Oma Drive ajoittaa tekstimuutoksen paikallisen `draft`-tallennuksen 500 ms päähän ja serialisoi sen käynnissä olevien Drive-toimintojen kanssa. Muutoksen aikainen tallennus käyttää vastauksesta saatua versiota ja käynnistää tarvittaessa uuden kierroksen. Tämä ei arkistoi Giteaan eikä julkaise Google Docsiin. [Käyttäjän polku](polut/oma-drive.md) erottaa lähteen päivityksen, luonnoksen, arkistoinnin ja julkaisun.

## Itsenäiset yhteydet

Käynnistin valitsee paikalliset apurit. `POST /api/connections/google` käynnistää Google-tilin valinnan tapahtumien lukuoikeudella. `POST /api/connections/odoo` käynnistää kertakäyttöisen paluupalvelun ja palauttaa kirjautumislinkin samaan Chrome-profiiliin. Molemmat vaativat paikallisen istunnon otsakkeen. Käyttö- ja päivitystunnukset pysyvät apureilla. [Tallennus](tallennus.md) kuvaa profiilirajat.

Odoo-apuri tarkistaa resurssin valtuutuspalvelimen ja käyttää OAuth-koodivirtaa, PKCE S256 -tarkistusta ja satunnaista tilatunnistetta. Testiyhdyskäytävän julkinen asiakastunniste on `scratchpad`. Ainoa rekisteröity paluuosoite on `http://127.0.0.1:18766/callback`. Käyttäjä vahvistaa Odoo-yhteyden yhdyskäytävässä. Apuri ei käynnistä Codexia eikä lue sen asetuksia tai tunnuksia. Oma rekisteröinti voidaan valita muuttujilla `SCRATCHPAD_ODOO_CLIENT_ID` ja `SCRATCHPAD_ODOO_CALLBACK_PORT`, kun vastaava paluuosoite on rekisteröity.

Luku ja erillinen kirjaus käyttävät saman käyttäjän suoraa MCP-yhteyttä osoitteeseen `https://gateway.test.gcp.gapps.fi/servers/odoo`. Aamudaily ja täsmäytys toimivat paikallisesti. Lähteen päivitys käynnistyy käyttäjän pyynnöstä. Valtuutuksen vanheneminen ei käynnistä uutta selainkirjautumista taustalla.

## Yhteinen paikallinen tuntirivi

[Tuntikirjausten käyttäjäpolku](polut/tuntikirjaukset.md) käyttää samaa `workspace_records`-taulun `hours`-riviä alkaen tapaamisesta tai käsin tehdystä luonnoksesta aina mahdolliseen Odoo-kuittaukseen. Muutos säilyttää tunnisteen ja tallentaa uuden version historiaan. Kuittaus liittyy tiettyyn versioon.

Käynnistyksessä Scratchpad tunnistaa vanhojen `hours:YYYY-MM-DD`-päivätekstien määrämuotoiset rivit. `hour_sources` sitoo alkuperäisen päiväavaimen ja rivin järjestysnumeron pysyvään tunnisteeseen. Yksikäsitteinen avain estää kaksoistuonnin. Virhe peruu koko tuontitransaktion. Vapaamuotoinen teksti säilyy alkuperäisessä päiväkirjauksessa. Tuntien osalta `/api/drafts` palvelee enää lukemista.

`/api/local-match` lukee kuukauden työtilasta ja vertaa sitä paikalliseen projekti- ja tehtäväluetteloon. `local_match_rows` on laskettu tulos. Käyttäjän rivikohtainen päätös liittyy pysyvään tunnisteeseen. Projektilla voi olla nolla tehtävää. Työn tarkoitus ja laskutettavuus ovat erillisiä ulottuvuuksia. Jaetun työn lähderivi jää historiaan ja näkyviin, mutta vain jakamattomat osat lasketaan ja lähderivin lähetys estetään.

### Varmennus tammikuun aineistolla

Chromessa ennen ja jälkeen uudelleenkäynnistyksen näkyi 45 luonnosta. Projektikohdistuksia oli 41, joista 9 sisälsi tehtävän. Neljä jäi avoimeksi. Kaikkien rivien otsikot sekä projekti- ja tehtävätunnisteet vastasivat lähtötilannetta. Toteuma oli nolla minuuttia. Erillisessä saman aineiston kannassa yhden osarivin tallennus säilytti yhteenvetomäärän 45:ssä. Odoo-kirjausta ei tehty.

Aiemmat päivätekstin muokkaukseen liittyvät kuvaukset alla koskevat vanhaa toteutusta.

Tila. Ehdotus. Suunnitelma soveltaa [Brianin design-periaatteita][design] ja [toimintaohjetta][ohje] työntekijän Muistilehtiöön. [Käyttäjän polut](polut/README.md) määrittävät tarvittavat toiminnot.

## Ensimmäinen jakelu ilman Briania

Selainjakelu käyttää paikallista SQLite WASM -kantaa. [Kollegajaon suunnitelma](kollegajako.md) erottaa toteutuksen ja avoimet julkaisuasiat. Kaikki Scratchpadin pysyvä työtila on [SQLitessä](tallennus.md). Kalenterin käyttäjävaltuus on erillinen salaisuus. Sovelluksen käyttö ei edellytä Brianiin, Giteaan tai HubSpotiin kirjautumista. Jäljempänä kuvatut MCP-haut, julkaisu ja laitteiden välinen jatkaminen ovat tavoitetilaa.

## Tarkoitus ja rajaus

Scratchpadin ensisijainen tavoite on lyhentää aikaa ajatuksesta näkyvään tulokseen ja seuraavaan kokeiluun verrattuna työhön, jossa jokainen muutos odottaa palvelinta. Työntekijä löytää kesken jääneen työn, kirjaa seuraavan teon ja julkaisee valitsemansa tiedon sen omistavaan järjestelmään. Onnistuminen näkyy siinä, että työn voi avata toisessa asiakkaassa ilman keskusteluhistoriaa ja tiimi löytää sovitun asian oikealta tapaamiselta.

Muistilehtiö säilyttää lyhyet omasanaiset faktat ja työskentelyn tilan. Kun luonnoksesta kehittyy yhteistä materiaalia tai alkuperäinen ilmaisu on tärkeä, asiakas ehdottaa sopivaa kohdetta ja säilyttää viitteen. Tekstin pituudesta ei päätellä käyttöoikeutta. Sisäinen kokous ilman myyntitapaamista jää tämän HubSpot-polun ulkopuolelle.

## Paikallinen työskentely ja suunnan vaihtaminen

**Pieni viive.** Selain näyttää muokkauksen heti. Haku omista kirjauksista, luonnoksen muokkaus ja aiemmin luvitettujen tietojen paikallinen vertailu toimivat ilman verkkokutsua. Paikallinen tallennus kuitataan vasta pysyvän kirjoituksen jälkeen. Gitean kuittaus näkyy erikseen.

**Tiheä kokeilutahti.** Työntekijä voi muokata, vertailla ja kokeilla uudelleen edellisen synkronoinnin aikana. Näppäinpainallus ei synnytä omaa etätapahtumaa. Paikallinen luonnos ja käyttäjän tallentama työn vaihe erotetaan. Tallennetut tapahtumat säilyvät jonossa järjestyksessä.

**Nopea suunnanvaihto.** Käyttäjä voi järjestää saman havainnon uudelleen, vaihtaa tulkintaa tai hylätä ehdotuksen ilman muutosta yhtiön tietomalliin tai palvelinsovelluksen julkaisua. Esimerkiksi tapaamisyhteenvedoksi aloitettu luonnos voi päätyä omaksi selvitystehtäväksi. Kohteen vaihto mitätöi aiemman julkaisuehdotuksen. Alkuperäinen havainto säilyy.

Palvelinta tarvitaan tuoreen lähdetiedon ja oikeuksien tarkistamiseen, työn siirtämiseen laitteelta toiselle ja yhteisen tiedon julkaisemiseen. Keskeneräinen haku ei lukitse muokkausta. Myöhässä saapuva vastaus ei saa korvata uudempaa luonnosta tai palauttaa hylättyä kohdetta.

## Design-periaatteet

- Käyttäjä näkee ensin työn aiheen, viimeisen tuloksen, seuraavan teon ja valmistumisehdon. Tekniset avaimet kuuluvat lisätietoihin.
- Haku kohdistuu käyttäjän sallittuun aineistoon. Lähteen sisältö käsitellään tietona. Kirjattu teksti ei käynnistä toimintoa.
- Työn tilan tallentaminen ja yrityksen tietojen julkaisu ovat eri tapahtumia. Käyttäjä päättää masterin muutoksesta omassa asiakkaassaan.
- Johdettu indeksi voidaan rakentaa uudelleen. Yhdelle tiedolle säilyy yksi omistaja.
- Uusi kenttä edellyttää käyttäjän tarvetta. Uutta hyväksyjäroolia ei synny polusta.

## Arkkitehtuurin yleiskuva

Seuraava kaavio kuvaa erillisen Go-sovittimen tavoitetilaa Brianin kanssa.

```mermaid
flowchart TD
    U[Työntekijä] --> C[Selain tai avustaja]
    C --> A[Scratchpadin sovitin]
    A --> G[Go-ydin]
    G --> L[(Paikallinen SQLite ja jono)]
    G --> R[(Työtilan yksityinen Gitea)]
    C -->|Luku käyttäjänä| B[Brian MCP]
    B --> Q[(Luvitettu gold)]
    C -->|Käyttäjän valitsema muutos| M[Oma MCP-asiakas]
    M -->|Luku ja kirjoitus| H[HubSpot]
    H -.->|Tapaamisten lukupolku puuttuu| Q
```

Katkoviiva kuvaa suunniteltua lähdeketjua. Brianin lähdesovitin lukee muutokset bronzeen, mallinnus tuottaa silverin kautta goldin. Scratchpad ei kirjoita näihin kerroksiin.

## Komponentit ja vastuut

| Komponentti | Vastuu | Rajapinta |
|---|---|---|
| Selain ja avustaja | Haku, esikatselu, valinta ja tallennuksen tila. | Sama sovitinsopimus kummallekin. |
| Paikallinen sovitin | Tarkistaa viestin ja rajaa työtilan. | Versioitu JSON. Nykyinen kuljetus on prosessin vakiosyöte ja tuloste. |
| Itsenäinen Go-ydin | Kirjaa tapahtumat, tarkistaa version ja palauttaa kuitin. | Ei riippuvuutta tietystä avustajasta tai orkestrointityökalusta. |
| SQLite | Säilyttää työtilan, versiot, luonnokset ja käsiteltyjen lähteiden paikalliset kopiot. | [Kirjoitus ja palautus](tallennus.md). |
| Yksityinen Gitea | Säilyttää työtilan varmennetut tapahtumat ja versiot. | Käyttäjän rajattu tietovarasto erillään julkisesta lähdekoodista. |
| Brian | Hakee liiketoimintatiedot ja ehdottaa kohdetta. | [Brianin polut][polut] ja käyttöoikeudet. |
| Käyttäjän oma MCP-asiakas | Lukee masterin, näyttää muutoksen ja kirjoittaa käyttäjän päätöksellä. | Kohdejärjestelmän oma liitäntä. |

### Selainkäyttö

Ehdotus on tarjota HTML ja paikallinen sovitin samasta vain tämän laitteen osoitteesta. Käynnistin avaa käyttäjän selaimen. Paikallinen palvelu tarkistaa istunnon, sallitun alkuperän ja kirjoituspyynnön aitouden. Selain ei saa Git-tunnuksia, komentotulkkia eikä suoraa pääsyä tietokantaan. Staattinen HTML-vienti näyttää kopion ajan ja toimii lukutilassa.

Sovitin tuntee operaatiot `resume`, `capture`, `checkpoint`, `close`, `match` ja `publish_proposal`. Viimeinen tuottaa ehdotuksen. Avoimien töiden luettelointi tarvitsee ydinhaun tuomisen sovittimeen. Ehdotettu `list_open` palauttaa sallitut otsikot, jatkotoimet ja ajat sivutettuna. Asiakas tarkistaa tuen ennen kutsua. Yhden kortin virhe ei tyhjennä muita kortteja.

## Työn tila

| Tieto | Omistaja | Näkyminen |
|---|---|---|
| Työtila, tehtävä ja istunto | Scratchpad | Työtilan nimi näkyy aina. Avaimet ovat lisätiedoissa. |
| Havainto, seuraava teko ja valmistumisehto | Työntekijä | Tehtäväkortin pääsisältö. Puuttuva tieto merkitään tuntemattomaksi. |
| Lähdeviite, lähdeversio ja havaintoaika | Lähdejärjestelmä | Historiallinen havainto erotetaan juuri tarkistetusta tiedosta. |
| Viimeinen varmennus ja odottavat kirjaukset | Paikallinen asiakas | Kortin oma varmennusaika ja jonon laajuus näytetään erikseen. |
| Jaettava yhteenveto | Työntekijä ja julkaisun jälkeen master | Vain valittu teksti lähetetään. Omat ajatukset ja koko keskustelu jäävät pois. |
| Julkaisukuitti | Kohdejärjestelmä | Scratchpad säilyttää kohdeviitteen, ajan ja tuloksen. |

## Tallennus ja uusinta

Nykyinen `/api/drafts` lukee ja tallentaa versioituja luonnoksia. Avain erottaa näkymän ja tarvittaessa päivän tai kirjauksen. Aiemman version lähetys tuottaa ristiriidan. Luonnoksen tyhjennys säilyttää version. [Tuntikirjaukset](polut/tuntikirjaukset.md) tallennetaan päiväkohtaisina luonnoksina. Seuraavat etäkirjoituksen ehdot koskevat erillistä sovitinta ja tavoiteltua julkaisemista.

Pyyntö yksilöidään kentällä `request_id`. Kirjoitus sitoo kentät `workspace_id`, `task_id`, `session_id`, `event_id`, `expected_version` ja `payload` tunnistettuun käyttäjään. Sama tapahtuma säilyttää tunnisteensa uusinnassa. Sama tunniste eri sisällöllä hylätään. Aiemmin vahvistettu sama tapahtuma palauttaa alkuperäisen kuitin. Uusi tapahtuma vanhalla versiolla avaa vertailun. Suljettu istunto ei vastaanota uusia kirjauksia.

Yhteyskatkossa pysyvä paikallinen jono säilyttää julkaisemattoman työn. Indeksin uudelleenrakennus ei saa poistaa jonoa. Käyttäjä näkee viimeisen varmennusajan ja odottavat muutokset. Yhteyden palatessa oikeudet tarkistetaan tapahtumittain ennen lähetystä. Oikeuden menetys estää suojatun tiedon näyttämisen ja synkronoinnin. Masterin muutosta ei lähetetä automaattisesti jonosta.

## Tuntikirjausten kohde 1.1.2027 alkaen

Odoo on toteutuneiden tuntien kirjauspaikka. SQLite säilyttää luonnokset. [Odoo MCP](https://github.com/Gapps-Oy/gapps-odoo-mcp#timesheets) ei edellytä Briania. [Yhteydet](polut/yhteydet.md) käyttää itsenäisiä apureita. Vanha päivätekstin täsmäytyskuvaus alla on historiallinen. Nykyinen kuukausitäsmäytys lukee SQLitestä.

Täsmäytys vaatii asiakkaan ja tehtävän sisältävän työotsikon muodossa `Asiakas · Tehtävä`. Pelkkä kuvaus tai yleinen sisäinen työ jätetään haun ulkopuolelle. Projekti hyväksytään vain yksiselitteisellä asiakasnimiosumalla ja tehtävä vain yksiselitteisellä avoimen tehtävän nimiosumalla. Ehdotus merkitään `alustava odoo_test` ja lisätään luonnokseen uutena rivinä. Aiemmat ehdotusrivit muodostetaan uudelleen. Muut rivit, käyttäjän tunnisteet ja minuutit säilyvät. Täsmäytys ei hae päivän olemassa olevia tuntikirjauksia, esikatsele erää eikä luo tuntikirjauksia. Testiyhdyskäytävän onnistunutta live-käyttöä ei ole vielä todennettu. Tavallisen täsmäytyksen epäonnistuessa sovellus näyttää virheen. OAuth-kirjautuminen on erillinen, käyttäjän käynnistämä `scripts/odoo-test-read --login`. Normaali luku ei kirjaudu automaattisesti.

1. Varmista oikea ympäristö, työntekijä ja käytettävissä olevat toiminnot kutsuilla `odoo_get_my_profile` ja `odoo_get_capabilities`.
2. Hae Odoo-tunnisteet kutsuilla `odoo_search_projects` ja `odoo_search_tasks`. Lue olemassa olevat rivit kutsulla `odoo_list_my_timesheets`.
3. Muodosta toteumasta `date`, `project_id`, mahdollinen `task_id`, `minutes` ja `description`. Kalenterivarauksesta ei päätellä toteumaa. Tarkista enintään 50 riviä kerralla kutsulla `odoo_preview_timesheet_batch`.
4. Vain erikseen pyydetty kirjaus käyttää `odoo_create_timesheet_batch`-kutsua samalla rivijärjestyksellä ja esikatselutunnuksella. Tarkista tulos uudelleenluvulla. Noudata [epäselvän kirjoituksen selvitysohjetta](https://github.com/Gapps-Oy/gapps-odoo-mcp/blob/main/docs/mcp-write-reconciling.md).

## Tapaamisen kohdistus

[Asiakastapaamisen kirjaaminen](polut/asiakastapaamisen-kirjaaminen.md) käyttää olemassa olevaa [myyntitapaamista][skeema]. [Masterimääritys][masterit] nimeää HubSpotin. [HubSpotin tapaamisrajapinta][hubspot] erottaa sisäiset muistiinpanot osallistujien kuvauksesta.

| Käyttö | HubSpot | Brianin gold tai ehdotus |
|---|---|---|
| Otsikko ja alkuaika | `hs_meeting_title`, `hs_meeting_start_time` | `sales_meeting.name`, `sales_meeting.starts_at` [täsmäytyssääntöjen][saannot] mukaan. |
| Tapaamisen tunnistus | Tapaamisen oma `id` oikealla HubSpot-tilillä. | `sources.source` ja `sources.source_id` valitusta HubSpot-viitteestä. `brian_id` yksilöi goldin rivin. |
| Asiakas | Tapaamisen liitos yritykseen. | Asiakaskenttä puuttuu. Tarkista liitos HubSpotista. |
| Tiimille julkaistava teksti | `meetings.hs_internal_meeting_notes` | Ei nykyistä kenttää. Ehdollinen laajennus on `sales_meeting.internal_notes`. |
| Osallistujille tarkoitettu kuvaus | `hs_meeting_body` | Ei sisäisen tekstin kohde. |

Ensisijainen ratkaisu on julkaista HubSpotin olemassa olevaan kenttään. Käyttäjä voi avata sisäisen merkinnän lähteestä. Tämä ei edellytä tekstin kopioimista goldiin. Jos polku edellyttää itse tekstin hakua Brianilla, ehdotettu kenttä on valinnainen `STRING`, lähteenä vain HubSpot. Puuttuva arvo pysyy tyhjänä. Kalenterikuvaus ei korvaa sitä. Ennen lisäämistä tarkistetaan [luvitusmatriisin][matriisi] kaikki kentät kattavat säännöt, luokittelu ja näkyvyys. Skeema, lähdekartta, omistajuus, luvitus ja testit muuttuvat yhdessä Brianissa.

[HubSpotin lähdeadapterin kysymykset][adapteri] koskevat lukua ja liitoksia. [Polkujen tarvitsemat goldin kentät][kentat] ovat erillinen keskustelu. Näillä viitteillä ei väitetä, että muistiinpanokentästä olisi päätetty.

## Täsmäytys

[Asiakastiedon korjaaminen](polut/asiakastiedon-korjaaminen.md) vertaa [yrityksen][yritys] kenttiä `business_id`, `vat_id`, `domain` ja lähdeviitteitä. SQLite saa vain luvitetun haun ehdokkaat. Eri maa sulkee pois varman tunnusosuman. Puuttuva maa vaatii lähteen tarkistuksen. Nimi tai verkkotunnus voi rajata ehdokkaita. Tapaamisen otsikko, aika ja osallistujat eivät yksin osoita yritystä. Jos oikeaa tapaamista ei löydy, säilytetään luonnos. Uutta tapaamista ei luoda uusinnan sivuvaikutuksena.

## Julkaisu ja tarkistus

Käyttäjän asiakas lukee valitun tietueen ja näyttää kohteen, näkyvyyden sekä nykyisen ja ehdotetun arvon rinnakkain. Tapaamisella se muodostaa vanhasta sisällöstä ja valitusta lisäyksestä yhden esikatseltavan lopputuloksen. Muut kentät jätetään pois päivityksestä.

Käyttäjän valinnan jälkeen asiakas tarkistaa lähteen uudelleen. Muuttunut sisältö palauttaa vertailuun. Asiakas päivittää valitun tietueen ja lukee sen takaisin. Jos vastaus katoaa, asiakas lukee ensin kohteen. Kun tulos jo täsmää, se kuittaa onnistumisen. Epäselvässä tilanteessa käyttäjä näkee erot ennen uutta yritystä. Scratchpadin tapahtumatunniste ei takaa ulkoisen rajapinnan kertakirjoitusta. Ilman ehdollista päivitystä luku ja kirjoitus voivat kilpailla.

## Tunnistus, havainnointi ja palautuminen

Brian käyttää käyttäjän identiteettiä ja [luvitusmallia][luvitus]. Sovitin ei hyväksy pyynnöstä väitettä käyttäjän oikeuksista. Projektisuodatin ei eristä käyttäjiä. Työtilat ja lukijaryhmät erotetaan myös tallennuksessa. Lokissa riittävät operaation laji, pyyntötunniste, kesto ja tulosluokka. Muistiinpanot ja liiketoimintarivit jätetään pois.

Poisto hausta ei tyhjennä Git-historiaa, vientikopioita tai varmistuksia. Käyttöoikeuden päättyessä palvelin estää pääsyn, asiakas eristää odottavan jonon ja paikalliskopiot käsitellään työtilan säilytysohjeen mukaan. Palautuksessa verrataan tapahtumia, viitteitä, poistoja ja avoimia töitä ennen indeksin avaamista.

## Sopimuskokeet

### Työskentelynopeuden vertailu

Tee sama tehtävä samalla aineistolla paikallisesti ja palvelinsovelluksessa. Hae havainto, muokkaa yhteenvetoa, tarkista tulos ja vaihda tavoite omaksi jatkotehtäväksi. Toista tavallisella ja hitaalla yhteydellä. Mittaa muokkauksesta näkyvään tulokseen kulunut aika, valmiit kokeilukierrokset samassa ajassa sekä suunnanvaihdosta käyttökelpoiseen uuteen luonnokseen kulunut aika. Raportoi paikallinen tallennus ja etäkuittaus erikseen.

Drive-julkaisun v3 automaattinen mittaus on 7,87 s SQLiteen kirjautuneesta `drive_publications.started`-ajasta saman dokumentin varmennetun `drive_versions.created`-version syntyyn. v2:n 117,65 s mittaus sisältää palautumisen. Nämä ovat eri versioiden ja eri vaiheiden mittauksia, eikä niiden välinen ero mittaa nopeutusta. Niitä ei käytetä latenssin, kadenssin tai pivotointinopeuden vertailutuloksina. Näiden kolmen mittarin vertailu on yhä todentamatta.

Katkaise lopuksi yhteys ja varmista, että seuraava muokkaus onnistuu. Palauta yhteys ja tarkista, ettei vanha ehdotus julkaistu. Nopeusetu on suunnittelutavoite, kunnes vertailu on ajettu.

### Jatkamisen koe

Katkaise yhteys tallennuksen vastauksen aikana. Uusi sama kirjaus ja avaa työ toisella asiakkaalla tyhjästä indeksistä. Yksi tapahtuma, sama kuitti ja alkuperäinen valmistumisehto osoittavat onnistumisen. Estä yhden kortin luku ja tarkista, että muut sallitut työt avautuvat.

### Tapaamisen koe

Käytä kahta samannimistä tapaamista eri yrityksillä. Tallenna valitulle tapaamiselle ennestään sisäinen merkintä ja erillinen osallistujakuvaus. Peruuta ensin, julkaise sitten ja simuloi puuttuva vastaus. Uudelleenluennassa vain valitun tapaamisen sisäinen kenttä on muuttunut. Vanha teksti säilyy ja lisäys esiintyy kerran. Oma luonnos puuttuu molemmista tapaamisista. Muuta kenttää esikatselun jälkeen ja varmista paluu vertailuun.

### Korjauksen koe

Hae kaksi yritystä, joiden tunnuksen numero-osa on sama eri maissa. Tarkista, ettei epäselvää kohdetta valita valmiiksi. Valitse lähteestä varmennettu yritys ja muuta sen nimeä. Lue molemmat uudelleen. Vain valitun yrityksen nimi muuttui.

## Keskustelu kollegan kanssa

[Kollegan kanssa käytävä keskustelu](polut/keskustelu-kollegan-kanssa.md) kokoaa avoimet asiat yli tapaamisrajojen. Kukin asia on oma versioitu paikallinen kirjaus. Kenttä `target` yksilöi kollegan täsmällisellä sähköpostiosoitteella. Aamudailyn tapahtuman osallistujan `email` kohdistetaan Brianin `person.email`-kenttään. Näyttönimi auttaa tunnistamaan henkilön; kohdistus ei perustu samankaltaiseen nimeen.

Kenttä `kind` erottaa puheenaiheen `topic`, oman lupauksen `mine` ja kollegan lupauksen `theirs`. Aiheen muuttaminen lupaukseksi päivittää samaa kirjausta. Sovittu päivä on vapaaehtoinen. Aamudailyssa kaikki avoimet asiat näkyvät, mutta vain oma lupaus on oma määräaika ja kuuluu iltatarkistukseen. Käsitellyn asian voi avata uudelleen. Polku ei lähetä viestejä eikä siirrä kirjauksia Giteaan tai HubSpotiin.

## Brianin paikallinen tietomalli

Tiedostotuonti on vapaaehtoinen. Yhteensopivat näkymät eivät sisällä oletuksena yhtiön tietoja.

Scratchpad tallentaa käyttäjän käsittelemät Gold-rivit SQLiteen avaimella `(entity, brian_id)`. Jokaisella 40 tietotyypillä on oma `gold_<entiteetti>`-näkymä. Kentät seuraavat [Brianin Gold-skeemoja](https://github.com/Gapps-Oy/brian/tree/a8ad933eb80e69ca76f8785e2793a1989410a394/komponentit/bigquery/skeemat/gold_core). Generoi ne komennolla `python3 scripts/brian-schema.py /polku/brian`. Sisäkkäiset tiedot säilyvät JSON-muodossa. Tuonti päivittää annetut kentät yhdessä transaktiossa. Puuttuva kenttä säilyy, eksplisiittinen null tyhjentää kentän ja deleted-arvo true poistaa rivin avaimineen. Tuonti ei hae muita rivejä. Suhteet luetaan Goldin viitekentistä.

[Täsmäytysavaimet][saannot] indeksoidaan tauluun `brian_keys`. Henkilö ja yhteyshenkilö löytyvät trimmatulla pienaakkosin kirjoitetulla sähköpostilla, projekti ja lasku trimmatulla numerolla. Organisaatiolla tunniste on ensisijainen ja verkkotunnus toissijainen. Maatunnus säilytetään ristiriitojen estämiseksi. Verkkotunnuksen alusta poistetaan www. Pelkkä nimi ei muodosta liitosta. Epäselvä päivitys hylkää koko erän.

Kalenterin osallistujat näkyvät näkymässä `calendar_attendees`. Näkymä `calendar_brian_matches` täsmäyttää sähköpostin erikseen henkilöihin ja yhteyshenkilöihin. Sama osoite voi saada molemmat roolit. Useampi osuma yhdessä taulussa jättää vain kyseisen roolin ratkaisematta.

Myyntitapaamisen `owner_id` ja `participant_ids` viittaavat henkilöihin. Brianin laajennusehdotuksen `contact_ids` viittaa yhteyshenkilöihin [HubSpotin tapaamisliitosten](https://developers.hubspot.com/docs/api-reference/legacy/crm/activities/meetings/guide) perusteella. Avaimeen kuuluu myös kohdetaulu. Jos samalla osoitteella on molemmat roolit samassa tapaamisessa, Scratchpad näyttää tapaamisen kerran ja kertoo molemmat roolit. Yhteyshenkilöliitos ei vahvista läsnäoloa. Vanha aineisto toimii ilman uutta kenttää.

Osallistujan yhteydessä näytetään henkilön omistamat projektit, myyntimahdollisuudet ja tapaamiset sekä osallistumiset tai yhteyshenkilön organisaatio ja sen projektit ja mahdollisuudet. Tapahtuma ei tällä perusteella muutu myyntitapaamiseksi. Kalenterihavainnosta ei luoda uutta Brianin henkilöä.

## Kalenterin käyttö

[Google-yhteys](../README.md#suoran-päivityksen-käyttöönotto) lukee valitun päivän vain käyttäjän painaessa **Päivitä kalenteri**. Aamudaily avautuu SQLite-tiedoilla ja näyttää kopion ajan. Päivää selattaessa ei käynnistetä verkkohakua eikä ajastinta. Etusivulla käsitelty Gitean paikallinen tehtävälista säilyy SQLitessä erillään Brianin liiketoimintatiedoista.

## Aamudaily ja päivän päättäminen

Suunnittelupäivä on paikallisen päivän kohdalla tai sen jälkeen ensimmäinen työpäivä. Palvelu ohittaa viikonloput, tuodut pyhäpäivät ja välimuistissa olevat Googlen `outOfOffice`-merkinnät, jotka kattavat paikallisen ajan kello 9–16. Osapäiväinen este tai tyhjä kokouslista ei yksin siirrä päivää. Suunnittelupäivän voi valita myös käsin. Edellisen työpäivän haku käyttää samoja sääntöjä taaksepäin. Päivän päättäminen tarkistaa aina kuluvan päivän.

Macissa, Linuxissa, Windowsissa ja ChromeOS:ssa **Päivitä kalenteri** lukee samalla Google-valtuutuksella myös kalenterin `en-gb.finnish#holiday@group.v.calendar.google.com`. Selainpaketin koontimuuttujalla tai Macin ja Linuxin käynnistysympäristön muuttujalla `SCRATCHPAD_HOLIDAY_CALENDAR` voi vaihtaa toisen maan englanninkieliseen Google-pyhäpäiväkalenteriin. Suodatin hyväksyy koko päivän merkinnät, joiden kuvaus on `Public holiday`, ja ohittaa perutut tapahtumat. `Observance` jää pois. Valitun vuoden sekä sitä edeltävän ja seuraavan vuoden sivut luetaan ennen kirjoitusta. SQLite korvaa haetun aikavälin `holidays`-rivit ja tallentaa lähteen, aikavälin ja tarkistusajan yhdessä transaktiossa. Epäonnistunut tai kokonaan tyhjä haku säilyttää aiemmat tiedot ja näyttää varoituksen. Päivän selaus lukee paikallista kantaa.

Natiivisovelluksen komento `./scratchpad import-holidays` lukee vakiosyötteestä JSON-taulukon paikallisista pyhäpäivistä muodossa `YYYY-MM-DD`. Kalenterituonnissa poissaolon tunniste on `eventType` arvolla `outOfOffice`. [Työpäivän testit](../workday_test.go) kattavat viikonlopun, pyhän, poissaolot ja kesäajan vaihdoksen.

[Aamudaily](polut/tyopaivan-aloittaminen.md) tuottaa muokattavan suunnitelman ja näyttää pääkalenterin tapahtumat valitun työpäivän mukaan SQLite-välimuistista. Tapahtumakortissa näkyvät tapahtuman nimi sekä osallistujan nimi tai sähköpostiosoite. Osallistujan osoite kohdistetaan erikseen `person.email`- ja `contact.email`-kenttiin, ja sillä voi avata kollegan paikallisen aiheenäkymän. Tämän kohdistuksen lähteet ovat Brianin [täsmäytyskonfiguraatio](https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/config/tasmaytys.yaml) ja [kalenterin liitoskuvaus](https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/docs/kalenterin-liitos.md). Kalenteritapahtumaa ei yhdistetä automaattisesti `project_activity`- tai `sales_meeting`-tietueeseen. Brianin kalenterin liitos määrittelee nämä kohteet erilliseksi täsmäytykseksi, eikä tämä Aamudailyn toiminto tee sitä. Edellisen työpäivän tulos perustuu eilen päivitettyihin valmistuneisiin kirjauksiin ja aiempiin päiväkoosteisiin. Eiliset lupaukset ja esteet ovat tarkistettavia havaintoja. Käyttäjä kirjaa tämän päivän lupaukset, esteet ja tavoitteet. Käytettävissä oleva aika tarkoittaa kalenteritapahtumien jälkeen vapaaksi jääviä minuutteja. Valittujen töiden minuutit vähennetään tästä ajasta. Ylitys näytetään erikseen.

[Päivän päättäminen](polut/tyopaivan-paattaminen.md) vastaa kysymykseen, voiko työt lopettaa. Mukana ovat paikalliset avoimet työt, yksityisen Gitean paikallisesta kopiosta löytyvät muut tehtävät sekä aamun lupaukset ja esteet. Päivän kalenteri ja muut tarkistusta vaativat sitoumukset käydään illalla edelleen käsin läpi; kalenterin tapahtuma ei yksin kuittaa velvoitetta hoidetuksi. Tapaamisaikaa ei tulkita määräajaksi. Tänään erääntyvää tai myöhässä olevaa tehtävää ei voi siirtää pelkällä odottamisvalinnalla. Hoitaminen, vahvistettu vastuun siirto tai sovittu uusi aika ratkaisee velvoitteen tämän päivän osalta. Muut arvioimattomat työt voi jättää odottamaan yhdellä valinnalla.

Myönteinen tulos edellyttää, että kiireellisiä tai arvioimattomia asioita ei jää ja käyttäjä on tarkistanut vastaukset, toimitukset ja muiden työn esteet. Tulos koskee käyttäjän tarkistamia tietoja. Tyhjä lista ei yksin riitä. Valinnat eivät lähetä viestejä, siirrä määräpäiviä tai sulje lähdetehtäviä. Raportti ja huomisen suunnitelma eivät kuulu lopetusehtoon.

Selain lukee paikallisen kalenteripäivän tiedot pyynnöllä `GET /api/daily?date=YYYY-MM-DD`. `POST /api/daily` tallentaa suunnitelman ja tarkistuksen samaan päiväkohtaiseen SQLite-tietueeseen. Versioristiriita palauttaa tilan `409`. Muutos tarkistettavien asioiden joukossa nollaa yleiset kuittaukset näkymää avattaessa. Tiedot eivät päivity automaattisesti muilta laitteilta.

[Tallennuksen testit](../daily_test.go) ja [lopetusehtojen testit](../tests/evening.test.js) tarkistavat päiväkohtaisen tallennuksen, versiot ja kiireellisyysarviot.

## Paikallinen selainversio

### Kirjaukset

**Toteutettu ensimmäinen erä.** Sivupalkissa on yksi **Kirjaukset**-kohde Työnäkymän ja Omat kirjaukset -kohteen sijaan. Näkymä kokoaa omat aiemmat kirjaukset, versionoidut työtilakirjaukset, paikalliset tuntirunkojen luonnokset ja jo haetun kalenterikopion samaan hakutulosten listaan. Haku kattaa otsikon, tuloksen, jaettavan tekstin, lähdeotsikon, perusteen, päivämäärän, osallistujat, seuraavan teon, valmistumisehdon ja asiakas-, henkilö-, projekti-, tehtävä- sekä kohderekisterin tekstiarvot. Suodattimet kattavat tyypin, tilan, asiakkaan, henkilön, projektin ja päivän. Henkilösuodatin huomioi kalenteritapahtuman kaikki osallistujat. Kalenteritapahtuma merkitään tuloksessa **Kalenterivaraus**-tunnisteella. Samannimisiä tuloksia ei yhdistetä.

Tuloksen otsikko on avattava. Vanha oma kirjaus avautuu omassa alkuperäisessä editorissaan. Työtilatietue, kalenteritapahtuma ja tuntiluonnos avautuvat Kirjausten omassa tietonäkymässä, josta voi jatkaa tai tehdä uuden paikallisen kirjauksen. Takaisin kirjauksiin palauttaa haun ja rajaukset sekä kohdistaa aiemmin valitun tuloksen uudelleen. Suodattimet voi tyhjentää yhdellä toiminnolla. Tyhjä lista kertoo, ettei osumia löytynyt, ja tyhjä työtila neuvoo tallentamaan ensimmäisen havainnon, tehtävän tai lupauksen.

Aiempi yleinen sivupalkin lukumerkki poistettiin, koska sen laskenta ei kuvannut listassa näkyvien tulosten määrää. Tulosten määrä esitetään nyt suodatuksen yhteydessä. Näkymä käyttää paikallisia tietoja ja jo haettua kalenterikopiota. Kirjausten avaaminen ei käynnistä Google-, HubSpot-, Drive- tai Gitea-hakua eikä kirjoita lähteeseen.

`GET /api/workspace` palauttaa JSON-taulukon; `POST /api/workspace` luo tai päivittää yhden tietueen. Molemmat vaativat `X-Scratchpad`-istuntotunnisteen. Uuden tietueen versio alkaa arvosta 1. Päivitys käyttää luettua versiota ja ristiriita palauttaa `409`. Lähteen `sourceId`, `sourceTitle` ja `sourceVersion` lukitaan päivityksessä. Täysi kenttäluettelo, 11 kirjaustyyppiä, viisi täsmäytystilaa ja validoinnit ovat [workspace-tietueen sopimuksessa](tyonakyma.md).

`GET /api/workspace/calendar` lukee vain kalenterin SQLite-kopiota eikä käynnistä Google-pyyntöä. Selain yhdistää sen tuloksen `GET /api/state`-vastauksen vanhoihin kirjauksiin ja paikallisiin tuntirunkoihin. HubSpot-, Drive- tai Gitea-lähdehakua ei tehdä Kirjausten latauksessa.

Tapaamisen **Jatka kirjauksissa** tallentaa tapaamiskirjauksen ensin paikallisella `/api/save`-reitillä ja avaa sen Kirjauksissa. **+ Tehtävä** luo erillisen versionoidun työtilatietueen. Tämä on paikallinen pivot; se ei julkaise tapaamista tai muuta HubSpotia.

Muistiinpanon, tapaamisen ja työtilan editorit käyttävät yhteistä valitun tekstin jatkotoimintoa. Valittu lause viedään lähteen päälle avautuvaan lomakkeeseen tehtävää, lupausta, puheenaihetta, korjausehdotusta, asiakirjaluonnosta tai tuntirunkoa varten. Lomakkeen tallennus luo lähteeseen viittaavan erillisen paikallisen tietueen. Paluu säilyttää lähteen ja tekstivalinnan. Tapaamisen yksityisistä huomioista sallitaan vain tehtävä, lupaus ja puheenaihe, eikä yksityistä tekstiä kopioida muiden tyyppien luonnoksiin. Korjaus- ja asiakirjatietueet ovat ehdotuksia; tuntitietue on luonnos. Tämä toiminto ei julkaise tietoja ulkoiseen järjestelmään.

Kirjausten haku- ja suodatuslogiikkaa kattavat lähdekoodin käyttöliittymätestit. Latenssin, kadenssin ja pivotoinnin vertailumittauksia ei ole dokumentoitu tuloksina. Ehdotetut 100 ms näkyvälle muutokselle, 200 ms paikalliselle tallennuskuittaukselle, viidelle kierrokselle kymmenessä sekunnissa ja alle sekunnin pivotille ovat hyväksymistavoitteita. Ne eivät ole mitattuja suoritusarvoja. Drive-julkaisun v3 7,87 s ja v2:n palautumisen sisältävä 117,65 s ovat eri tapahtumien havaintoja, eivät vertailupari.

Selain muodostaa listan muistissa SQLite-tietojen pohjalta. Saman tietueen samaan versioon perustuva luonnos näytetään tallennetun rivin paikalla. Uusi työtilaluonnos saa hakuun oman luonnosavaimensa. Alkuperäisen tuntirungon ja siitä tehdyn erillisen kirjauksen välille jää lähdeviite. Tuloksia ei yhdistetä otsikon perusteella. Haku ja valinta säilyvät näkymää vaihdettaessa saman istunnon aikana. Hakusanaa ei lisätä osoitteeseen.

### Navigaatio ja toimintopainikkeet

Sama päävalikko palvelee leveää ja kapeaa näyttöä. Päivä, Kirjaaminen ja Ihmiset kokoavat toisiinsa liittyvät reitit. Tuntikirjaukset ja Oma Drive säilyvät suorina valintoina. Valittu reitti merkitään attribuutilla `aria-current="page"`. Enintään 800 CSS-pikselin leveydessä Valikko-painike näyttää tekstilliset valinnat ja kertoo aukiolon attribuutilla `aria-expanded`. Esc palauttaa kohdistuksen painikkeeseen. Aamudailyn päivämäärä ja vaihtopainikkeet rivittyvät erikseen.

Selainversio käyttää Työtila-valikossa selaimen details-elementtiä. Se kokoaa asennuksen, päivitykset, version, yhteydet ja varmistuksen. Offline-valmius, odottava päivitys ja päivitysvirhe näkyvät suljetun valikon ulkopuolella. Tapaamislomakkeen tyhjennyksen voi perua saman näkymän aikana ennen uutta muokkausta. Peruminen palauttaa kentät paikalliseen luonnokseen. Se ei vie tietoja ulkoiseen palveluun.

### Tilan palaute

Selain käyttää yhteistä `window.scratchStatus.render(host, {state, message, action, detail})`-esitystä paikallisen tallennuksen, odottavan toiminnon, etäkuittauksen ja virheen näyttämiseen. Tilat ovat `saved`, `pending`, `confirmed`, `error`, `unknown` ja `idle`. Käyttäjälle näkyvä viesti kuvaa vaikutuksen ja seuraavan teon; vapaaehtoiset lisätiedot ovat avattavassa kohdassa. Luonnoksen tila sidotaan sen avaimella vastaavaan editoriin, joten toisen luonnoksen tallennus ei kuittaa väärää näkymää.

Kalenterin avaaminen ja päivän vaihto lukevat paikallista kopiota. Vain **Päivitä kalenteri** tekee lähdehaun. Näkymä näyttää viimeisen onnistuneen haun ajan; haun epäonnistuessa se kertoo, näytetäänkö aiempi paikallinen kopio, ja tarjoaa uuden yrityksen seuraavaksi teoksi. Lataamattomalle päivälle ei väitetä, ettei tapahtumia ole.

Odoon tuntitoiminnossa erotetaan esikatselu, epäselvä lähetys ja vastaanottajan kuittaus. Epäselvässä tilassa käyttäjää ohjataan tarkistamaan kohde ennen uutta lähetystä. Projektien ja tehtävien luettelon päivitys kertoo onnistuneen päivityksen ajan, jos paikallinen kopio on tiedossa. Drive-editori näyttää samalla tavalla paikallisen luonnoksen, Giteaan arkistoidun version ja Google Docsin julkaisukuittauksen. Jos julkaisu saattoi onnistua mutta kuittaus puuttuu, viesti neuvoo tarkistamaan kohteen haulla ennen uutta julkaisua. Paikallinen tallennus ei ole ulkoinen kuittaus.

### Käytettävyyskatselmuksen jatkoehdotukset

Seuraava mittaus on ehdotus. Valitun tekstin yhteinen jatkotoiminto ja tilan palautteen erottelu on toteutettu edellä; vertailukokeen tuloksia ei ole vielä todennettu.

- Vertaa nykyistä ja uudistettua polkua samalla aineistolla. Mittaa näkyvän palautteen, SQLite-tallennuksen ja etäkuittauksen viiveet erikseen. Laske onnistuneet kirjaa–muuta–löydä-kierrokset viidessä minuutissa sekä jatkotoimeen käytetty aika ja toimintojen määrä. Kysy käyttäjältä, mistä tieto löytyy ja kuka sen näkee.

[Asennus ja käyttäjän ohje](../README.md) kuvaa ajettavan version. Seuraava vertailu erottaa paikallisen toteutuksen tavoitetilasta. Go-palvelu tarjoaa HTML:n samasta osoitteesta kuin paikalliset toiminnot. Selain lukee työtilan käynnistyksessä. Haku ja luonnoksen muokkaus tapahtuvat selaimessa. SQLite tallentaa kirjauksen ja sen version samassa tapahtumassa. Virhe vanhalla versiolla jättää tietokannan ennalleen.

| Toiminto | Toteutus | Raja |
|---|---|---|
| [Työpäivän aloittaminen](polut/tyopaivan-aloittaminen.md) | Aamudaily näyttää pääkalenterin valitun työpäivän tapahtumat SQLite-välimuistista sekä edellisen työpäivän paikalliset lupaukset ja esteet. | Osallistujan sähköposti kohdistetaan erikseen henkilön ja yhteyshenkilön sähköpostiin. Projektiin tai myyntitapaamiseen ei tehdä automaattista liitosta. |
| [Työpäivän päättäminen](polut/tyopaivan-paattaminen.md) | Tarkistaa paikallisesti kirjatut tänään erääntyvät ja myöhässä olevat kiireelliset velvoitteet, vastaukset, toimitukset ja esteet. | Kalenteritapahtumat ja kirjaamattomat sitoumukset tarkistetaan käsin. Ei pakollista yhteenvetoa tai huomisen suunnitelmaa. |
| [Tuntikirjaukset](polut/tuntikirjaukset.md) | Päivän luonnos säilyy omalla laitteella. | Käyttäjä kirjaa toteuman Odoohon 1.1.2027 alkaen. |
| Kesken jääneen työn jatkaminen | Paikalliset kirjaukset sekä valinnainen Gitean tehtävän avaus ja jatkotoimen lähetys. | Gitean lista käyttää olemassa olevan ytimen paikallista hakua. Se ei ole koko kehityssalkun luettelo. |
| Tapaamisen kirjaaminen ja asiakastiedon korjaaminen | Käyttäjä valitsee sisällön ja tarkistaa ehdotuksen paikallisesti. | Sovellus ei sisällä Brianin tai HubSpotin verkkoliitäntää. |

### Paikallisen asiakkaan sopimus

Selain hakee kirjaukset ja käynnistyskohtaisen tunnisteen pyynnöllä `GET /api/state`. Tallennus käyttää pyyntöä `POST /api/save` ja otsaketta `X-Scratchpad`. Uusi kirjaus saa palvelimelta avaimen ja version. Muokkaukseen kuuluu luettu versio. Ristiriita palauttaa tilan `409`.

Gitean yhteys valitaan käynnistyksessä. Selain ei voi vaihtaa suoritettavaa ohjelmaa tai osoittaa omaa tietovarastoa. `GET /api/brain` luettelee paikalliset tehtävät. `POST /api/brain/resume` sitoo luetun tehtävän ja etäversion paikalliseen lähdeviitteeseen. `POST /api/brain/checkpoint` muodostaa saman tapahtumatunnisteen samasta tehtävästä, pohjaversiosta ja sisällöstä. Uusinta saa uuden pyyntötunnisteen. Vain varmennettu kuitti osoittaa etätallennuksen.

## Toteuman vertailu

Seuraava taulukko kuvaa aiempaa Mac-pilottia ennen selainversion toteutusta.

| Polku | Pilotin havainto | Tavoitteesta puuttuu |
|---|---|---|
| [Kesken jääneen työn jatkaminen](polut/kesken-jaaneen-tyon-jatkaminen.md) | Mac-pilotissa kahden tehtävän sisältö ja offline-kopion valmistumisehto palautuivat. Selkokieliset kuvaukset on sidottu esimerkkitehtäviin. | Dynaaminen lista, korttikohtainen virheenkäsittely, selaimessa tallennus ja jatkaminen toisessa sovelluksessa. |
| [Asiakastapaamisen kirjaaminen](polut/asiakastapaamisen-kirjaaminen.md) | [Lähdesovitin][lahde] ei lue tapaamisia. Goldin skeemassa ei ole muistiinpanotekstiä. | Kohdistus, sisäisen kentän päivitys ja uudelleenluku käyttäjän liitännällä. |
| [Asiakastiedon korjaaminen](polut/asiakastiedon-korjaaminen.md) | Paikallinen vertailu erottaa maat. [Brianin muutos][maa] on erillinen. | Luvitetun haun ja masterin korjauksen yhteinen koe. |

## Avoimet ratkaisut

Ensimmäisen jakelun avoimet kohdat ja todentaminen on koottu [kollegajakeluun](kollegajako.md).

Selvitettäväksi jää, riittääkö tiimille linkki HubSpotin tapaamiseen vai tarvitaanko sisällön hakua Brianista. Lähdelinkki riittää kuvattuun kirjaamiseen. Selainkuljetus ja luettelointi ovat ehdotuksia. Palautus samalla Macilla ei osoita palautumista laitteen menetyksestä. Polut eivät määrää jakelukanavaa tai uusia hyväksyjiä.
[adapteri]: https://github.com/Gapps-Oy/brian/issues/31
[design]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/docs/tekninen-design.md
[hubspot]: https://developers.hubspot.com/docs/api-reference/legacy/crm/activities/meetings/guide
[kentat]: https://github.com/Gapps-Oy/brian/issues/48
[lahde]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/docs/lahteet/hubspot.md
[luvitus]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/docs/luvitus.md
[maa]: https://github.com/Gapps-Oy/brian/pull/69
[masterit]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/config/masterit.yaml
[matriisi]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/config/luvitus.yaml
[ohje]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/AGENTS.md
[polut]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/docs/polut/README.md
[saannot]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/config/tasmaytys.yaml
[skeema]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/komponentit/bigquery/skeemat/gold_core/sales_meeting.json
[yritys]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/komponentit/bigquery/skeemat/gold_core/organization.json

## Jälkikäteinen tuntikirjaus ja kuittaus

Lisäys aiempaan [tuntien valmisteluun](polut/tuntikirjaukset.md#jälkikäteinen-kirjaus-scratchpadista). Työn aikana pysyvä tila on paikallisessa SQLitessä. Tuntirivi on versioitu `workspace_records`-tietue. Käyttäjä käynnistää jokaisen verkkotoimen itse. Taustalähetystä ei ole.

- `GET /api/odoo/day?date=YYYY-MM-DD` lukee kirjautuneen käyttäjän päivän rivit testiyhdyskäytävästä. `GET /api/hour-commit` lukee paikalliset kuitit. Molemmat ja alla oleva POST edellyttävät istuntotunnistetta.
- `POST /api/hour-commit` ottaa kentät `id`, `version` ja `action`. Esikatselu (`preview`) käyttää tallennetun tuntirivin päivää, toteutuneita minuutteja, työkuvausta (`body`) ja `odoo_test`-viitteitä (`project`, valinnainen `task`). Tunnisteet ovat positiivisia kokonaislukuja merkkijonoina. Apuri kutsuu `odoo_preview_timesheet`-työkalua. Tulos on valmis (`ready`) tai estetty (`blocked`).
- Erillinen `commit` vaihtaa saman version tilan atomisesti valmiista odottavaksi (`pending`) ja säilyttää lähetettävän sisällön ennen verkkokutsua. Apuri esikatselee rivin uudelleen ja vertaa työntekijää, yhtiötä, kohdetta ja sisältöä aiempaan esikatseluun. Se käyttää tuoretta esikatselutunnistetta kerran kutsussa `odoo_create_timesheet`.
- Paluuluku `odoo_list_my_timesheets` vertaa päivää, projektia, tehtävää, minuutteja, kuvausta ja tiedossa olevaa rivitunnistetta. Vain yksiselitteinen osuma tuottaa tilan `confirmed`. Kuitti sisältää kentät `id`, `version`, `status`, `message` ja `odooId`. SQLite-taulu `hour_commit_receipts` säilyttää myös päivitysajan ja alkuperäisen lähetyssisällön.
- Jos yhteys katkeaa tai prosessi sammuu lähetyksen aikana, `verify` tarkistaa alkuperäisen version vain lukemalla. Odottavaa tai vahvistettua riviä ei lähetetä uudelleen muokkauksenkaan jälkeen. Puuttuva tai monitulkintainen osuma jää odottamaan selvitystä.

[Toteutuksen vertailu vaatimuksiin](tuntikirjauksen-todennus.md)

## Kuukauden paikallinen projektien ja tehtävien täsmäytys

`POST /api/odoo/match` käyttää kuukauden ja luonnosversioiden lisäksi valinnaista kenttää `offline`. Verkkoajossa lukuapuri hakee projektit ja tehtävät käyttäjän pyynnöstä. SQLite-taulu `odoo_catalog_cache` sisältää kuukauden hakusanat, testilähteen vastauksen ja päivitysajan. Kun `offline` on tosi, palvelu tarkistaa hakujen kattavuuden ja ohittaa apurin. Molemmissa tapauksissa SQLite yhdistää tallennetut projektit niiden avoimiin tehtäviin projektitunnisteella. Suljetut ja toiseen projektiin kuuluvat tehtävät jäävät pois.

Aiemman kohdistusmuistion yksilöity tilaus-, projekti- ja tehtäväviite voi erottaa saman asiakkaan samannimiset tehtävät. Vertailu tarkistaa lisäksi asiakkaan nimen, työn yhteisen sanan ja viitteen ehdollisuuden. Lyhenne on vain hakuvihje. Tulos on alustava testilähteinen ehdotus. Käyttäjän muistiinpano, omat kentät ja toteuma säilyvät.

Päiväkohtaiset tulokset, versiot ja lukumäärät tallennetaan `odoo_match_results`-tauluun samassa transaktiossa luonnosmuutosten kanssa. Ristiriitainen versio keskeyttää tallennuksen. Sama tulos ei kasvata luonnoksen versiota. Täsmäytys ei käynnistä tuntien kirjausta.

## Työn tarkoitus ja laskutettavuus

Tämä laajennus täydentää asiakaskohtaista hakua. Uusi paikallinen painike käyttää `/api/local-match`-reittiä. Aiemman `/api/odoo/match`-reitin kuukausikohtainen aineisto ei yksin kata sisäisiä projekteja.

- `POST /api/local-catalog` lukee käyttäjän pyynnöstä projektit ja avoimet tehtävät sivutettuina. Projektin ja tehtävän suhde tarkistetaan. Molemmat tilannekuvat vaihdetaan samassa SQLite-transaktiossa. Haku ei kirjoita Odoohon.
- Kalenteripäivän käsittely päivittää paikallisen tapahtumatunnisteen, päivän, otsikon, osallistujien verkkotunnukset ja tiedon myyntiosuudesta. Tapahtuman koko kuvausta ei säilytetä tätä varten. Toistuva tapahtuma tunnistetaan kalenterilinkin sarjatunnisteesta. Puuttuva tai epävarma linkitys ei tuota sarjapäätöstä.
- `POST /api/local-match` tarkistaa lähdeversiot ja sovittaa päiväluonnosten rivit paikalliseen luetteloon. Aiemmat tilaus- ja projektiviitteet, asiakas, työn tarkoitus, kalenteriyhteys ja avoimet tehtävät tukevat ehdotusta. Severa-numero projektin nimessä tukee paikallista vastaavuutta. Käytössä ei ole yleistä Severa-migraatiokarttaa. Ristiriitainen asiakasviite jätetään auki.
- `POST /api/local-decision` tallentaa päätöksen ja laskee kuukauden uudelleen. Tapahtumakohtainen päätös on etusijalla, sen jälkeen sarja ja sama normalisoitu otsikko. Poistunut kohde jää tarkistettavaksi. `GET /api/local-match?month=YYYY-MM` palauttaa tallennetut tulokset vain voimassa oleville luonnosversioille.
- Projektin puuttuminen ja tehtävän puuttuminen ovat eri asioita. Projektitasoinen ehdotus ei tarkoita, että Odoo hyväksyy kirjauksen ilman tehtävää. Tuntien jälkikäteinen kirjaus säilyy erillisenä.

Työn tarkoitus ja laskutettavuus ovat erillisiä muuttujia. Laskutettavuus on aluksi tuntematon. Se kuvaa käyttäjän luokitusta ennen laskutusta. Toteutunut laskutus edellyttäisi erikseen laskurivitietoa.

| Mittari | Osoittaja | Nimittäjä |
| --- | --- | --- |
| Sisäisen työn laskutettava osuus | Laskutettavat sisäiset minuutit | Sisäiset toteutuneet minuutit, joiden laskutettavuus tunnetaan |
| Asiakastyön laskuttamaton osuus | Laskuttamattomat asiakastyön minuutit | Asiakastyön toteutuneet minuutit, joiden laskutettavuus tunnetaan |

Sisäinen tarkoittaa näissä suhdeluvuissa nimenomaista Sisäinen-luokkaa. Oppiminen, esimyynti, markkinointi ja hallitut palvelut ovat taulukossa erillisiä. Puuttuva toteuma ja tuntematon laskutettavuus raportoidaan erikseen. Nollanimittäjällä osuutta ei esitetä. Kalenterivarauksia ja johdettuja tuntiluonnoksia ei summata mukaan päiväluonnosten toteumiin.

## Yhtenäinen työn jatkaminen

Päivän näkymä, aamudaily ja iltatarkistus yhdistävät paikalliset kirjaukset sekä työnäkymän tehtävät ja lupaukset. Työnäkymän tunniste saa lukumallissa etuliitteen `workspace:`. Lähteen tunniste ja versio säilyvät. Aihe ei ole yhdistämisavain.

SQLite-taulu `workspace_progress` säilyttää tehtävän tai lupauksen tilan, määräpäivän ja avoimen kysymyksen. Päivitys kuuluu samaan transaktioon kuin versioitu kirjaus ja historia. Ilman tilariviä aiempi työ on kesken ilman määräpäivää. Kirjauspäivä ei määrää kiireellisyyttä. Päivän kuittaus koskee tarkastettua versiota ja jättää tehtävän tilan ennalleen. Tuntirivit jäävät erilleen.

## Odotan vastausta ja työn riippuvuudet

Kollegan kysymys on paikallinen, versioitu `items`-kirjaus lajia `waiting`. Henkilö ja kysymys tallentuvat kenttiin `target` ja `body`. `wait_answers` säilyttää alkuperäisen kirjausajan, vastauksen ja vastausajan. Kirjausaika ei osoita viestin lähettämistä. `wait_links` yhdistää kysymyksen nollaan tai useampaan tehtävään tai omaan lupaukseen. Työnäkymän tunniste käyttää samaa `workspace:`-etuliitettä kuin päivän näkymä. Yhteys lähdedokumenttiin ei muodosta odotusta.

Kysymys, linkit ja versiohistoria kirjoitetaan samassa SQLite-transaktiossa. Virheellinen kohde keskeyttää tallennuksen ja vanha versio palauttaa ristiriidan. Odotus lasketaan avoimista linkitetyistä kysymyksistä. Yhteen vastaukseen liittyvät työt vapautuvat, jos muita avoimia kysymyksiä ei ole. Työn oma tila, määräpäivä ja alkuperäinen lähde säilyvät. Vastaus säilyy käsitellyissä asioissa. Vastauksen poistaminen ja tallennus avaa kysymyksen uudelleen.

Aamudaily näyttää odotuksen ja estää ajan varaamisen odottavalle työlle. Aiempi varaus jää talteen ja poistuu laskennasta odotuksen ajaksi. Päivän päättäminen tarkistaa myös odottavien töiden määräpäivät. Kalenteri liittää avoimen kysymyksen täsmälleen vastaavaan osallistujan sähköpostiin paikallista päivää luettaessa. Nimiavain toimii vain kollegan näkymässä. Toiminto ei hae tai lähetä viestejä eikä edellytä ulkoista palvelua.

## Oman työpäivän ennakointi

Aamudaily laskee arvion selaimessa valitun päivän paikallisesta kalenterikopiosta, tehtävistä, lupauksista ja avoimista riippuvuuksista. Laskenta käyttää samaa kalenterivastausta kuin tapaamislista. Käyttäjän käynnistämä päivitys, näkymän avaaminen ja työaikojen tai varausten muuttaminen päivittävät arvion. Taustahakua ei ole.

Työajan rajat ovat muokattavat. Oletus on 9–17 selaimen paikallista aikaa. Tänään laskenta alkaa aikaisintaan kuluvasta hetkestä seuraavaan täyteen minuuttiin pyöristettynä. Työaikaan rajatut aikavaraukset yhdistetään ennen vähentämistä. Koko päivän merkinnät ilmoitetaan erikseen. Kalenterikopio ei kerro varmasti, estääkö jokainen tapahtuma muun työn. Käyttäjä voi pienentää työaikaa esimerkiksi taukojen vuoksi.

Päiväkohtaiset kentät `workStart` ja `workEnd` tallentuvat aamun suunnitelmaan SQLiteen. Aiempi `availableMinutes` on valinnainen enimmäisaika, myös nolla on sallittu. Käytettävä aika on pienempi kalenterin vapaasta ajasta ja omasta rajasta. Ilman varmennettua kalenterikopiota käytetään vain annettua rajaa ja välien pituudet jäävät tuntemattomiksi. Johdettua ennustetta ei tallenneta.

Aloitettavissa olevat tehtävät ja omat lupaukset järjestetään määräajan ja valinnan mukaan. Työ voi mahtua päivän kokonaisaikaan mutta vaatia ensimmäistä vapaata väliä pidemmän jakson. Avoin vastaus estää työn varaamisen. Myöhästyminen, puuttuva varaus tai kesto, odotus ja erääntyvien töiden yhteinen aikavaje näkyvät erikseen. Arvio ei siirrä määräaikoja, varaa kalenteria tai kirjaa toteutuneita tunteja. Havaituista kestoista oppiminen kuuluu myöhempään vaiheeseen.

## Havaintoihin perustuva oppiminen

Tämä vaihe toteuttaa edellä myöhemmäksi kuvatun kestoista oppimisen. Havaintoyksikkö on yhden tehtävän tai oman lupauksen aktiivinen työjakso yhden päivän aikana. Käyttäjä kokoaa saman päivän jaksot yhteen ja nimeää vertailukelpoisen työtyypin itse. Työn otsikkoa tai asiakasta ei käytetä luokitteluun.

Aamun työtyyppi on kentässä `morning.groups`. Päivän tarkistuksen tallennus säilyttää käyttäjän antamat aktiiviset minuutit, työtyypin ja silloin tiedossa olevan valitun työn arvion profiilin SQLite-kannan `daily_state`-rivillä kohdassa `evening.observations`. Korjaus korvaa saman päivän saman työn havainnon. Tyhjä minuuttikenttä poistaa sen. Tallennus käyttää päivän version tarkistusta. Pelkkä luonnos, odotus, kalenterivaraus tai laskutustieto ei tuota havaintoa. Odoohon ei kirjoiteta.

Aamudaily lukee paikallisesti vain suunnittelupäivää edeltävät viimeistään tänään tallennetut päiväkohtaiset havainnot reitiltä `GET /api/observations?before=YYYY-MM-DD`. Sama rajaus toimii selaimen SQLite-sovittimessa. Vertailu ohittaa reunavälit ja kirjainkoon. Hyväksytty kesto on 1–1440 kokonaista minuuttia. Vähintään kolmesta kestosta tarjotaan lähimpään minuuttiin pyöristettyä mediaania. Kolme on ensimmäisen ehdotuksen toteutusraja. Se ei takaa ennustetarkkuutta.

Arvion osuvuutta kuvaavat parien määrä, toteuman ja arvion erotuksen mediaani sekä itseisarvojen mediaani. Ilman arviota mitattu työ vaikuttaa vain kestoon ja havaintomäärään. Käyttäjä päättää ehdotuksen käytöstä. Todellinen ennustetarkkuus jää mitattavaksi aineiston karttuessa.

### Valittujen töiden yhteiskeston ennuste

[Aamudaily](polut/tyopaivan-aloittaminen.md) muodostaa ennusteen valituista aloitettavissa olevista tehtävistä ja omista lupauksista. Valmiit, valitsemattomat ja vastausta odottavat työt jäävät pois. Jokaisesta mukaan tulevasta työtyypistä vaaditaan vähintään kolme aiempaa havaintoa. Jos ehto ei täyty, näkymä kertoo puuttuvat työtyypit tai havaintomäärät. Osittaista summaa ei näytetä.

Selain arpoo paikallisesti 1 000 kertaa kullekin työlle yhden saman työtyypin toteutuneen keston palauttaen. Kierroksen kestot lasketaan yhteen. Järjestettyjen summien 500. ja 850. arvo antavat tyypillisen ja varovaisen arvion. Kiinteä satunnaissiemen vakauttaa tuloksen. Samantyyppisille töille arvotaan omat kestot, mutta yhteinen havaintoaineisto lasketaan vain kerran. Laskenta olettaa työjaksojen kestot riippumattomiksi. Pieni aineisto voi jättää harvinaiset pitkät jaksot kokonaan pois.

Varovaista arviota verrataan päivän käytettävissä oleviin minuutteihin. Tulos kuvaa aktiivista työaikaa. Se ei ennusta valmistumiskellonaikaa eikä huomioi työjaksojen sijoittumista vapaisiin väleihin. Käyttäjän varaukset säilyvät erillään. Ennuste lasketaan muistissa SQLite-havainnoista ilman verkkokutsuja tai uusia pysyviä tietoja.

## Macin itsenäinen ensikäyttö ja yhteyksien hallinta

[Käynnistin](mac-asennus.md) valitsee työtilan ennen palvelun käynnistämistä. Tyhjä nimi säilyttää aiemmat oletuspolut. Nimetty työtila käyttää olemassa olevaa profiilieristystä. Käynnistys luo uuden selainistunnon. Profiilin nimi ei todenna henkilöä. Käyttöjärjestelmän käyttäjätili rajaa pääsyn paikallisiin tiedostoihin.

Käynnistimen tiedostovalinta välittää Google-työpöytäasiakkaan asetukset niputetulle Python-apurille. Se tarkistaa asiakaskentät ja Googlen päätepisteet, poimii sallitut kentät ja vaihtaa asetustiedoston atomisesti oikeuksin 0600. Virheellinen tiedosto ei korvaa aiempaa. Asetusten tuonti ei avaa verkkoyhteyttä eikä anna käyttöoikeuksia. Asiakastiedosto tarvitaan organisaatiolta.

[Yhteydet](polut/yhteydet.md) lukee istunnon ja X-Scratchpad-otsakkeen suojaamasta GET /api/connections -reitistä kunkin apurin saatavuuden, asetuksen ja paikallisen valtuutustiedoston olemassaolon. Tarkistus ei lue salaisuuksia selaimeen eikä testaa verkkopalvelua. Näkymä päivittyy avattaessa, selaimeen palattaessa ja käyttäjän pyynnöstä. POST /api/connections/{provider}/disconnect hyväksyy vain tunnetun palvelun, käyttää samaa lukkoa kuin kirjautuminen ja poistaa vain kyseisen profiilin kyseisen palvelun paikallisen valtuutustiedoston. Se ei peru etävaltuutusta eikä tyhjennä SQLitea.

Odoo-apuri erottaa paluuportin varausvirheen yhteysvirheestä. Yhdyskäytävän nykyinen asiakasrekisteröinti edellyttää porttia 18766. Kirjautumista ei ohjata toisen sovelluksen paluuosoitteeseen.

## Työn säilyminen ja palautus Macilla

[Palautuspolku](polut/tyotilan-palautus.md) käyttää paikallista istuntoa ja X-Scratchpad-otsaketta. Käyttäjä käynnistää molemmat toiminnot. Varmistus ei käynnistä lähteiden päivitystä, tuntien kirjausta eikä julkaisua.

- POST /api/recovery/export odottaa käyttöliittymässä tämän välilehden luonnosjonon valmistumista. Tallennusvirhe tai keskeneräinen Drive-muutos estää onnistumiskuittauksen. SQLite Backup API lukee vahvistetun kannan tapahtumalokeineen. Palvelu tarkistaa ydintaulut, vaaditut sarakkeet ja SQLite quick_check -tuloksen yksityisestä väliaikaisesta kopiosta. Selain tarkistaa siirron pituuden. Tarkistus ja käyttäjän lataus ovat eri vaiheita.
- POST /api/recovery/restore vastaanottaa käyttäjän oman Mac-varmistuksen tavujonona. Palautus tarkistaa lähteen ja kohteen. Se siirtää yksittäisen profiilin Gitea-osoitteen uuden profiilin nimelle vain kohdekannassa. Ristiriitaiset profiiliasetukset hylätään. Valmis datahakemisto siirtyy samalla levyllä uuteen nimettyyn profiiliin. Nykyinen työtila ja sen istunto pysyvät käytössä uudelleenkäynnistykseen asti.
- Varmistus sisältää SQLiteen tallennetut lähdekopiot, versiot, luonnokset ja kuitit. Valtuutustiedostot ja Git-objektit eivät sisälly siihen. Tarkistus ei todenna tiedoston alkuperää. Palauta vain oma varmistus.

Kaatumiskoe kattaa keskeytetyn tapahtuman ja saman version rinnakkaisen tallennuksen. Sivumäärärajan avulla toistettu SQLite-täyttymiskoe varmistaa, että epäonnistunut kirjoitus säilyttää viimeisen kuitatun luonnoksen. Palautustestit kattavat katkenneen tiedoston, nimiristiriidan, istuntotunnisteen, profiilin asetukset ja avoimen kannan varmistuksen.

## Yhteisen Chrome-version paikalliset käyttäjäpolut

[Toteutus ja koetulokset](chromeos.md#asenna-ja-jatka-työtä-selaimessa). Selain näyttää asennuspainikkeen saatuaan Chromen asennustapahtuman. Käyttäjä käynnistää asennuksen. Ohjelmaversion päivitys odottaa vanhan työtilan sulkemista.

Tapaaminen ja asiakastiedon tarkistus käyttävät samoja lomakkeita Macissa ja PWA:ssa. SQLite tallentaa erilliset luonnokset avaimilla `meeting` ja `correction`. Kirjaukset yhdistää vanhat omat kirjaukset, selaimeen jo haetut kalenteritapahtumat, tuntirunkojen luonnokset ja paikalliset työtilarivit yhteen hakuun. Vanhan kirjauksen otsikosta avataan sen alkuperäinen editori; paluu palauttaa Kirjausten hakutilan. Lähde avataan lukutilassa. Johdannainen viittaa siihen tunnisteella ja versiolla. Tapaamisesta johdettavan tuntirivin työkuvaus saa vain jaettavan tekstin. Ilman jaettavaa tekstiä kuvaus jää tyhjäksi. Sama rajaus koskee HubSpot-, asiakirja- ja Gitea-luonnoksia.

Jokainen välilehti käsittelee itse avaamansa Drive- ja muistiinpanolinkit. BroadcastChannel reitittää tietokantapyynnöt ja niiden tulokset yhteiseen työntekijään sekä ilmoittaa Kirjaukset-näkymälle paikallisista tallennuksista, jotta sen lista voidaan ladata uudelleen. Ohjauksen kuittaus ei vahvista ulkoisen tiedoston hakua. Muu käyttöliittymän tila ei päivity välilehtien välillä reaaliajassa.

Valinnaisen Mac-sovittimen sallittuihin reitteihin kuuluu POST /api/connections/odoo. Reitti vaatii istunnon ja X-Scratchpad-otsakkeen. Käyttöliittymä näyttää kirjautumisen vain paikallisessa osoitteessa, koska OAuth-paluuportti 18766 on käyttäjän laitteella. Google-työpöytäkirjautuminen, Mac-varmistuksen vienti ja tuntien lähetys pysyvät tämän reittijoukon ulkopuolella.

### Selainyhteydet

Oletuskoonti käyttää `chromeos/services.js`-reititystä. Selain sitoo Google-tilin varmennettuun sub-tunnisteeseen, Odoo-tilin yhtiön ja käyttäjän tunnistepariin sekä Gitean osoitteeseen ja repon tunnisteeseen. Sidokset ja haettu työaineisto sisältyvät SQLite-varmistukseen. Käyttöavaimet ja OAuth-istunnot jäävät muistiin. Uusi ikkuna edellyttää uutta yhteyttä. Työtilan avaaminen ja aamudailyn lukeminen eivät käynnistä verkkohakuja.

Google Identity Services antaa lyhytikäisen käyttöoikeuden. Kalenteripäivän rajat lasketaan Europe/Helsinki-ajassa. Docs-kirjoitus tarkistaa Drive-version ja Docs-revision, lähettää muutoksen requiredRevisionId-ehdolla ja lukee tekstin uudelleen. Julkaisu on rajattu yksivälilehtiseen tekstiin. Gitean Contents-rajapinta tallentaa tekstin tai luonnoksen ja metatiedot yhdessä commitissa. Google-versio ja Git-commit ovat eri tunnisteet.

Odoo käyttää kertakoodia, tilaparametria ja PKCE S256 -tarkistusta. Service worker ohittaa kirjautumisen paluupolun. Suora CORS-esikysely palautti 403 ja paikallinen Gitea 405. `scripts/serve-web.mjs` välittää vain kiinteän testiyhdyskäytävän koodinvaihdon ja rajatut MCP-haut, yhden rivin esikatselun ja esikatselutunnisteeseen sidotun tuntikirjauksen sekä valinnaisen Gitea-arkiston rajatut pyynnöt. Käyttäjäkohtaisia tunnuksia ei tallenneta palvelimelle. [Käynnistys ja koetulokset](chromeos.md#käynnistä-selainversio-ilman-macia).

## Käyttäjäkohtainen täsmäytys ja julkaiseminen

Macissa ensimmäinen onnistunut luettelopäivitys sitoo työtilan SQLite-taulun `odoo_owner` Odoo-testin yritykseen, käyttäjään ja työntekijään. Tunnisteet tarkistetaan samassa tapahtumassa kuin luettelon kirjoitus. Ristiriita peruu tapahtuman. Nimenmuutos ei vaihda omistajaa. Aiemman version paikalliset päätökset säilyvät samassa työtilassa. Niiden tekijää ei voi todentaa takautuvasti. Päivitä vanha kanta alkuperäisen käyttäjän tilillä ennen julkaisua. Ennen sidosta syntynyt epäselvä lähetys tarkistetaan suoraan Odoosta.

Selainversiossa yrityksen ja käyttäjän sidosta täydentää työntekijätunniste. Kuukausilähde sisältää omistajan. Päätökset erotellaan kolmen tunnisteen perusteella. Aiemman nimettömän välimuistin päätöksiä ei sovelleta tunnistettuun luetteloon. Päätös rajataan ensin yksittäiseen työhön, sitten sarjaan ja lopuksi samankaltaiseen työhön. Laajemman valinnan tallennus poistaa kyseiseltä riviltä syrjäyttävät suppeammat valinnat.

Mac käyttää kuittitaulua. Suorassa selainversiossa Web Locks sarjallistaa lähetykset ja SQLite säilyttää rivin version, omistajan, sisällön ja tilan avaimella `odoo-receipts`. Esikatselu ja lähetys tarkistavat Odoo-profiilin sekä tuoreen esikatselun. Selain tallentaa epäselvän tilan ennen luontikutsua ja palautuneen rivitunnisteen heti vastauksen jälkeen. Päivän takaisinluku vertaa kuvausta, päivää, minuutteja, projektia, mahdollista tehtävää ja saatua rivitunnistetta. Vain yksi osuma vahvistaa kuitin. Tarkistus ei luo uutta riviä. Vanhan varmistuksen palautus ei takaa ajantasaista kuittia. Tarkista silloin myös Odoon omat rivit.

## Toistettava selainjulkaisu

Aja puhtaan main-haaran juuresta `python3 scripts/release-web.py v0.2.0-rc.2 ../julkaisu` uudella kohdehakemistolla. Käytä README:n testiympäristöä, Node.js 26:ta ja Go-moduulin mukaista Go-versiota. Päivitä seuraavaa julkaisua varten CHANGELOG.md:n ensimmäinen otsikko. Valinnalla `--publish` komento tarkistaa myös GitHubin main-kärjen ja luo GitHub CLI:llä samasta commitista esijulkaisun.

Koonti purkaa Gitin lähdearkiston, poistaa Scratchpadin käyttäjäasetukset koontiympäristöstä ja ajaa Go-, JavaScript- ja Python-tarkistukset. Kaksi koontia tehdään eri hakemistoihin. ZIP käyttää kiinteää aikaleimaa, tiedosto-oikeuksia ja järjestystä. Tavuerot keskeyttävät julkaisun. Vertailu koskee samaa työkaluketjua. SHA256SUMS kattaa ZIPin, ohjeen, muutokset ja version. Tarkistussumma ei ole allekirjoitus.

Selainversion otsikko sisältyy kuoren sisältötiivisteeseen. Käyttäjän tietokanta säilyy profiilissa sovelluskansion ulkopuolella. [Päivitys ja paluu](polut/julkaisu.md) eivät peru ulkoisia kirjauksia. Macin allekirjoitettu asennuspaketti on erillinen jakelukanava.
