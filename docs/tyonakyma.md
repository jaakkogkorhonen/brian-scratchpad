# Kirjaukset

**Tila: toteutettu paikallinen ominaisuus.** Sivupalkin Kirjaukset-näkymä korvaa Työnäkymä- ja Omat kirjaukset -kohteet. Se kokoaa omat rakenteiset kirjaukset ja vanhat paikalliset lähteet yhteen hakuun. Se ei ole lähdejärjestelmien kirjoituskanava eikä taustalla synkronoiva työtila.

## Käyttöliittymä ja kontekstit

Kirjauksissa voi hakea tekstiä sekä suodattaa tyypin, tilan, päivän, asiakkaan, henkilön ja projektin mukaan. Tyypin vaihtoehtoihin kuuluvat Kaikki tyypit, Omat muistiinpanot, Tapaamiset, Tehtävät ja Lupaukset sekä muut tuetut kirjaustyypit. Tilan vaihtoehdot ovat kaikki, Kesken ja Valmiit. Tulosten lukumäärä päivittyy suodatuksen yhteydessä. Yksittäisen kirjauksen lisätiedoissa ovat myös yhteyshenkilö, tehtävä, minuutit, täsmäytystila, peruste, kohde ja lähdeviitteet. Suodattimien tekstivertailu normalisoi Unicode-muodon, välilyönnit ja kirjainkoon. Näkymä näyttää viimeisimmät omat kirjaukset sekä vanhoja paikallisia muistiinpanoja, kalenteritapahtumia ja tuntirivejä lähteinä. Kalenteritapahtumat merkitään Kalenterivaraus-tunnisteella. Haku kattaa myös osallistujat, ja henkilösuodatin huomioi kaikki osallistujat. Samannimiset lähteet pysyvät erillisinä tuloksina.

Kirjauksia voi linkittää toisiinsa paikallisilla `refs`-viitteillä ja lähteen tunnisteella. Vanhan oman kirjauksen valinta avaa sen alkuperäisessä editorissa; muut lähteet avautuvat Kirjausten tietonäkymässä. Paluussa hakurajaukset ja aiempi valinta palautuvat. Ulkoisesta tai vanhasta lähteestä avattu rivi on vain luettava. **+ Tehtävä** luo erillisen paikallisen rivin ja säilyttää lähteen tunnisteen, otsikon, version, URL:n ja viitteet. Alkuperäistä riviä ei muuteta.

## Tekstistä jatkaminen

Muistiinpanon, tapaamisen ja työtilan tekstikentissä on yhteinen valitun tekstin jatkotoiminto. Valitse lause ja avaa siitä paikallinen tehtävä, lupaus, puheenaihe, korjausehdotus, asiakirjaluonnos tai tuntirunko. Toiminto avaa kyseisen tyypin olemassa olevan työtilalomakkeen esitäytettynä valitulla tekstillä ja lähdeviitteellä. Tarkista ja muokkaa lomaketta ennen tallennusta. Tallennus luo erillisen paikallisen tietueen; se ei muuta lähdettä eikä julkaise muutosta ulkoiseen järjestelmään. Paluu vie takaisin lähdetekstiin ja säilyttää valinnan.

Tapaamisen omat, yksityiset huomiot pysyvät yksityisinä. Niistä voi luoda vain tehtävän, lupauksen tai puheenaiheen. Yksityistä tekstiä ei kopioida korjaus-, asiakirja- tai tuntirungon luonnokseen. Jaettavan tapaamistekstin voi valita näihin toimintoihin erikseen. Tuntirunko on luonnos eikä kirjaa tunteja Odoohon. Korjaus ja asiakirja ovat paikallisia ehdotuksia, eivät vahvistettuja muutoksia tai julkaisuja.

## Kirjaustyypit

Rajapinta ja käyttöliittymä hyväksyvät nämä 11 arvoa kentässä `kind`:

| Arvo | Käyttöliittymän nimi |
|---|---|
| `note` | Muistiinpano |
| `meeting` | Tapaaminen |
| `task` | Tehtävä |
| `promise` | Lupaus |
| `topic` | Puheeksi |
| `correction` | Korjaus |
| `hubspot` | HubSpot |
| `document` | Asiakirja |
| `gitea` | Gitea |
| `hours` | Tunnit |
| `change` | Muutos |

## Täsmäytystilat

Valinnainen kenttä `match` hyväksyy tyhjän arvon tai jonkin näistä:

| Arvo | Käyttöliittymän nimi | Merkitys |
|---|---|---|
| `confirmed` | Vahvistettu | Käyttäjä on vahvistanut kohteen. |
| `suggested` | Ehdotettu | Kohde on ehdotus, ei varmistettu liitos. |
| `options` | Vaihtoehtoja | Useampi vaihtoehto on tarkasteltavana. |
| `missing` | Puuttuu | Kohdetta ei ole löytynyt tai annettu. |
| `conflict` | Ristiriita | Kohdistustiedot ovat keskenään ristiriidassa. |

