# Scratchpad Chromessa Macilla, Linuxilla, Windowsilla ja ChromeOS:ssa

**Tila – paikallinen työtila, päivitys ja siirto toiseen Chrome-profiiliin on toteutettu.** Staattisen sovelluspaketin voi rakentaa ja avata selaimessa localhost-osoitteesta tai julkaista HTTPS-alkuperään. Kuori sisältää manifestin, kuvakkeet, version mukaan nimetyn service worker -välimuistin ja SQLite Wasm -työskentelysäikeen. Toteutusta ei ole vielä kokeiltu ChromeOS-laitteella, eikä offline-käyttöä, asennusta, päivitystä tai tietojen palautusta ole todennettu sillä.

## Yhteisen paketin tarkistus

Macin Chrome päivitti aiemman selainpaketin samassa profiilissa osoitteessa `http://127.0.0.1:18766/`. Aamudaily avasi 7.1.2027 kahdeksan paikallisesti tallennettua tapaamista ja vuoden 13 pyhäpäivää myös jakelupalvelimen pysäytyksen ja sivun uudelleenlatauksen jälkeen. Koe käytti aiemmin haettua Google-aineistoa. Windowsin, Linuxin ja Chromebookin selainkokeet ovat avoinna. Automaattikoe vertaa neljälle selain­tunnisteelle tarjottavia tiedostoja, ei laitekohtaista toimintaa.

Vanhoja komentoja `build-chromeos.mjs` ja `serve-chromeos.mjs` voi käyttää edelleen. Pidä alkuperä eli protokolla, isäntänimi ja portti samana päivityksissä. Käytä eri laitteelle siirrossa [selainvarmistusta](polut/tyotilan-palautus.md).

## Työpäivä ja yhteydet

1. Avaa **Yhteydet** ja valitse **Valitse Google-työtili** tai **Yhdistä Odoo-testiin**. Voit avata yhteydet eri aikaan. Jos palautat vanhan työtilan, palauta se ennen yhdistämistä tyhjään profiiliin.
2. Päivitä kalenteri erikseen. **Aamudaily** lukee seuraavan työpäivän tiedot paikallisesta SQLitestä. Tarkista haun ajankohta. Viikonloput, tunnetut vapaapäivät ja koko päivän poissaolot vaikuttavat valintaan.
3. Kirjaa **Kollegan kanssa** -näkymässä puheenaihe tai lupaus. Osallistujan sähköpostiosoite yhdistää asian tapaamisiin. Tarkista päivän päätteeksi aikakriittiset asiat erikseen.
4. Valitse **Tuntikirjaukset** ja kuukausi. Selain käyttää työtilan omia luonnoksia. **Päivitä projektit ja tehtävät** lukee odoo_testin luettelon uudelleen. **Täsmäytä paikallisesti** toimii myös ilman yhteyttä. Työn tarkoitus ja laskutettavuus ovat eri tietoja. Projekti voi täsmätä ilman tehtävää. Tunnit säilyvät luonnoksina.
5. Avaa **Oma Drive**, valitse dokumentti ja **Avaa paikallinen sisältö**. **Hae tiedosto Giteaan** näyttää kohteen ennen arkistointia. Tarkista Gitean tallennusviesti ja Google Docsin viimeisin julkaisukuittaus erikseen. Pelkkä arkistointi ei julkaise muutosta Driveen.

### Pyhäpäivät aamudailyssa

Valitse **Päivitä kalenteri**. Scratchpad hakee pääkalenterin tapaamiset ja erikseen Googlen **Holidays in Finland** -kalenterin viralliset pyhäpäivät. Kalenteria ei tarvitse valita näkyviin Googlen käyttöliittymässä. Avaa **Pyhäpäivät** nähdäksesi vuoden päivämäärät ja tarkistusajan. Ennen ensimmäistä hakua sovellus kertoo, että pyhäpäivät puuttuvat.

Chrome-kokeessa vuoden 2027 luettelossa oli 13 päivää. Päivitys siirsi oletuspäivän loppiaisesta torstaille 7.1.2027. Kun paikallinen palvelin oli pysäytetty ja sivu ladattu uudelleen, seuraava työpäivä 25.3. jälkeen oli 30.3. ja 30.12. jälkeen 31.12. Uudenvuodenaatto on Googlen luettelossa merkkipäivä.

### Käynnistä selainversio ilman Macia

Rakenna tyhjään hakemistoon Node.js:llä. Testissä käytettiin versiota 26. Käynnistys ei lue kotihakemiston asetuksia eikä tarvitse Git-ohjelmaa, Go-palvelinta, Pythonia tai Codexia. Käytä omaa Google Cloudin **Web application** -asiakasta ja lisää sen sallittuihin JavaScript-alkuperiin sivuston tarkka osoite. Alla olevat muuttujat sisältävät vain julkisia asetuksia.

