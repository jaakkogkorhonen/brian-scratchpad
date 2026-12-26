# Scratchpad Chromebookilla

**Tila – paikallinen PWA-kuori ja ensimmäinen työtilakoe on toteutettu.** Staattisen sovelluspaketin voi rakentaa ja avata selaimessa localhost-osoitteesta tai julkaista HTTPS-alkuperään. Kuori sisältää manifestin, kuvakkeet, version mukaan nimetyn service worker -välimuistin ja SQLite Wasm -työskentelysäikeen. Toteutusta ei ole vielä kokeiltu ChromeOS-laitteella, eikä offline-käyttöä, asennusta, päivitystä tai tietojen palautusta ole todennettu sillä.

## Toistettu koe Macin Chromessa

1. Avaa tyhjä työtila. Odota **Valmis offline-käyttöön**. Kirjoita muistiinpano ja seuraava teko. Odota **Luonnos tallessa tällä laitteella**.
2. Pysäytä staattinen palvelin ja varmista, ettei se vastaa. Lataa sivu uudelleen. Aiemman julkaisukokeen version 3 otsikko, teksti ja seuraava teko palautuivat automaattisesti.
3. Valitse **Jatka tehtävänä** ja **Tallenna työtilaan**. Valitse **Omat kirjaukset**, avaa alkuperäinen kirjaus ja valitse **Tee tuntiluonnos** ja **Tallenna työtilaan**. Molemmissa näkyi lähde. Minuutit jäivät tyhjiksi eikä mitään lähetetty Odoohon.
4. Lataa sivu uudelleen ja avaa sama osoite toiseen välilehteen. Ensimmäinen näytti molemmat jatkokirjaukset. Toinen odotti ensimmäisen sulkemista ja näytti sitten molemmat valinnalla **Yritä uudelleen**.

Kokeessa löytyi virhe tehtäväluonnoksen tunnisteen tarkistuksessa. Korjaus on katettu regressiotestillä. Palvelin pysyi suljettuna vaiheissa 2–4. Koe ei kata laitteen pakkosammutusta, lepoa tai täyttä levyä.

## Rakentaminen ja käynnistys repon juuresta

Tarvitset Node.js:n ja Python 3:n. Build-skripti kokoaa `web/`- ja `chromeos/`-tiedostot yhteen staattiseen hakemistoon, lisää manifesti- ja CSS-viittaukset sekä sijoittaa `client.js`-skriptin ennen `app.js`:ää. Se luo PNG-kuvakkeet ja generoi `sw.js`-tiedostoon lajitellun precache-listan ja sisällöstä johdetun version. Kohdehakemiston pitää olla tyhjä.

```sh
node scripts/build-chromeos.mjs /tmp/scratchpad-chromeos
python3 -m http.server 8000 --bind 127.0.0.1 --directory /tmp/scratchpad-chromeos
```

Avaa `http://127.0.0.1:8000/`. Selain käsittelee localhostin suojattuna kontekstina, jota OPFS, Web Locks ja service worker edellyttävät. Julkaisussa käytä pysyvää HTTPS-alkuperää. Staattisen palvelimen pitää palvella Wasm-tiedosto `application/wasm`-tyypillä. Ensimmäinen käynti tarvitsee verkkoyhteyden shell-tiedostojen lataamiseen; myöhempi offline-käynnistys edellyttää, että service workerin asennus ja precache ovat valmistuneet.

SQLite Wasm -tiedostot on paketoitu polusta `@sqlite.org/sqlite-wasm` versiosta `3.55.0-build1`. Julkaisupaketin ilmoitettu SHA-512-tiiviste on `2ajHNbyUy2uYQRSRJzHOV/AofeV2Cf0EuXg/3oCvlvJa7QXurx2BEn5YiDsCpnUcilXbtc178Tf5um1ZpYZ5BA==`. Lisenssi ja kolmannen osapuolen ilmoitukset ovat `chromeos/vendor/LICENSE.md`-tiedostossa. Build ei asenna npm-paketteja verkosta.

## Toteutettu paikallinen laajuus

`chromeos/client.js` siirtää tunnetut paikalliset pyynnöt `db-worker.js`-säikeeseen. Säie ottaa Web Lockin ennen SQLite-kannan avaamista OPFS:stä, käyttää DELETE-lokia ja FULL-synkronointia sekä tarkistaa kannan ja luku-kirjoituskuittauksen käynnistyksessä. Toinen välilehti ei avaa rinnakkaista kantaa. Tallennustilapyyntö tehdään ensimmäisen paikallisen tallennustoimen yhteydessä. Varsinaisen paikallisen palvelun reitit ja SQLite-taulut ovat `chromeos/store.js`-tiedostossa. Toteutus kattaa paikalliset luonnokset, kirjaukset, työnäkymän tietueet ja historian, päivätilan, työpäivähaun sekä rajatun asetusten luvun. Muualla näkyvät palvelutoiminnot eivät muutu toteutetuiksi sillä, että kuori toimii.

