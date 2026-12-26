# Scratchpad Chromebookilla

**Tila – toteutusehdotus.** Tavoite on asentaa Scratchpad hallitulle Chromebookille ilman Linux-ympäristöä, kehittäjätyökaluja, Codexia tai Briania. Käyttäjä voi ensimmäisen verkkokäynnistyksen jälkeen avata työnsä, muokata sitä ja jatkaa siitä toiseen tehtävään ilman verkkoa. Tämän suunnitelman toimivuutta ei ole vielä testattu ChromeOS-laitteella.

## Käyttäjän päivä

1. Avaa Scratchpad sovellusvalikosta. Kirjoita ensimmäinen muistiinpano ilman erillistä palvelukirjautumista. Odota paikallista kuittausta. Näytä **Valmis offline-käyttöön** vasta kun tarvittavat ohjelmatiedostot ovat välimuistissa ja SQLiteen on onnistuneesti kirjoitettu ja luettu takaisin.
2. Avaa **Aamudaily**. Näytä seuraavan oikean työpäivän tapaamiset, lupaukset ja puheenaiheet paikallisesta kannasta sekä kalenteritiedon tarkistusaika. Jos päivää ei ole haettu, näytä se puuttuvana. Käyttäjä voi päivittää lähteen verkossa.
3. Valitse tapaamismuistiinpanosta **Jatka tehtävänä** tai **Tee tuntiluonnos**. Säilytä lähde, versio ja alkuperäinen teksti. Avaa luonnos heti. Käytä täsmäytyksessä paikallisia projekti- ja tehtäväviitteitä. Työn sisäisyys ja laskutettavuus säilyvät erillisinä ominaisuuksina.
4. Avaa **Kollegan kanssa** ja kirjaa seuraava puheenaihe tai lupaus. **Päivän päättäminen** näyttää aikakriittiset avoimet asiat. Näkymän sulkeminen tai verkon palautuminen ei käynnistä julkaisua.
5. Kun haluat julkaista, tarkista sisältö ja kohde. Näytä kuitti vasta kohteen paluuluvun jälkeen. Jos yhteys katkeaa kesken pyynnön, näytä **Tarkista julkaisun tila**. Tarkista aikaisempi tulos ennen mahdollista uutta kirjoitusta.

## Alustavalinta