```sh
export SCRATCHPAD_GOOGLE_WEB_CLIENT_ID='<selainasiakkaan julkinen tunnus>'
# Aseta nämä vain, jos oma yksityinen arkisto on käytössä.
export SCRATCHPAD_GITEA_REPO='https://git.example.org/oma-tunnus/scratchpad-drive'
export SCRATCHPAD_GITEA_RELAY=1
node scripts/build-web.mjs ../scratchpad-web
node scripts/serve-web.mjs ../scratchpad-web
```

Avaa http://127.0.0.1:18766/ samalla laitteella. Valmis koepaketti käynnistyy puretusta hakemistosta komennolla `node serve-web.mjs app`. Oletuspaketissa ei ole Google-asiakasta. Paikallisen kokeen Google-asiakas on rekisteröity juuri tähän osoitteeseen. Google näyttää kirjautumisessa testiprojektin yhteisen nimen **people-claims**. Selainasiakkaan nimi on **Scratchpad ChromeOS**. Älä käynnistä samanaikaisesti Mac-version Odoo-kirjautumista samaan porttiin.

**Hallittu HTTPS-jakelu.** Aja Node.js-palvelu Linuxissa TLS-välityspalvelimen takana. Määritä `SCRATCHPAD_ORIGIN` julkiseksi HTTPS-alkuperäksi ilman loppukauttaviivaa ja välitä alkuperäinen Host. Paikallinen oletus on 127.0.0.1. Kontti käyttää asetusta `SCRATCHPAD_BIND=0.0.0.0`. Portin määrää `PORT` (oletus 18766). Rekisteröi sama alkuperä Googlelle ja sen polku `/callback` Odoo-yhdyskäytävän scratchpad-asiakkaalle ennen verkkokäyttöä. Nykyinen Odoo-rekisteröinti kattaa vain paikallisen koeosoitteen. Julkaise kuoresta erillään vain palvelinkoodi. Palvele selaimelle pelkkä koontihakemisto. PWA säilyttää tiedot alkuperäkohtaisesti. Siirrä työtila varmistuksella, jos osoite muuttuu.

**Gitea.** Anna Yhteydet-näkymässä oman tilin käyttöavain. Tarvitaan kirjautuneen käyttäjän ja yksityisen repon luku sekä tallennettaessa sisällön kirjoitus. Avainta ei sijoiteta koontiin. Selaimen suora yhteys edellyttää Gitealta sallittua alkuperää ja Authorization-otsaketta. Kun `SCRATCHPAD_GITEA_RELAY=1`, käynnistä palvelin samalla `SCRATCHPAD_GITEA_REPO`-arvolla kuin koonti. Tällöin vain palvelimen täytyy tavoittaa Gitea. Suojattu verkko-osoite ja kunkin käyttäjän oma arkisto on määritettävä jakelussa. Paikallinen HTTP-osoite hyväksytään vain välitystilassa loopback-kokeeseen. Koepaketissa ei ole arkisto-osoitetta.

**Koe ilman Mac-sovitinta.** Chrome vahvisti työtilin ja luki suoraan Googlelta kahdeksan tapaamista 7.1.2027. Tyhjä työtila huomioi poissaolon ja Suomen pyhäpäivät. Driven ensimmäinen päivitys toi paikalliseen kantaan 6 270 tiedoston metatiedot, koska hakukenttä ei rajannut päivitystä. Korjauksen jälkeen haku löysi yhden dokumentin. Scratchpadin oman testidokumentin versio 3 avautui editoriin. Odoo palautti 58 projektia ja 80 tehtävää. Aiemman Mac-kokeen 45 luonnosta eivät siirry automaattisesti uuden osoitteen työtilaan. Gitea-sovittimen erillinen Node.js-lukukoe avasi yksityisestä arkistosta yhden dokumentin ja viisi historiaversiota. Gitean selaintallennus, Docs-julkaisu ja Chromebook-käyttö jäivät todentamatta. Kokeessa ei lähetetty tunteja.

### Valinnainen aiempi Mac-sovitin

Käytä omaa Scratchpad-profiilia, johon Google-, Gitea- ja Odoo-yhteydet on jo määritetty. Rakenna repon juuresta tyhjään kohdehakemistoon.

```sh
SCRATCHPAD_CHROMEOS_BRIDGE=1 node scripts/build-web.mjs "$PWD/../scratchpad-pwa"
go build -o ../scratchpad-bridge .
export SCRATCHPAD_CALENDAR_TOKEN_HELPER="$PWD/scripts/calendar-token"
export SCRATCHPAD_DRIVE_HELPER="$PWD/scripts/drive"
export SCRATCHPAD_ODOO_TEST_HELPER="$PWD/scripts/odoo-test-read"
SCRATCHPAD_CHROMEOS_DIR="$PWD/../scratchpad-pwa" SCRATCHPAD_ADDR=127.0.0.1:18842 ../scratchpad-bridge
```