`sw.js` precachettää vain buildin staattiset ohjelmatiedostot, Wasm-sisällön, manifestin ja kuvakkeet. Se ei tallenna API-vastauksia tai käyttäjän työaineistoa Cache APIin. Uusi service worker jää odottamaan nykyisten välilehtien sulkeutumista; se ei pakota päivitystä aktiiviseen työtilaan. SQLite-kanta on erillisessä OPFS-tallennuksessa, ei service workerin välimuistissa.

Tämä toteutus ei vielä sisällä varmistuksen vientiä tai palautusta eikä tee käyttäjätilien eristystä OPFS-kannassa. `settings`-profiili on tässä ensimmäisessä paikallisessa toteutuksessa `default`. ChromeOS-profiilin elinkaari ja sivustotietojen säilytys on varmistettava erikseen. Ulkoiset kalenteri-, Drive-, Docs-, Odoo- ja Gitea-yhteydet eivät kuulu paikallisen shellin valmiuskuittaukseen.

## Käyttäjän päivä

1. Avaa Scratchpad sovellusvalikosta. Kirjoita ensimmäinen muistiinpano ilman erillistä palvelukirjautumista. Odota paikallista kuittausta. Näytä **Valmis offline-käyttöön** vasta kun tarvittavat ohjelmatiedostot ovat välimuistissa ja SQLiteen on onnistuneesti kirjoitettu ja luettu takaisin.
2. Avaa **Aamudaily**. Näytä seuraavan oikean työpäivän tapaamiset, lupaukset ja puheenaiheet paikallisesta kannasta sekä kalenteritiedon tarkistusaika. Jos päivää ei ole haettu, näytä se puuttuvana. Käyttäjä voi päivittää lähteen verkossa.
3. Valitse tapaamismuistiinpanosta **Jatka tehtävänä** tai **Tee tuntiluonnos**. Säilytä lähde, versio ja alkuperäinen teksti. Avaa luonnos heti. Käytä täsmäytyksessä paikallisia projekti- ja tehtäväviitteitä. Työn sisäisyys ja laskutettavuus säilyvät erillisinä ominaisuuksina.
4. Avaa **Kollegan kanssa** ja kirjaa seuraava puheenaihe tai lupaus. **Päivän päättäminen** näyttää aikakriittiset avoimet asiat. Näkymän sulkeminen tai verkon palautuminen ei käynnistä julkaisua.
5. Kun haluat julkaista, tarkista sisältö ja kohde. Näytä kuitti vasta kohteen paluuluvun jälkeen. Jos yhteys katkeaa kesken pyynnön, näytä **Tarkista julkaisun tila**. Tarkista aikaisempi tulos ennen mahdollista uutta kirjoitusta.

## Alustavalinta