Suositus on asennettava PWA yhdestä pysyvästä HTTPS-osoitteesta. Sama HTML, CSS, suomenkieliset näkymät ja työskentelypolut palvelevat Macia ja Chromebookia. [Google Admin](https://support.google.com/chrome/a/answer/9367354?hl=en) voi asentaa ja kiinnittää verkkosovelluksen pilottiryhmälle. Vakaa osoite on osa tiedon säilymistä, sillä sovelluksen yksityinen levytila kuuluu kyseiselle verkkosivustolle ja selainprofiilille.

[Linux-ympäristö](https://support.google.com/chromebook/answer/9145439?hl=en) mahdollistaisi nykyisen Go-palvelun, Gitin ja Python-apureiden käytön kehittäjän vertailukokeessa. Henkilöstöjakelussa se toisi erillisen asennus- ja ylläpitopolun. PWA:n suurin toteutustyö on paikallisten palvelutoimintojen siirto selaimeen.

## Jaettava koodi ja uudet osat

| Nykyinen toteutus | ChromeOS-ratkaisu |
|---|---|
| `web/app.js` ja näkymien yhteinen `api(path, options)` | Erota kuljetustapa. Mac käyttää nykyistä HTTP-sovitinta. PWA välittää tunnetut paikalliset komennot työskentelysäikeelle. Tuntematon pyyntö palauttaa selkeän virheen eikä siirry automaattisesti verkkoon. |
| `main.go`, `drafts.go`, `workspace.go` | Erota SQL-skeema ja numeroidut migraatiot yhteisiksi resursseiksi. Toteuta selaimeen vastaavat luku-, tallennus-, historiatieto- ja versioristiriitatoiminnot. Varmista sama tulos sopimustesteillä. |
| `local_match.go`, `internal_rules.go`, työpäivä- ja täsmäytyssäännöt | Irrota puhdas sääntölogiikka tietokanta- ja käyttöjärjestelmäkutsuista. Kokeile koostamista erilliseksi Go/Wasm-moduuliksi. Mittaa lataus ja ensimmäinen laskenta ennen valintaa. Käytä samoja vertailutapauksia molemmilla alustoilla. |
| Macin käynnistin ja kertakoodi | ChromeOS-käyttäjä ja erillinen hallittu selainprofiili rajaavat paikallisen työtilan. Paikallista HTTP-palvelua tai käynnistyskoodia ei tarvita. Työtilin vaihto ei saa avata edellisen tilin kantaa. |
| `scripts/`, Git ja OAuth-apurit | Korvaa käyttöjärjestelmän komennot palvelukohtaisilla verkkosovittimilla. Puuttuva sovitin estää vain kyseisen ulkoisen toiminnon. |

Ensimmäinen tekninen koe kattaa käynnistyksen tarvitsemat kutsut, kuten `/api/state`, `/api/drafts`, `/api/daily`, `/api/workspace` ja `/api/settings`. Kerää muiden näkymien käyttämät kutsut sopimustesteihin. Älä palauta tekaistua onnistumista toteuttamattomalle toiminnolle.

## SQLite, keskeytykset ja palautus

- Käytä [SQLite Wasmia ja OPFS-tallennusta](https://sqlite.org/wasm/doc/trunk/persistence.md) erillisessä Web Workerissa. Aloita `opfs-sahpool`-toteutuksella, yhdellä kirjoittajalla, palautuslokilla (`journal_mode=DELETE`) ja asetuksella `synchronous=FULL`. Mittaa todellinen kestävyys. Macin WAL- ja fullfsync-asetuksia ei voi siirtää suoraan selaimeen.
- Ota profiilikohtainen Web Lock ennen tietokannan avaamista. Toiseen välilehteen avattu suoralinkki ohjataan aktiiviseen ikkunaan BroadcastChannelin kautta. Näytä kuittauksen puuttuessa mahdollisuus yrittää uudelleen. Älä avaa kilpailevaa kantaa. Versioehto tarkistetaan silti jokaisella tallennuksella.
- Pidä pysyvä työtila, luonnokset, viitteet, kuitit ja valitun aineiston hakuteksti SQLitessä. Tarkista FTS5 ennen Drive-haun avaamista. [Service worker](https://web.dev/learn/pwa/service-workers) säilyttää versioidut käyttöliittymä- ja Wasm-tiedostot. Rajaa työaineisto, tunnisteet ja verkkopalveluiden vastaukset pois ohjelmavälimuistista.
- Pyydä [pysyvää tallennustilaa](https://web.dev/articles/persistent-storage) ensimmäisen tallennuksen yhteydessä. Tarkista myönnetty tila ja vapaa kapasiteetti. Jos levy täyttyy, säilytä teksti editorissa, näytä tallentumaton tila ja tarjoa vientiä. Älä vaihda hiljaisesti muistikantaan.
- Tee käyttäjän valitsemalle kohteelle johdonmukainen SQLite-vienti. Odota avoimet kirjoitukset, tarkista skeemaversio ja `quick_check`, lue vienti takaisin ja vertaa tietuemääriä. Palauta ensin uuteen tyhjään työtilaan. Tarkista myös historia, avoimet luonnokset, lähdeviitteet ja julkaisukuitit. Älä siirrä valtuutuksia. Varmista Gitean tiedostoversiot erikseen.
- Selaintietojen tyhjennys, käyttäjäprofiilin poisto tai laitteen nollaus voi hävittää paikallisen kannan. Samassa OPFS-tilassa oleva kopio ei suojaa tältä. Testaa palautus toisessa profiilissa ulkoisesta varmistuksesta sekä Macista Chromebookiin ja takaisin ennen yhteensopivuuslupausta.

## Ulkoiset yhteydet

**Google Calendar, Drive ja Docs.** Käytä selaimelle rekisteröityä OAuth-asiakasta ja [Googlen selainvaltuutusta](https://developers.google.com/identity/oauth2/web/guides/use-token-model). Pidä lyhytikäinen käyttöoikeustunnus muistissa. Tunnista käyttäjä vakaalla, varmennetulla tilitunnisteella ennen tietojen yhdistämistä. Testaa tilinvaihto ja peruutetut oikeudet. Kalenteri päivittyy pyynnöstä. Docs-julkaisu säilyttää lähdeversion tarkistuksen ja automaattisen paluuluvun.

**Odoo MCP.** Tarkista testiyhdyskäytävän selainasiakkaan rekisteröinti, paluuosoite, PKCE ja CORS. Kokeile ensin käyttäjän omien projektien ja tehtävien lukua. Jos suora selainyhteys ei onnistu, käytä rajattua saman alkuperän välityspalvelua. Tuntien valmistelu, täsmäytys ja muokkaus pysyvät paikallisina. Toteutunut työ kirjataan erillisellä käyttäjän toimella.

**Gitea.** Chromebookin localhost ei osoita käyttäjän Macin Giteaan. Valitse pilottiin Chromebookilta saavutettava yksityinen Gitea. Tarkista omistaja ja yksityisyys. Säilytä dokumentin tiedostot, metatiedot ja luonnos yhtenä versiona. Jos suora rajapinta ei kata atomista muutosta tai LFS:ää, toteuta rajattu Git-sovitin. Älä lähetä koko SQLite-kantaa palveluun. Älä väitä arkistointia onnistuneeksi ilman vahvistettua versiota.

## Jakelu ja päivitys

Julkaise staattiset tiedostot, manifesti ja kuvakkeet samasta osoitteesta. Valmistele uusi versio omaan välimuistiin, odota paikallisten kirjoitusten päättymistä ja varmista kanta ennen migraatiota. Tee skeemamuutos transaktiossa. Pidä edellinen käyttöliittymä saatavilla, kunnes uusi versio on avannut kannan onnistuneesti. Jos paluu vaatii vanhan skeeman, palauta yhteensopiva varmistus erilliseen työtilaan. Tarkista pilottiryhmän ChromeOS-käytännöistä, säilyvätkö sivustotiedot uloskirjautumisessa.

## Toteutusjärjestys ja kokeet

1. **Ensimmäinen paikallinen työpäivä.** Asenna puhtaalle Chromebookille, irrota verkko, tee muistiinpano, tehtävä ja tuntiluonnos. Sulje selain kesken muokkauksen ja tarkista viimeinen kuitattu versio uudelleenkäynnistyksessä. Testaa toinen välilehti, laitelevon jälkeinen jatkaminen ja täysi levy.
2. **Päivitys ja siirto.** Käytä aiemman julkaisukokeen oikeaa aineistoa. Päivitä sovellus keskeneräisen luonnoksen kanssa. Vertaa lähdettä, historiaa ja kuitteja. Palauta varmistus uuteen profiiliin. Varmista, ettei toisen käyttäjän tietoja näy tyhjässä profiilissa.
3. **Työpäivän polut ja yhteydet.** Kokeile oikeaa kalenteria, puheenaiheita, aamudailya ja päivän päättämistä erikseen. Vertaa samalla tammikuun aineistolla 45 luonnoksen tuloksia Macin 41 projektikohdistukseen ja 9 tehtäväkohdistukseen. Selitä poikkeamat rivikohtaisesti. Jätä tunnit luonnoksiksi. Kokeile arkistointia ja kuittausta Scratchpadin omalla testidokumentilla.
4. **Kollegapilotti.** Vertaa samaa tehtävää Macissa, Chromebookilla ja nykyisessä palvelinsovelluksessa tavallisella ja hitaalla yhteydellä. Mittaa erikseen muutos ruudulla, SQLite-kuittaus ja etäkuittaus (mediaani ja p95), valmiit muokkauskierrokset kymmenessä minuutissa sekä aika valitusta havainnosta käyttökelpoiseen jatkoluonnokseen. Kerää paikallisesti vain kestot ja lukumäärät.

## Avoimet kysymykset ja riskit

Ratkaise pilotin yhteydessä pysyvä HTTPS-osoite, ChromeOS-profiilien säilytyskäytäntö, varmistuksen kohde, Gitean saavutettavuus ja Odoo-yhdyskäytävän selaintuki. PWA:n päivittävä palvelin voi toimittaa paikallista aineistoa käsittelevää koodia. Rajaa julkaisuvaltuudet, käytä omaa alkuperää ja tarkista riippuvuudet. ChromeOS:n nopeusetu ja tietojen säilyminen pakotetussa sammutuksessa ovat vielä todentamatta.