Avaa http://127.0.0.1:18842/ samalla koneella. Pidä osoite ja portti samoina. Staattinen paketti toimii yksin paikalliseen työhön. Sovitin tarjoaa rajatut lähdereitit samasta alkuperästä ja sitoo työtilan lähdeprofiiliin. Istuntoa ei palauteta varmistuksesta. Valinnainen `SCRATCHPAD_GOOGLE_WEB_CLIENT_ID` edellyttää rekisteröityä selainasiakasta. Selainvaltuutus säilyy muistissa. Kokeessa käytettiin Macin Google-valtuutusta. Chromebookin localhost ei tavoita Macia. Kollegajakoon tarvitaan vielä Chromebookilta saavutettava käyttäjäkohtainen yhteys ja sen laitekoe.

### Vertailu oikealla aineistolla Macin Chromessa

Kalenteripäivityksen jälkeen aamudaily avasi 7.1.2027 ja näytti kahdeksan tapaamista. Puheenaihe näkyi oikean osallistujan tapaamisissa. Päivän päättäminen avattiin jättämällä keskeneräiset asiat avoimiksi.

Tammikuun 45 luonnoksesta 41 sai projektin ja 9 tehtävän. Kaikki 45 projektin ja tehtävän tunnisteparia vastasivat Macin vertailua. Neljä jäi ilman projektia molemmissa. Aluksi aiempien ehdotusten teksti vaikutti hakuun. Täsmäytin erottaa nyt tuotetut merkinnät alkuperäisestä tekstistä hakua varten. Luettelon päivityksen jälkeen Chrome näytti yhdessä ajossa 457 ms täsmäytyksestä näkymän päivittymiseen.

Scratchpadin oma testidokumentti arkistoitiin yksityiseen Giteaan. Näkyviin jäi aiemman julkaisun kuittaus Google Docsin versiolle 12, pohjana 10. Uutta julkaisua ei tehty.

## Päivitä ja siirrä työtila

1. Valitse **Työtila → Tarkista päivitykset**. Jos päivitys odottaa, odota luonnoksen tallennuskuittausta. Sulje kaikki saman profiilin Scratchpad-ikkunat ja avaa sovellus samasta osoitteesta. Tarkista **Sovellusversio vahvistettu**. Ensimmäinen versio päivittyy avattaessa ilman erillistä painiketta.
2. Valitse **Työtila → Varmistus ja palautus**. Valitse **Luo varmistustiedosto** ja sitten **Lataa varmistustiedosto** tai käytä **Tallenna nimellä ja tarkista tiedosto**. Jälkimmäinen lukee tiedoston myös levyltä ja vertaa tavuja. Säilytä salaamaton tiedosto suojatussa paikassa selainprofiilin ulkopuolella.
3. Avaa Scratchpad tyhjässä Chrome-profiilissa. Valitse **Työtila → Varmistus ja palautus**, valitse tiedosto ja paina **Palauta valittu tiedosto**. Sovellus avaa palautetun kannan uudelleen. Tarkista tehtävät ja tunnit päivän näkymästä. **Uusi kirjaus** avaa myös aiemmin kesken jääneen uuden muistiinpanon.
4. Jos kohteessa on jo tietoja, palautus keskeytyy. Käytä tyhjää profiilia. Säilytä alkuperäinen tiedosto ja työtila, kunnes olet tarkistanut palautuksen.

### Todennettu Macin Chromessa

Edellisen julkaisun työtila avattiin saman paikallisen osoitteen kautta. Ennen päivitystä jätettiin yksi uusi teksti automaattitallennetuksi. Päivityksen jälkeen sen otsikko, havainto ja seuraava teko säilyivät. Uusi erillinen Chrome-profiili näytti samassa osoitteessa nolla kirjausta ennen palautusta. Palautuksen jälkeen tehtävä ja tuntiluonnos viittasivat alkuperäisen muistiinpanon ensimmäiseen versioon. Myös keskeneräisen tekstin kaikki kolme kenttää palautuivat.

Molemmat viennit läpäisivät SQLite-eheystarkistuksen. Kaikkien 11 taulun rivit ja koko tiedoston tavut täsmäsivät. Mukana oli yksi muistiinpano, kaksi jatkokirjausta, yhteensä kolme historiaversiota ja kolme luonnosriviä, joista yksi oli avoin. Kokeessa käytettiin latauslinkkiä. Ulkoisia julkaisukuitteja ei ollut. Versiossa 2 myös paikallinen local_cache-taulu kuuluu varmistukseen. Se voi sisältää työtietoja ja dokumenttien kuittauksia. Gitean tiedostot ja palveluiden valtuutukset eivät sisälly varmistukseen.

### Tekninen toteutus ja rajat