Tavoitteena on asennettava PWA yhdestä pysyvästä HTTPS-osoitteesta. Sama HTML, CSS, suomenkieliset näkymät ja työskentelypolut palvelevat Macia ja Chromebookia. [Google Admin](https://support.google.com/chrome/a/answer/9367354?hl=en) voi asentaa ja kiinnittää verkkosovelluksen pilottiryhmälle. Vakaa osoite on osa tiedon säilymistä, sillä sovelluksen yksityinen levytila kuuluu kyseiselle verkkosivustolle ja selainprofiilille.

[Linux-ympäristö](https://support.google.com/chromebook/answer/9145439?hl=en) mahdollistaisi nykyisen Go-palvelun, Gitin ja Python-apureiden käytön kehittäjän vertailukokeessa. Henkilöstöjakelussa se toisi erillisen asennus- ja ylläpitopolun. PWA:ssa paikallisten ydintoimintojen ensimmäinen siirto selaimeen on toteutettu, mutta näkymien palvelusopimusten laajempi kattavuus ja palautuspolut puuttuvat.

## Jaettava koodi ja uudet osat

| Nykyinen toteutus | ChromeOS-ratkaisu |
|---|---|
| `web/app.js` ja näkymien yhteinen `api(path, options)` | PWA:n paikallinen sovitin on toteutettu tunnistetuille paikallisille toiminnoille. Mac käyttää nykyistä HTTP-sovitinta. Tuntematon paikallinen pyyntö palauttaa virheen eikä siirry automaattisesti verkkoon. |
| `main.go`, `drafts.go`, `workspace.go` | Erota SQL-skeema ja numeroidut migraatiot yhteisiksi resursseiksi. Toteuta selaimeen vastaavat luku-, tallennus-, historiatieto- ja versioristiriitatoiminnot. Varmista sama tulos sopimustesteillä. |
| `local_match.go`, `internal_rules.go`, työpäivä- ja täsmäytyssäännöt | Irrota puhdas sääntölogiikka tietokanta- ja käyttöjärjestelmäkutsuista. Kokeile koostamista erilliseksi Go/Wasm-moduuliksi. Mittaa lataus ja ensimmäinen laskenta ennen valintaa. Käytä samoja vertailutapauksia molemmilla alustoilla. |
| Macin käynnistin ja kertakoodi | ChromeOS-käyttäjä ja erillinen hallittu selainprofiili rajaavat paikallisen työtilan. Paikallista HTTP-palvelua tai käynnistyskoodia ei tarvita. Työtilin vaihto ei saa avata edellisen tilin kantaa. |
| `scripts/`, Git ja OAuth-apurit | Korvaa käyttöjärjestelmän komennot palvelukohtaisilla verkkosovittimilla. Puuttuva sovitin estää vain kyseisen ulkoisen toiminnon. |

Paikallisen sovittimen käynnistyskutsut ovat `/api/state`, `/api/drafts`, `/api/daily`, `/api/workspace` ja `/api/settings`; tuetut paikalliset toiminnot on lueteltu yllä. Kerää muiden näkymien käyttämät kutsut sopimuskattavuuteen. Älä palauta tekaistua onnistumista toteuttamattomalle toiminnolle.

## SQLite, keskeytykset ja palautus

- Ensimmäinen SQLite Wasm - ja OPFS-toteutus toimii erillisessä Web Workerissa `opfs-sahpool`-VFS:llä, yhdellä kirjoittajalla, palautuslokilla (`journal_mode=DELETE`) ja asetuksella `synchronous=FULL`. Mittaa kestävyys ChromeOS:ssä. Macin WAL- ja fullfsync-asetuksia ei voi siirtää suoraan selaimeen.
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

Julkaise staattiset tiedostot, manifesti ja kuvakkeet samasta osoitteesta. Nykyinen service worker käyttää sisällöstä johdettua välimuistiversiota, precachettaa uuden shellin ja jättää uuden työntekijän odottamaan vanhojen välilehtien sulkeutumista. Migraatioiden, kannan avaamisen jälkeen tehtävän päivityskuittauksen ja vanhaan skeemaan palaamisen menettelyä ei ole vielä toteutettu. Suunnittele ne ennen työtilan skeemaa muuttavaa julkaisua. Tarkista pilottiryhmän ChromeOS-käytännöistä, säilyvätkö sivustotiedot uloskirjautumisessa.

## Toteutusjärjestys ja kokeet

1. **Ensimmäinen paikallinen työpäivä.** Asenna puhtaalle Chromebookille, irrota verkko, tee muistiinpano, tehtävä ja tuntiluonnos. Sulje selain kesken muokkauksen ja tarkista viimeinen kuitattu versio uudelleenkäynnistyksessä. Testaa toinen välilehti, laitelevon jälkeinen jatkaminen ja täysi levy.
2. **Päivitys ja siirto.** Käytä aiemman julkaisukokeen oikeaa aineistoa. Päivitä sovellus keskeneräisen luonnoksen kanssa. Vertaa lähdettä, historiaa ja kuitteja. Palauta varmistus uuteen profiiliin. Varmista, ettei toisen käyttäjän tietoja näy tyhjässä profiilissa.
3. **Työpäivän polut ja yhteydet.** Kokeile oikeaa kalenteria, puheenaiheita, aamudailya ja päivän päättämistä erikseen. Vertaa samalla tammikuun aineistolla 45 luonnoksen tuloksia Macin 41 projektikohdistukseen ja 9 tehtäväkohdistukseen. Selitä poikkeamat rivikohtaisesti. Jätä tunnit luonnoksiksi. Kokeile arkistointia ja kuittausta Scratchpadin omalla testidokumentilla.
4. **Kollegapilotti.** Vertaa samaa tehtävää Macissa, Chromebookilla ja nykyisessä palvelinsovelluksessa tavallisella ja hitaalla yhteydellä. Mittaa erikseen muutos ruudulla, SQLite-kuittaus ja etäkuittaus (mediaani ja p95), valmiit muokkauskierrokset kymmenessä minuutissa sekä aika valitusta havainnosta käyttökelpoiseen jatkoluonnokseen. Kerää paikallisesti vain kestot ja lukumäärät.

## Avoimet kysymykset ja riskit

Ratkaise pilotin yhteydessä pysyvä HTTPS-osoite, ChromeOS-profiilien säilytyskäytäntö, varmistuksen kohde, Gitean saavutettavuus ja Odoo-yhdyskäytävän selaintuki. PWA:n päivittävä palvelin voi toimittaa paikallista aineistoa käsittelevää koodia. Rajaa julkaisuvaltuudet, käytä omaa alkuperää ja tarkista riippuvuudet. ChromeOS:n nopeusetu ja tietojen säilyminen pakotetussa sammutuksessa ovat vielä todentamatta.