`reason` säilyttää tekstimuotoisen perusteen ja `target` kohteen tekstimuotoisena. Nämä kentät eivät itsessään tarkista kohteen olemassaoloa tai vahvista täsmäytystä.

## HTTP- ja JSON-sopimus

Kaikki pyynnöt ovat paikalliseen Go-palveluun. Molemmat reitit vaativat käynnistyksessä luodun `X-Scratchpad`-otsakkeen.

| Pyyntö | Sopimus |
|---|---|
| `GET /api/workspace` | Palauttaa `WorkspaceRecord`-olioiden JSON-taulukon; tyhjä työtila palauttaa tyhjän taulukon. Järjestys on päivitysaika laskevasti ja id. |
| `POST /api/workspace` | Luo tai päivittää yhden `WorkspaceRecord`-olion ja palauttaa tallennetun olion. Uuden rivin `id` jätetään pois ja `version` on 0 tai pois; palvelin antaa id:n ja version 1. Päivitys lähettää aiemmin luetun id:n ja version; onnistuminen kasvattaa versiota yhdellä. |
| `GET /api/workspace/calendar` | Palauttaa vain SQLiteen jo tallennetun kalenterikopion. Reitti ei käynnistä Google-hakua. Vaatii saman istuntotunnisteen. |

`POST` hyväksyy enintään 1 MiB JSON-rungon, torjuu tuntemattomat kentät ja vaatii ei-tyhjän `title`-arvon sekä sallitun `kind`-arvon. `minutes` ja `sourceVersion` eivät saa olla negatiivisia. POST tarkistaa päivämäärän ja lähdeosoitteen ennen tallennusta. Minuutteja voi olla enintään 1440. Virheellinen POST-tietue palauttaa 400, puuttuva tai väärä istuntotunniste 401, ja versioristiriita 409. `refs` on JSON-taulukko; jokaisessa viitteessä on ei-tyhjät merkkijonot `system`, `kind` ja `id`. Puuttuva tai null `refs` tallennetaan tyhjänä taulukkona. Kalenterireitin puuttuva tai väärä istuntotunniste palauttaa 403.

Palvelin säilyttää jokaisesta onnistuneesta versiosta JSON-snapshotin `workspace_history`-tauluun samassa transaktiossa. Työtilan nimettyjen asiakas-, henkilö-, kontakti-, projekti- ja tehtäväkenttien normalisoidut arvot kirjataan myös paikallisiin `workspace_entities`- ja `workspace_links`-tauluihin. Näiden entiteettien kentät ovat tällä hetkellä merkkijonoja, eivät erillisiä ulkoisen järjestelmän ID-rakenteita.

`WorkspaceRecord`-kentät:

| Kenttä | JSON-tyyppi | Kuvaus |
|---|---|---|
| `id` | merkkijono | Paikallisen kirjauksen tunniste; uusi tietue jättää kentän pois. |
| `version` | kokonaisluku | Optimistisen version tarkistus. |
| `kind`, `title` | merkkijono | Tyyppi ja pakollinen otsikko. |
| `body`, `next`, `doneWhen` | merkkijono | Tulos/havainto, seuraava teko ja valmistumisehto. |
| `date` | merkkijono | Päivämäärä; jos annettu, sen on oltava muodossa `YYYY-MM-DD`. |
| `customer`, `person`, `contact`, `project`, `task` | merkkijono | Ihmiselle näkyvät kontekstiarvot. |
| `minutes` | kokonaisluku | Minuutit, vähintään nolla. |
| `match` | merkkijono | Tyhjä tai jokin täsmäytystila. |
| `reason`, `target` | merkkijono | Täsmäytyksen peruste ja kohteen kuvaus. |
| `sourceId`, `sourceTitle` | merkkijono | Lähteen tunniste ja otsikko. Päivitys ei saa muuttaa näitä. |
| `sourceVersion` | kokonaisluku | Lähteestä havaittu versio; päivitys ei saa muuttaa tätä. |
| `sourceUrl` | merkkijono | Lähteen URL. POST hyväksyy vain absoluuttisen HTTP- tai HTTPS-osoitteen tai tyhjän arvon. |
| `updated` | merkkijono | Palvelimen tallennushetki UTC RFC 3339 -muodossa. |
| `refs` | olioiden taulukko | Viitteet `{system, kind, id}`. |

Esimerkki:

```json
{
  "id": "local-id",
  "version": 2,
  "kind": "task",
  "title": "Tarkista toimituspäivä",
  "body": "Asiakas odottaa vahvistusta.",
  "next": "Varmista tehtaan arvio",
  "doneWhen": "Päivä on vahvistettu asiakkaalle",
  "date": "2027-01-08",
  "customer": "Asiakas Oy",
  "person": "Aino Esimerkki",
  "contact": "aino@example.invalid",
  "project": "Toimitus",
  "task": "Vahvistus",
  "minutes": 15,
  "match": "suggested",
  "reason": "Otsikko ja päivä vastaavat kalenterimerkintää.",
  "target": "calendar:event-1",
  "sourceId": "calendar:event-1",
  "sourceTitle": "Toimituksen suunnittelu",
  "sourceVersion": 3,
  "sourceUrl": "https://calendar.example.invalid/event-1",
  "updated": "2027-01-08T10:00:00Z",
  "refs": [{"system":"Google Calendar","kind":"event","id":"event-1"}]
}
```

Päivityksessä `sourceId`, `sourceTitle` ja `sourceVersion` ovat muuttumattomia. Kun kirjauksella on lähdetunniste, myös `sourceUrl` on muuttumaton. Lähdesisällön kopiointia tai ulkoisen järjestelmän muutosta ei tehdä tallennusreitillä.

## Vanhojen tietojen näyttäminen

Selain yhdistää tallennetut workspace-rivit ja lähteet yhteen listaan. `item:`-tunnisteella näytetään vanhoja omia kirjauksia `/api/state`-vastauksesta, `calendar:`-tunnisteella kalenteritapahtumia `/api/workspace/calendar`-vastauksesta ja `hours:`-tunnisteella paikallisia tuntirunkoja. Lähteiden muunnos tapahtuu selaimessa; se ei kirjoita lähdettä uudelleen. Vain yhden osallistujan kalenteritapahtumasta johdetaan henkilöarvo, eikä osallistujaa päätellä usean osallistujan tapauksessa.

Kirjaustyypit `hubspot`, `document` ja `gitea` ovat paikallisia omia kirjauksia/tyyppejä; Kirjaukset ei hae näiden järjestelmien sisältöjä. Lähdelinkki voi olla käyttäjän antama tai olemassa olevasta lähdeobjektista periytyvä.

## Käyttäjäpolku ja pivotointi

Konkreettinen tapaamispivot alkaa **Asiakastapaamisen kirjaaminen** -näkymästä. Käyttäjä kirjoittaa omat havainnot ja jaettavan tekstin erilleen, valitsee **Jatka kirjauksissa**, jolloin tapaamiskirjaus tallentuu paikallisella `/api/save`-reitillä ja avautuu lähteenä Kirjauksiin. Käyttäjä valitsee **Jatka tästä** -kohdasta **+ Tehtävä** tai **+ Lupaus**, tarkistaa kontekstin ja tallentaa. Tällöin syntyy uusi `POST /api/workspace`-tietue, jolla on lähdeviite. Tapaamista tai HubSpotia ei päivitetä.

Valitusta lauseesta voi nyt aloittaa saman paikallisen jatkon suoraan tekstieditorissa. Tiivis lomake tallentaa saman tietomallin mukaisen kirjauksen kuin työtilan laaja lomake. Lähteen teksti ja valittu kohta säilyvät palattaessa.

Samoin vanhasta kalenteri-, tunti- tai omasta kirjauksesta voi avata lähteen ja luoda siitä oman paikallisen kirjauksen. Keskeneräiset lomakkeet tallentuvat erikseen SQLiteen avaimilla `workspace:form:<id>`. Uusi lomake saa oman UUID:n, joten samasta lähteestä voi jatkaa useaa luonnosta. Palvelinversion ristiriita estää vanhan kirjauksen päälle tallentamisen.

## Nopeusmittarit

Seuraavat ovat **ehdotettuja hyväksymistavoitteita**, eivät mitattuja tuloksia:

| Mittari | Ehdotettu tavoite |
|---|---|
| Näkyvän käyttöliittymämuutoksen latenssi | Enintään 100 ms. |
| Paikallisen tallennuksen kuittaus | Enintään 200 ms. |
| Pivotointikadenssi | Viisi valmista muokkaus-/suunnanvaihtokierrosta kymmenessä sekunnissa samalla aineistolla. |
| Yksittäinen pivot | Lähteestä käyttökelpoiseen uuteen paikalliseen kirjaukseen alle sekunti. |

Vertailu mittaa paikallisen tallennuksen erillään lähteen avaamisesta. Tavoitteita ei pidä raportoida saavutettuina ennen mittauksen tekemistä samalla aineistolla ja sovitulla laitteella.

## Toteuman rajat ja jatkot

Kirjaukset ja paikalliset workspace-reitit ovat toteutettuja. Käyttöliittymän ja Go-reitin testit ovat repossa (`tests/workspace.test.js`, `tests/sources.test.js`, `workspace_test.go`, `workspace_calendar_test.go`), mutta nämä dokumentointimuutokset eivät itsessään ole testituloksia.

Google Drive -dokumenttien rajattu välimuisti, FTS5-pohjainen haku, synkronointikuitit ja paketoitu jakelu ovat erillisiä tulevia kokonaisuuksia. Ne eivät ole nykyisen Työnäkymän ominaisuuksia.