- Aktivoinnissa säilytetään aiempien versioiden välimuistit, kunnes työtila aukeaa ja sivun versio vastaa aktiivista service workeria. Myöhemmin asennettavaa versiota ei poisteta. Käyttöliittymä ei vaihdu kesken työn.
- SQLite hyväksyy alkuperäisen numeroimattoman rakenteen sekä versiot 1 ja 2. Uudempaa rakennetta ei avata kirjoitettavaksi. Epäonnistunut migraatio perutaan. Vanhan sovelluspaketin säilytys ei vielä toteuta automaattista version palautusta.
- Vienti odottaa luonnoskirjoitukset, rakentaa sallitut taulut erilliseen SQLite-kantaan ja lukee tavut takaisin. Palautus tarkistaa rakenteen, version ja eheyden sekä kopioi rivit parametrisoiduilla lisäyksillä yhteen transaktioon. Rivisisältö ja määrät vertaillaan ennen vahvistusta. Käynnistyksen tarkistusrivi jää paikalliseksi.
- Siirto käsittelee koko varmistuksen muistissa. Suurten aineistojen muistirajaa, Chromebookin hallintakäytäntöjä ja siirtoa natiivin Mac-sovelluksen tietokannasta ei ole todennettu.

## Toistettu koe Macin Chromessa

1. Avaa tyhjä työtila. Odota **Valmis offline-käyttöön**. Kirjoita muistiinpano ja seuraava teko. Odota **Luonnos tallessa tällä laitteella**.
2. Pysäytä staattinen palvelin ja varmista, ettei se vastaa. Lataa sivu uudelleen. Aiemman julkaisukokeen version 3 otsikko, teksti ja seuraava teko palautuivat automaattisesti.
3. Valitse **Jatka tehtävänä** ja **Tallenna työtilaan**. Valitse **Omat kirjaukset**, avaa alkuperäinen kirjaus ja valitse **Tee tuntiluonnos** ja **Tallenna työtilaan**. Molemmissa näkyi lähde. Minuutit jäivät tyhjiksi eikä mitään lähetetty Odoohon.
4. Lataa sivu uudelleen ja avaa sama osoite toiseen välilehteen. Ensimmäinen näytti molemmat jatkokirjaukset. Toinen odotti ensimmäisen sulkemista ja näytti sitten molemmat valinnalla **Yritä uudelleen**.

Kokeessa löytyi virhe tehtäväluonnoksen tunnisteen tarkistuksessa. Korjaus on katettu regressiotestillä. Palvelin pysyi suljettuna vaiheissa 2–4. Koe ei kata laitteen pakkosammutusta, lepoa tai täyttä levyä.

## Rakentaminen ja käynnistys repon juuresta

Tarvitset Node.js:n ja Python 3:n. Build-skripti kokoaa `web/`- ja `chromeos/`-tiedostot yhteen staattiseen hakemistoon, lisää manifesti- ja CSS-viittaukset sekä sijoittaa `client.js`-skriptin ennen `app.js`:ää. Se luo PNG-kuvakkeet ja generoi `sw.js`-tiedostoon lajitellun precache-listan ja sisällöstä johdetun version. Kohdehakemiston pitää olla tyhjä.

```sh
node scripts/build-web.mjs /tmp/scratchpad-chromeos
python3 -m http.server 8000 --bind 127.0.0.1 --directory /tmp/scratchpad-chromeos
```

Avaa `http://127.0.0.1:8000/`. Selain käsittelee localhostin suojattuna kontekstina, jota OPFS, Web Locks ja service worker edellyttävät. Julkaisussa käytä pysyvää HTTPS-alkuperää. Staattisen palvelimen pitää palvella Wasm-tiedosto `application/wasm`-tyypillä. Ensimmäinen käynti tarvitsee verkkoyhteyden shell-tiedostojen lataamiseen; myöhempi offline-käynnistys edellyttää, että service workerin asennus ja precache ovat valmistuneet.

SQLite Wasm -tiedostot on paketoitu polusta `@sqlite.org/sqlite-wasm` versiosta `3.55.0-build1`. Julkaisupaketin ilmoitettu SHA-512-tiiviste on `2ajHNbyUy2uYQRSRJzHOV/AofeV2Cf0EuXg/3oCvlvJa7QXurx2BEn5YiDsCpnUcilXbtc178Tf5um1ZpYZ5BA==`. Lisenssi ja kolmannen osapuolen ilmoitukset ovat `chromeos/vendor/LICENSE.md`-tiedostossa. Build ei asenna npm-paketteja verkosta.

## Toteutettu paikallinen laajuus

`chromeos/client.js` siirtää tunnetut paikalliset pyynnöt yhteen OPFS:ää käyttävään `db-worker.js`-tietokantatyöntekijään. Välilehdet jakavat työntekijän BroadcastChannelin kautta: pyyntö käsitellään kerran ja tulos palautetaan pyynnön tehneeseen välilehteen. Kirjaukset-lista päivittyy automaattisesti paikallisen tallennuksen jälkeen myös muissa saman työtilan välilehdissä; päivityspainiketta ei tarvita. Muiden näkymien tila ei synkronoidu yleisesti. **Työtila → Avaa uusi välilehti** avaa rinnakkaisen näkymän. **Siirry avoimeen työtilaan** pyytää Chromea vaihtamaan välilehteä. Jos Chrome estää vaihtamisen, sen otsikkoon tulee merkki ● Työtila. Tallennustilapyyntö tehdään ensimmäisen paikallisen tallennustoimen yhteydessä. Varsinaisen paikallisen palvelun reitit ja SQLite-taulut ovat `chromeos/store.js`-tiedostossa. Toteutus kattaa paikalliset luonnokset, kirjaukset, työnäkymän tietueet ja historian, päivätilan, työpäivähaun sekä rajatun asetusten luvun. Muualla näkyvät palvelutoiminnot eivät muutu toteutetuiksi sillä, että kuori toimii.

`sw.js` precachettää vain buildin staattiset ohjelmatiedostot, Wasm-sisällön, manifestin ja kuvakkeet. Se ei tallenna API-vastauksia tai käyttäjän työaineistoa Cache APIin. Uusi service worker jää odottamaan nykyisten välilehtien sulkeutumista; se ei pakota päivitystä aktiiviseen työtilaan. SQLite-kanta on erillisessä OPFS-tallennuksessa, ei service workerin välimuistissa.

Chrome-profiili ja sivuston alkuperä eristävät OPFS-kannan. Pelkkä Google-tilin vaihto saman profiilin sisällä ei vaihda kantaa. `settings`-profiili on tässä ensimmäisessä paikallisessa toteutuksessa `default`. ChromeOS-profiilin elinkaari ja sivustotietojen säilytys on varmistettava erikseen. Ulkoiset kalenteri-, Drive-, Docs-, Odoo- ja Gitea-yhteydet eivät kuulu paikallisen shellin valmiuskuittaukseen.

## Käyttäjän päivä

1. Avaa Scratchpad sovellusvalikosta. Kirjoita ensimmäinen muistiinpano ilman erillistä palvelukirjautumista. Odota paikallista kuittausta. Näytä **Valmis offline-käyttöön** vasta kun tarvittavat ohjelmatiedostot ovat välimuistissa ja SQLiteen on onnistuneesti kirjoitettu ja luettu takaisin.
2. Avaa **Aamudaily**. Näytä seuraavan oikean työpäivän tapaamiset, lupaukset ja puheenaiheet paikallisesta kannasta sekä kalenteritiedon tarkistusaika. Jos päivää ei ole haettu, näytä se puuttuvana. Käyttäjä voi päivittää lähteen verkossa.
3. Valitse tapaamismuistiinpanosta **Jatka tehtävänä** tai **Tee tuntiluonnos**. Säilytä lähde, versio ja alkuperäinen teksti. Avaa luonnos heti. Käytä täsmäytyksessä paikallisia projekti- ja tehtäväviitteitä. Työn sisäisyys ja laskutettavuus säilyvät erillisinä ominaisuuksina.
4. Avaa **Kollegan kanssa** ja kirjaa seuraava puheenaihe tai lupaus. **Päivän päättäminen** näyttää aikakriittiset avoimet asiat. Näkymän sulkeminen tai verkon palautuminen ei käynnistä julkaisua.
5. Kun haluat julkaista, tarkista sisältö ja kohde. Näytä kuitti vasta kohteen paluuluvun jälkeen. Jos yhteys katkeaa kesken pyynnön, näytä **Tarkista julkaisun tila**. Tarkista aikaisempi tulos ennen mahdollista uutta kirjoitusta.

## Alustavalinta

Yhteinen julkaisu on asennettava PWA yhdestä pysyvästä HTTPS-osoitteesta. Sama HTML, CSS, suomenkieliset näkymät ja työskentelypolut palvelevat Macia ja Chromebookia. [Google Admin](https://support.google.com/chrome/a/answer/9367354?hl=en) voi asentaa ja kiinnittää verkkosovelluksen pilottiryhmälle. Vakaa osoite on osa tiedon säilymistä, sillä sovelluksen yksityinen levytila kuuluu kyseiselle verkkosivustolle ja selainprofiilille.

[Linux-ympäristö](https://support.google.com/chromebook/answer/9145439?hl=en) mahdollistaisi nykyisen Go-palvelun, Gitin ja Python-apureiden käytön kehittäjän vertailukokeessa. Henkilöstöjakelussa se toisi erillisen asennus- ja ylläpitopolun. PWA:ssa paikallisten ydintoimintojen ensimmäinen siirto selaimeen on toteutettu, mutta näkymien palvelusopimusten laajempi kattavuus ja palautuspolut puuttuvat.

## Jaettava koodi ja uudet osat

| Nykyinen toteutus | Yhteinen selainratkaisu |
|---|---|
| `web/app.js` ja näkymien yhteinen `api(path, options)` | PWA:n paikallinen sovitin on toteutettu tunnistetuille paikallisille toiminnoille. Mac käyttää nykyistä HTTP-sovitinta. Tuntematon paikallinen pyyntö palauttaa virheen eikä siirry automaattisesti verkkoon. |
| `main.go`, `drafts.go`, `workspace.go` | Erota SQL-skeema ja numeroidut migraatiot yhteisiksi resursseiksi. Toteuta selaimeen vastaavat luku-, tallennus-, historiatieto- ja versioristiriitatoiminnot. Varmista sama tulos sopimustesteillä. |
| `local_match.go`, `internal_rules.go`, työpäivä- ja täsmäytyssäännöt | Irrota puhdas sääntölogiikka tietokanta- ja käyttöjärjestelmäkutsuista. Kokeile koostamista erilliseksi Go/Wasm-moduuliksi. Mittaa lataus ja ensimmäinen laskenta ennen valintaa. Käytä samoja vertailutapauksia molemmilla alustoilla. |
| Macin käynnistin ja kertakoodi | Laitteen käyttäjä ja erillinen Chrome-profiili rajaavat paikallisen työtilan. Paikallista HTTP-palvelua tai käynnistyskoodia ei tarvita. Työtilin vaihto ei saa avata edellisen tilin kantaa. |
| `scripts/`, Git ja OAuth-apurit | Korvaa käyttöjärjestelmän komennot palvelukohtaisilla verkkosovittimilla. Puuttuva sovitin estää vain kyseisen ulkoisen toiminnon. |

Paikallisen sovittimen käynnistyskutsut ovat `/api/state`, `/api/drafts`, `/api/daily`, `/api/workspace` ja `/api/settings`; tuetut paikalliset toiminnot on lueteltu yllä. Kerää muiden näkymien käyttämät kutsut sopimuskattavuuteen. Älä palauta tekaistua onnistumista toteuttamattomalle toiminnolle.

## SQLite, keskeytykset ja palautus

- Ensimmäinen SQLite Wasm - ja OPFS-toteutus toimii erillisessä Web Workerissa `opfs-sahpool`-VFS:llä, yhdellä kirjoittajalla, palautuslokilla (`journal_mode=DELETE`) ja asetuksella `synchronous=FULL`. Mittaa kestävyys ChromeOS:ssä. Macin WAL- ja fullfsync-asetuksia ei voi siirtää suoraan selaimeen.
- Käynnistä yksi profiilikohtainen tietokantatyöntekijä ja välitä eri välilehtien tietokantapyynnöt ja tulokset BroadcastChannelin kautta. Avaa suoralinkki sen pyytäneessä välilehdessä. **Työtila → Avaa uusi välilehti** avaa rinnakkaisen näkymän. **Siirry avoimeen työtilaan** pyytää Chromea vaihtamaan välilehteä. Jos Chrome estää vaihtamisen, sen otsikkoon tulee merkki ● Työtila. Versioehto tarkistetaan jokaisella tallennuksella, koska välilehtien käyttöliittymätila ei synkronoidu.
- Pidä pysyvä työtila, luonnokset, viitteet, kuitit ja valitun aineiston hakuteksti SQLitessä. Tarkista FTS5 ennen Drive-haun avaamista. [Service worker](https://web.dev/learn/pwa/service-workers) säilyttää versioidut käyttöliittymä- ja Wasm-tiedostot. Rajaa työaineisto, tunnisteet ja verkkopalveluiden vastaukset pois ohjelmavälimuistista.
- Pyydä [pysyvää tallennustilaa](https://web.dev/articles/persistent-storage) ensimmäisen tallennuksen yhteydessä. Tarkista myönnetty tila ja vapaa kapasiteetti. Jos levy täyttyy, säilytä teksti editorissa, näytä tallentumaton tila ja tarjoa vientiä. Älä vaihda hiljaisesti muistikantaan.
- Tee käyttäjän valitsemalle kohteelle johdonmukainen SQLite-vienti. Odota avoimet kirjoitukset, tarkista skeemaversio ja `quick_check`, lue vienti takaisin ja vertaa tietuemääriä. Palauta ensin uuteen tyhjään työtilaan. Tarkista myös historia, avoimet luonnokset, lähdeviitteet ja julkaisukuitit. Älä siirrä valtuutuksia. Varmista Gitean tiedostoversiot erikseen.
- Selaintietojen tyhjennys, käyttäjäprofiilin poisto tai laitteen nollaus voi hävittää paikallisen kannan. Samassa OPFS-tilassa oleva kopio ei suojaa tältä. Testaa palautus toisessa profiilissa ulkoisesta varmistuksesta sekä Macista Chromebookiin ja takaisin ennen yhteensopivuuslupausta.

## Ulkoiset yhteydet

**Google Calendar, Drive ja Docs.** Käytä selaimelle rekisteröityä OAuth-asiakasta ja [Googlen selainvaltuutusta](https://developers.google.com/identity/oauth2/web/guides/use-token-model). Pidä lyhytikäinen käyttöoikeustunnus muistissa. Tunnista käyttäjä vakaalla, varmennetulla tilitunnisteella ennen tietojen yhdistämistä. Testaa tilinvaihto ja peruutetut oikeudet. Kalenteri päivittyy pyynnöstä. Docs-julkaisu säilyttää lähdeversion tarkistuksen ja automaattisen paluuluvun.

**Odoo MCP.** Tarkista testiyhdyskäytävän selainasiakkaan rekisteröinti, paluuosoite, PKCE ja CORS. Kokeile ensin käyttäjän omien projektien ja tehtävien lukua. Jos suora selainyhteys ei onnistu, käytä rajattua saman alkuperän välityspalvelua. Tuntien valmistelu, täsmäytys ja muokkaus pysyvät paikallisina. Toteutunut työ kirjataan erillisellä käyttäjän toimella.

**Gitea.** Chromebookin localhost ei osoita käyttäjän Macin Giteaan. Valitse pilottiin Chromebookilta saavutettava yksityinen Gitea. Tarkista omistaja ja yksityisyys. Säilytä dokumentin tiedostot, metatiedot ja luonnos yhtenä versiona. Jos suora rajapinta ei kata atomista muutosta tai LFS:ää, toteuta rajattu Git-sovitin. Älä lähetä koko SQLite-kantaa palveluun. Älä väitä arkistointia onnistuneeksi ilman vahvistettua versiota.

## Jakelu ja päivitys

Julkaise staattiset tiedostot, manifesti ja kuvakkeet samasta osoitteesta. Nykyinen service worker käyttää sisällöstä johdettua välimuistiversiota, precachettaa uuden shellin ja jättää uuden työntekijän odottamaan vanhojen välilehtien sulkeutumista. Ensimmäinen migraatio lisää olemassa olevaan rakenteeseen versionumeron transaktiossa. Rakenteen muuttava päivitys ja automaattinen paluu aiempaan versioon ovat vielä testaamatta. Tarkista pilottiryhmän ChromeOS-käytännöistä, säilyvätkö sivustotiedot uloskirjautumisessa.

## Toteutusjärjestys ja kokeet

1. **Ensimmäinen paikallinen työpäivä.** Asenna puhtaalle Chromebookille, irrota verkko, tee muistiinpano, tehtävä ja tuntiluonnos. Sulje selain kesken muokkauksen ja tarkista viimeinen kuitattu versio uudelleenkäynnistyksessä. Testaa toinen välilehti, laitelevon jälkeinen jatkaminen ja täysi levy.
2. **Päivitys ja siirto.** Käytä aiemman julkaisukokeen oikeaa aineistoa. Päivitä sovellus keskeneräisen luonnoksen kanssa. Vertaa lähdettä, historiaa ja kuitteja. Palauta varmistus uuteen profiiliin. Varmista, ettei toisen käyttäjän tietoja näy tyhjässä profiilissa.
3. **Työpäivän polut ja yhteydet.** Kokeile oikeaa kalenteria, puheenaiheita, aamudailya ja päivän päättämistä erikseen. Vertaa samalla tammikuun aineistolla 45 luonnoksen tuloksia Macin 41 projektikohdistukseen ja 9 tehtäväkohdistukseen. Selitä poikkeamat rivikohtaisesti. Jätä tunnit luonnoksiksi. Kokeile arkistointia ja kuittausta Scratchpadin omalla testidokumentilla.
4. **Kollegapilotti.** Vertaa samaa tehtävää Macissa, Chromebookilla ja nykyisessä palvelinsovelluksessa tavallisella ja hitaalla yhteydellä. Mittaa erikseen muutos ruudulla, SQLite-kuittaus ja etäkuittaus (mediaani ja p95), valmiit muokkauskierrokset kymmenessä minuutissa sekä aika valitusta havainnosta käyttökelpoiseen jatkoluonnokseen. Kerää paikallisesti vain kestot ja lukumäärät.

## Avoimet kysymykset ja riskit

Ratkaise pilotin yhteydessä pysyvä HTTPS-osoite, Chrome-profiilien säilytyskäytäntö, varmistuksen kohde, Gitean saavutettavuus ja Odoo-yhdyskäytävän selaintuki. PWA:n päivittävä palvelin voi toimittaa paikallista aineistoa käsittelevää koodia. Rajaa julkaisuvaltuudet, käytä omaa alkuperää ja tarkista riippuvuudet. ChromeOS:n nopeusetu ja tietojen säilyminen pakotetussa sammutuksessa ovat vielä todentamatta.

## Asenna ja jatka työtä selaimessa

Avaa Scratchpad samalla osoitteella ja samassa työtilin Chrome-profiilissa. Odota **Valmis offline-käyttöön**. Kun Chrome tarjoaa asennusta, valitse **Työtila → Asenna Muistilehtiö** ja vahvista asennus selaimessa. Voit jatkaa myös välilehdessä. Eri osoitteeseen tai porttiin avattu työtila käyttää erillistä kantaa.

- [Tapaamisen kirjaus](polut/asiakastapaamisen-kirjaaminen.md) ja [asiakastiedon tarkistus](polut/asiakastiedon-korjaaminen.md) toimivat paikallisesti. Työnäkymässä näkyvät myös aiemmin tallennetut omat kirjaukset sekä haetut kalenteritapahtumat.
- Vain aiemmassa Mac-sovitintilassa valitse **Yhteydet** ja yhdistä sovittimeen. Jos sovitin ja Chrome ovat samalla laitteella paikallisessa osoitteessa, **Kirjaudu Odoo-testiin** käynnistää Scratchpadin kirjautumisen. Avaa muodostunut linkki. Kun saat kuittauksen, palaa tuntikirjauksiin ja päivitä projektit ja tehtävät. Sovittimelle tarvitaan myös `SCRATCHPAD_ODOO_TEST_HELPER`. Etäkäytössä paikallinen paluuosoite ei tavoita toisella laitteella olevaa sovitinta.
- [Oman Driven](polut/oma-drive.md) dokumenttilinkki ohjataan työtilaa pitävään ikkunaan. Jos siirtyminen ei onnistu, tarkista ensin avoimen ikkunan tallentamattomat muutokset.
- Valitse **Työtila → Tarkista päivitykset**. Kun päivitys odottaa, varmista tallennuskuittaus, sulje ikkunat ja avaa sovellus uudelleen.

### Kokeen tulokset

Macin Chromessa käyttäjäkohtainen sovitin haki Odoo-testin oikean luettelon aiemmalla Scratchpad-valtuutuksella. Katselmuksen havainnosta tehtiin paikallinen tuntiluonnos ilman minuutteja. Oma muistutus jäi lähteeseen. Asiakastarkistukseen jätettiin keskeneräinen lähdeviite. Sovittimen ja staattisen palvelun pysäyttämisen jälkeen sivu ladattiin uudelleen. Työnäkymässä näkyi kaksi kirjausta ja asiakastarkistuksen molemmat kentät palautuivat.

Päivitys koonnista 438eeaf841cd4702a5b5 koontiin aa4990a7fda8341c89c9 säilytti lähdekirjauksen, tuntiluonnoksen ja asiakastarkistuksen. Chrome tarjosi asennusta. Asennusta, laitelepoa ja pakkosammutusta Chromebookilla ei kokeiltu. Tässä kokeessa ei uusittu OAuth-valtuutusta eikä tehty ulkoisia kirjauksia. Pysyvän HTTPS-jakelun ja Chromebookilta saavutettavan käyttäjäkohtaisen sovittimen käyttöönotto on avoin.

## Tuntien julkaiseminen

[Oman työn täsmäytys ja julkaisu](polut/tuntikirjaukset.md#täsmäytä-omat-työt-ja-julkaise-toteuma) toimii suoralla selainyhteydellä. Päivitä sekä selainkoonti että Node-välitin. Vanha Mac-sovitintila tukee selaimessa täsmäytystä, mutta lähetys tehdään siinä Macin työnäkymässä. Selain ei lähetä tunteja automaattisesti yhteyden palatessa.

Macin Chrome-kokeessa paikallinen palvelu haki 58 projektia ja 80 tehtävää. Tammikuun 45 luonnoksesta 40 sai projektin, näistä kahdeksan myös tehtävän. Viisi jäi avoimeksi. Erillinen testikanta sisälsi päiväluonnokset ilman vanhaa kalenterivälimuistia ja päätöshistoriaa. Näkymä päivittyi yhdellä ajolla 225 millisekunnissa. Suoran selainversion kuittitilan palautuminen testattiin automaattisesti. Toisen työntekijän koe, oikean rivin luonti ja takaisinluku sekä Chromebook-koe ovat avoinna.

## Konttijakelu yhteiseen HTTPS-osoitteeseen

Kontti palvelee yhden sivuston juurta portissa 8080. Aseta `SCRATCHPAD_ORIGIN` tarkaksi HTTPS-alkuperäksi ilman loppukauttaviivaa. Välitä alkuperäinen Host. Käytä kuormantasaajan ja podin tarkistuksiin `GET /healthz`. Sovellusreitit tarkistavat edelleen Host-otsakkeen. Käyttäjien työtilat pysyvät Chromessa. Kontille ei tarvita pysyvää levyä.

GitHub Actions rakentaa päähaaran selainmuutoksista Linux amd64 -kuvan, käynnistää sen ilman kirjoitettavaa juuritiedostojärjestelmää ja tarkistaa terveysreitin, manifestin sekä julkisen selainasetuksen. Repon Actions-muuttuja `SCRATCHPAD_GOOGLE_WEB_CLIENT_ID` on julkinen selainasiakastunnus. Älä käytä siinä asiakassalaisuutta. Rekisteröi sama HTTPS-alkuperä Googlelle ja `/callback` Odoon kirjautumiselle. Yksityinen Gitea vaatii erikseen saavutettavan arkiston ja julkaisukohtaisen määrityksen.

Lataa vahvistetun commitin `scratchpad-linux-amd64`-artefakti, tarkista SHA256SUMS ja siirrä scratchpad.tar testirekisteriin. Kiinnitä rekisterin palauttama digest ympäristön GitOps-muutoksessa. Paluu tapahtuu palauttamalla aiempi digest. Julkisen lähderepon työnkululla ei ole pilviympäristön kirjoitusoikeuksia.
