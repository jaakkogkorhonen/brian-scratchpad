# Scratchpad eli Muistilehtiö

## Avaa Scratchpad Chromessa

Mac, Windows, Linux ja ChromeOS käyttävät samaa selainpakettia. Avaa julkaistu HTTPS-osoite omassa Chrome-profiilissasi. Kirjoita ensimmäinen muistiinpano ja odota tallennuskuittausta. Kun näet **Valmis offline-käyttöön**, voit avata sovelluksen samasta osoitteesta myös ilman yhteyttä. **Työtila → Asenna Muistilehtiö** on valinnainen.

[Valikko ja käyttäjän polut](docs/polut/README.md) · [Työpäivä ja yhteydet](docs/chromeos.md#työpäivä-ja-yhteydet) · [Siirrä työtila](docs/polut/tyotilan-palautus.md) · [Päivitä sovellus](docs/polut/julkaisu.md)

Työtila kuuluu laitteelle, Chrome-profiilille ja sivuston alkuperälle. Sama linkki toisella laitteella avaa erillisen kannan. Ota varmistus ennen profiilin tai sivustotietojen poistamista. Natiivisovelluksen SQLite-tiedostoa ei avata automaattisesti.

Selaimen välilehdet voivat olla avoinna yhtä aikaa. Ne jakavat yhden OPFS-tietokantatyöntekijän BroadcastChannelin kautta. **Kirjaukset** päivittää paikallisen tuloslistan automaattisesti, kun toinen saman työtilan välilehti tallentaa muutoksen; erillistä päivityspainiketta ei tarvita. Tämä välittää vain saman laitteen, Chrome-profiilin ja sivuston paikallisia muutoksia. Muiden näkymien tila ei päivity yleisesti välilehtien välillä. Versiotarkistus suojaa tallennusristiriidoilta, eikä toisen välilehden päivitys korvaa avoinna olevaa muokkausta. **Työtila → Avaa uusi välilehti** avaa rinnakkaisen näkymän. **Siirry avoimeen työtilaan** pyytää Chromea vaihtamaan välilehteä. Jos Chrome estää vaihtamisen, sen otsikkoon tulee merkki ● Työtila.

### Kokoa ja kokeile paikallisesti

Aja repon juuressa Node.js 26:lla. Kohdehakemiston pitää olla uusi tai tyhjä ja lähdepuun ulkopuolella.

```sh
node scripts/build-web.mjs ../scratchpad-web
node scripts/serve-web.mjs ../scratchpad-web
```

Avaa [paikallinen Scratchpad](http://127.0.0.1:18766/). Työaseman Node.js-palvelinta ei tarvita, kun ylläpitäjä julkaisee paketin yhteisessä osoitteessa. [Julkaisu ja yhteysasetukset](docs/chromeos.md) kuvaavat Google-asiakkaan, Gitean ja Odoon välityksen. Oletuspaketissa ei ole organisaation asetuksia.

### Aiemmat natiivipaketit

[Linuxin](docs/linux.md) ja Macin Go-palvelut säilyvät erillisinä olemassa oleville työtiloille.

### Mac-asennus

[Asennus, päivitys ja palautus](docs/mac-asennus.md). Mac-paketin päivitys 0.1.0 → 0.1.1 on kokeiltu Apple Silicon -Macilla käyttäjäkohtaisella asennuksella. Paikallinen testipaketti ei ole vielä Developer ID -allekirjoitettu tai notarisoitu.

## Oma Drive

[Hae ja käsittele tiedostoja](docs/polut/oma-drive.md) Muistilehtiössä. Google Drive säilyttää alkuperäiset tiedostot, yksityinen Gitea valitut tiedostoversiot ja SQLite paikallisen haun sekä luonnokset. Oma Drive tallentaa muokkaukset automaattisesti paikalliseksi luonnokseksi; Gitea-versio ja Google Docs -julkaisu tehdään erillisillä toiminnoilla. [Yhteydet ja asennus](docs/drive.md).

Tuntien valmistelu, täsmäytys ja muokkaus käyttävät nyt samaa paikallista tuntiriviä. [Avaa tuntikirjausten ohje](docs/polut/tuntikirjaukset.md) tai tutustu [kollegajakelun vaiheisiin](docs/kollegajako.md).

Scratchpad on henkilökohtainen työtila Chromessa. Kirjaa kesken jäänyt ajatus, valmistaudu seuraavaan tapaamiseen tai tee muistiinpanosta jatkotehtävä. Go-palvelu ja SQLite toimivat omalla koneella.

**Aloitamme ilman Briania.** Kehitysversio toimii myös ilman Google-tiliä, Giteaa ja tekoälyavustajaa. Google Kalenterin voi kytkeä erikseen. Tuntikirjaukset, asiakastiedon korjaukset ja tapaamisyhteenvedot jäävät omalle laitteelle. Toteutuneet tunnit kirjataan 1.1.2027 alkaen Odoohon. Scratchpad ei lähetä tietoja automaattisesti Odoohon, Brianiin tai HubSpotiin.

### Ensimmäinen muistiinpano

Tyhjässä kannassa Scratchpad avaa suoraan uuden muistiinpanon ja näyttää ohjeen **Kirjaa ensimmäinen muistiinpano**. Luonnos tallentuu automaattisesti paikalliseen SQLite-kantaan. Kun palaat sovellukseen, voit jatkaa tallennettua muistiinpanoa myös ilman verkkoyhteyttä. Valitse **Jatka tästä → Tehtävä** tai **Jatka tästä → Tunnit**, tarkista lomake ja valitse **Tallenna kirjauksiin**. Alkuperäinen muistiinpano säilyy, ja valittu jatkorivi tallentuu erikseen.

Voit myös valita muistiinpanosta lauseen ja tehdä siitä tehtävän, lupauksen, puheenaiheen, korjausehdotuksen, asiakirjaluonnoksen tai tuntirungon. Sama valitun tekstin toiminto on käytössä tapaamisen ja työtilan tekstikentissä. Tarkista avautuva lomake ennen tallennusta. Paluu vie takaisin lähteeseen ja säilyttää tekstivalinnan. Tapaamisen yksityisistä huomioista voi tehdä tehtävän, lupauksen tai puheenaiheen; niitä ei kopioida muihin luonnostyyppeihin. Kaikki nämä jatkot ovat paikallisia. Korjaus ja asiakirja ovat ehdotuksia, tuntirunko on luonnos eikä mikään niistä itsessään julkaise tai kirjaa tietoa ulkoiseen palveluun.

[Valitse käyttäjän polku](docs/polut/README.md) · [Tekninen suunnitelma](docs/tekninen-design.md) · [Kollegajako](docs/kollegajako.md) · [Tallennus ja palautus](docs/tallennus.md)

## Kirjaukset

Sivupalkin **Kirjaukset** kokoaa vanhat omat kirjaukset, työtilakirjaukset, tuntirunkojen luonnokset ja jo haetut kalenteritapahtumat yhteen hakuun. Rajaa tyypin, tilan, päivän, asiakkaan, henkilön tai projektin mukaan. Kalenteritapahtuma merkitään tuloksessa omana lähteenään. Vanhan kirjauksen otsikko avaa sen alkuperäisen editorin; paluu palauttaa hakurajaukset ja tulosvalinnan. Lähteen avaaminen ei julkaise tai muuta alkuperäistä tietuetta. Kenttä- ja HTTP-sopimus sekä tarkemmat rajat ovat [Kirjausten dokumentissa](docs/tyonakyma.md). Nopeustavoitteet ovat suunnittelutavoitteita, eivät mitattuja tuloksia.

Tekstistä jatkaminen avaa valitulle lauseelle sopivan paikallisen työtilalomakkeen. Uusi rivi säilyttää lähdeviitteen, ja paluu palauttaa lähdetekstiin. Tapaamisen yksityisten huomioiden rajaus säilyy myös jatkotoimissa.

## Mitä mitataan

- **Latenssi** – kuinka nopeasti käyttäjä näkee muutoksen.
- **Kadenssi** – kuinka monta kokeilukierrosta käyttäjä ehtii tehdä samassa ajassa.
- **Pivotointi** – kuinka nopeasti tapaamismuistiinpanosta syntyy esimerkiksi jatkotehtävä, asiakastiedon korjaus tai kollegalle tarkoitettu puheenaihe.

Tee sama tehtävä samalla aineistolla paikallisesti ja palvelinsovelluksessa. Erota näkyvä muutos, paikallinen tallennus ja mahdollinen etäkuittaus. [Vertailuohje](docs/tekninen-design.md#työskentelynopeuden-vertailu) kertoo koejärjestelyn. Drive-julkaisun v3 automaattinen mittaus on 7,87 s SQLite-julkaisun aloituksesta saman dokumentin varmennetun Drive-version luontiin. v2:n 117,65 sekunnin havainto sisältää palautumisen. Mittaukset koskevat eri versioita ja eri vaiheita, joten niistä ei voi laskea nopeusetua eikä tehdä suoraa vertailupäätelmää. Latenssin, kadenssin ja pivotoinnin vertailumittauksia ei ole vielä todennettu.

## Käynnistä aiempi Go-palvelu paikallisesti

Tarvitset Go-työkalut projektin go.mod-tiedoston mukaisesti. Ensimmäinen koonti hakee SQLite-riippuvuudet. Valmis ohjelma sisältää käyttöliittymän ja toimii ilman verkkoyhteyttä.

```sh
go build -o scratchpad .
./"Käynnistä Muistilehtiö.command"
```

Avaa Chromessa [Muistilehtiö](http://127.0.0.1:18765). Syötä käynnistimen näyttämä kertakoodi. Jätä ohjelma käyntiin. Lopeta se päätteessä painamalla Ctrl+C. Seuraavalla kerralla käynnistä sama ohjelma. Tiedot säilyvät käyttäjän omassa hakemistossa. Selain ei tarvitse laajennusta.

### Omat yhteydet ja palautus

Ilman profiilivalintaa vanha työtila säilyy käytössä. Käynnistä erillinen työtila komennolla `SCRATCHPAD_PROFILE=oma ./"Käynnistä Muistilehtiö.command"`. Valitse **Yhteydet** ja tarkista profiili ennen kirjautumista. Käytä eri henkilöille erillisiä Mac-käyttäjätilejä. [Yhteysohje](docs/polut/yhteydet.md) kertoo, miten Google, Odoo ja yksityinen Gitea otetaan käyttöön.

[Varmista ja palauta työtila](docs/tallennus.md#varmistus-ennen-päivitystä) SQLite-kopiosta. Varmistus sisältää paikallisen työaineiston. Säilytä se yksityisesti. Ulkoiset valtuutukset ja Gitean tiedostohistoria säilytetään erikseen.

## Kokeile omaa työpäivää

- [Suunnittele päivä Aamudailyssa](docs/polut/tyopaivan-aloittaminen.md). Näe pääkalenterin tapahtumat valitun työpäivän mukaan SQLite-välimuistista sekä edellisen työpäivän avoimet lupaukset ja esteet. Avaa kollegan asiat tapahtuman osallistujan täsmällisellä sähköpostiosoitteella.
- [Jatka työtä](docs/polut/kesken-jaaneen-tyon-jatkaminen.md). Hae otsikolla tai sisällöllä, muuta kirjausta ja tallenna. Avaa sivu uudelleen tarkistaaksesi tallennuksen.
- [Keskustelu kollegan kanssa](docs/polut/keskustelu-kollegan-kanssa.md). Valitse **Kollegan kanssa** ja kirjaa puheenaiheet, omat lupaukset ja kollegan lupaukset erikseen.
- [Kirjaa tapaaminen](docs/polut/asiakastapaamisen-kirjaaminen.md). Pidä omat havainnot erillään jaettavasta yhteenvedosta.
- [Tarkista asiakastieto](docs/polut/asiakastiedon-korjaaminen.md). Vertaa nykyistä ja ehdotettua arvoa ennen jatkoa.
- [Luonnostele tuntikirjaukset](docs/polut/tuntikirjaukset.md). Valitse **Tuntikirjaukset**, avaa päivä ja tarkista asiakas, Odoo-projekti, mahdollinen tehtävä, kuvaus ja toteutuneet minuutit. **Täsmäytä Odoohon** hakee valitun kuukauden eksplisiittisesti asiakkaalle nimetyt työtehtävät testiyhdyskäytävästä ja lisää yksiselitteiset tunniste-ehdotukset luonnokseen. Se ei lue tai kirjoita Odoo-tuntikirjauksia. [Odoo MCP:n tuntityökalut](https://github.com/Gapps-Oy/gapps-odoo-mcp#timesheets) toimivat edelleen erillisessä MCP-asiakkaassa ilman Briania.
- [Päätä päivä](docs/polut/tyopaivan-paattaminen.md). Tarkista paikallisista kirjauksista tänään erääntyvät ja myöhässä olevat kiireelliset velvoitteet, vastaukset, toimitukset ja esteet. Yhteenvetoa tai huomisen suunnitelmaa ei vaadita.

Aamudaily käyttää pääkalenterin SQLite-välimuistia. Scratchpad etsii kalenteriosoitteella erikseen henkilön ja asiakaskontaktin. Samassa tapaamisessa voi olla molempia. HubSpotin yhteyshenkilöliitos kertoo, keneen tapaaminen liittyy. Se ei yksin osoita läsnäoloa. Päivän päättämisessä kalenterimerkinnät ja Muistilehtiöön kirjaamattomat sitoumukset tarkistetaan käsin.

## Google Kalenteri Aamudailyssa

Avaa **Aamudaily**. Työpäivänä näet tämän päivän, viikonloppuna seuraavan työpäivän. Voit vaihtaa suunnittelupäivää ja selata työpäiviä molempiin suuntiin. Kalenteri ja tallennettava suunnitelma vaihtuvat yhdessä. Valitse osallistujan nimellä merkitty **Avaa**-painike. Lisää puheenaihe tai lupaus ja palaa Aamudailyyn. Avoin asia näkyy niissä tapaamisissa, joissa sama sähköpostiosoite on osallistujana. Nimenä tallennetun asian voi kohdistaa muokkaamalla kollegan tunnisteeksi kalenterissa näkyvän sähköpostin.

Haun epäonnistuessa sovellus ilmoittaa, jos käytössä on paikallinen kopio. Päivitys käyttää [pääkalenterin tapahtumahakua](https://developers.google.com/workspace/calendar/api/v3/reference/events/list) vain lukemiseen. Ilman suoraa yhteyttä nähtävissä ovat aiemmin tuodut päivät. Tarkista kopion aika. Lataamaton päivä ei ole tyhjä kalenteri.

### Suoran päivityksen käyttöönotto

Google Calendar -yhteys käyttää kunkin käyttäjän omaa OAuth-valtuutusta ja paikallista profiilia. Se toimii ilman Codexia. Asennus, profiilin erottelu, ensimmäinen kirjautuminen ja uudelleenyhdistäminen ovat [Google Kalenterin oman yhteyden ohjeessa](docs/google-yhteys.md).

Aamudaily lukee vain paikallista SQLitea. **Päivitä kalenteri** hakee valitun päivän Googlelta ja tallentaa sen paikallisesti. Näet viimeisen onnistuneen haun ajan. Avaaminen, päivän vaihtaminen ja välilehdelle palaaminen eivät käynnistä päivitystä.

### Valinnainen paikallinen tiedostotuonti kehityskäyttöön

Brianin tuotantoyhteys ei ole käytössä. Voit ohittaa tämän vaiheen.

Valitse etusivulta **Tuo Brianin tietoja** ja avaa käsittelemäsi Brianin JSON-tiedosto. Avaa sen jälkeen Aamudaily. Osallistujan alla näkyvät paikalliseen aineistoon täsmäävät tiedot. Tiedot säilyvät seuraavaan käyttökertaan. Sovellus ei lataa koko tietokantaa eikä kirjoita muutoksia takaisin Brianiin.

Paikallinen `POST /api/brian/cache` käyttää samaa istuntotunnistetta kuin muut tallennukset. Se vastaanottaa Goldin `read_entity`-vastauksen kentät, `query`-vastauksen täydennettynä kentällä `entity_type` tai objektin, jonka avaimet ovat Goldin entiteettinimiä ja arvot rivitaulukoita. Käytä rivillä `brian_id`-tunnistetta. Ilman sitä voi täydentää vain yksiselitteisesti tunnistettua olemassa olevaa riviä. Erän enimmäiskoko on 8 MiB. [Tietomalli ja täsmäytys](docs/tekninen-design.md#brianin-paikallinen-tietomalli).

### Päiväkohtainen tuonti toisesta valtuutetusta asiakkaasta

Komento `./scratchpad import-calendar YYYY-MM-DD` lukee vakiosyötteestä kyseisen päivän tapahtumat JSON-taulukkona ja korvaa vain sen päivän SQLite-kopion. Muoto on [GoogleEvent](google.go). Anna ajat RFC 3339 -muodossa tai koko päivän tapahtumalle päivämäärinä, joiden loppuraja on poissulkeva. Tuo vain sallitut osallistujat ilman omaa osoitetta, tilavarauksia ja kieltäytyneitä osallistujia. Älä tuo peruttuja tai itse hylkäämiäsi tapahtumia. Tuonti ei anna sovellukselle pysyvää Google-valtuutta.

## Käytä yksityistä Gitea-varastoa

Valinnainen yhteys employee-scratchpad-brainiin käyttää sen Go-asiakkaasta sovitettua viestien tarkistusta ja asennetun ohjelman omaa koodia. Aseta BRAIN_BIN luotetun ohjelman absoluuttiseen polkuun. Käytä valmiiksi määritettyä yksityistä Gitea-varastoa ja sen paikallista kopiota. Älä käynnistä eri tilejä saman paikallisen tietohakemiston kanssa.

```sh
BRAIN_BIN=/absolute/path/to/brain ./scratchpad
```

Gitean lista käyttää komentoa `start --offline`. Valitun tehtävän luku käyttää sovittimen `resume`-toimintoa ilman verkkoyhteyttä. Yksityiseen Giteaan erikseen lähetetty kirjaus käyttää `checkpoint`-toimintoa ja sisältää havainnon sekä seuraavan teon. Odottava kirjaus ei ole etäkuittaus. Uusi samoilla tiedoilla. Avaa uusin kopio ennen uutta muutosta. Paikallinen tallennus ei itsessään lähetä tietoja.

## Luonnokset ja palautuminen

Muistiinpano tallentuu automaattisesti SQLiteen. Näet erikseen, kun luonnos tallentuu tällä laitteella, kun tallennus on kesken ja kun se epäonnistuu. Virheilmoitus kertoo vaikutuksen ja seuraavan teon. Kopioi oma muutos talteen ennen uudelleenavausta, jos tallennus ei valmistunut. Päiväsuunnitelman ja iltatarkistuksen omat tallennuspainikkeet vahvistavat päiväkohtaisen version.

Tuntirivi pysyy luonnoksena, kunnes valitset erillisen **Kirjaa Odoohon** -toiminnon. Esikatselu ei ole kuitti. Jos Odoo-kirjauksen vastaus on epäselvä, tarkista tila ennen uutta lähetystä; sovellus ei pyydä lähettämään samaa riviä uudelleen sokeasti. Drive-editorissa paikallinen luonnos, Gitea-arkisto ja Google Docs -kuittaus näytetään erillisinä. Epäselvä julkaisukuittaus vaatii ensin haulla tarkistamisen.

Kalenterin avaaminen lukee paikallista kopiota. Valitse **Päivitä kalenteri** hakeaksesi uudet tiedot. Näet haun ajankohdan; epäonnistuminen kertoo, käytetäänkö aiemmin tällä laitteella haettua tietoa. Jos palvelu keskeytyy, käynnistä se uudelleen samasta tietohakemistosta ja jatka tallennettua työtä, myös offline-tilassa. Älä poista tietokannan vieressä olevaa WAL-tiedostoa. Katso [häiriöohje](docs/tallennus.md) ja [palautteen tilasopimus](docs/tekninen-design.md#tilan-palaute).

## Odoo-testitäsmäytys

[Oman työtilin yhdistäminen](docs/polut/yhteydet.md) toimii ilman Codexia. Käynnistin löytää apurit viereisestä `scripts`-hakemistosta. Odoo tarvitsee Python 3.10+:n, pääsyn testiyhdyskäytävään ja kirjautumisen ajaksi vapaan portin 18766. Yhteys käyttää Pythonin vakiokirjastoa. Valitse **Yhteydet → Kirjaudu Odoohon** ja jatka kirjautumista samassa Chrome-työprofiilissa. Komentorivillä vaihtoehto on `scripts/odoo-test-read --login`, joka avaa oletusselaimen.

Tavallinen `./scratchpad` toimii edelleen paikallisesti ilman apureita. [Tekninen design](docs/tekninen-design.md) kuvaa valtuutukset ja testiyhteyden rajat.

## Tietojen sijainti ja rajat

Paikallinen SQLite-tiedosto ja versiohistoria ovat käyttäjän asetushakemiston alikansiossa `brian-scratchpad`. Macilla se on `~/Library/Application Support/brian-scratchpad`. Voit valita oman erillisen hakemiston asetuksella `SCRATCHPAD_DATA_DIR`. Tiedostoa ei salata sovelluksessa. Käytä vain omalla luotetulla työasemalla. Paikalliset kopiot eivät poistu automaattisesti Gitean käyttöoikeuden muuttuessa.

Brianin verkkohaku, HubSpotin päivitykset ja niiden uudelleenluku ovat [tavoitetilaa](docs/tekninen-design.md). Selainversiossa tapaamisten ja asiakastietojen käsittely päättyy paikalliseen valmisteluun. Se ei julkaise yritystietoja. Käyttäjä tarkistaa ja tekee mahdollisen muutoksen lähdejärjestelmässä.

## Tarkistukset

```sh
go test ./...
go vet ./...
node --test
python3 -B -m unittest discover -s tests
```

Valinnaisessa lukukokeessa aseta `TEST_BRAIN_BIN` ja `TEST_BRAIN_TASK` osoittamaan omaan ohjelmaan ja olemassa olevaan tehtävään, jolla on jatkotoimi. Aja `go test -count=1 -run TestLocalBrainResume`. Testi lukee paikallisen kopion eikä kirjoita Giteaan.

## Toteutuneiden tuntien kirjaus jälkikäteen

[Paikallinen luonnos ja Odoo-kuitti](docs/polut/tuntikirjaukset.md#jälkikäteinen-kirjaus-scratchpadista) täydentää yllä kuvattua lukutoimintoa. Käynnistä sovellus repon juuresta asetuksella `export SCRATCHPAD_ODOO_COMMIT_HELPER="$PWD/scripts/odoo-test-commit"`. Pidä myös `odoo-test-read` samassa hakemistossa. Apuri käyttää samaa testiyhdyskäytävää ja kirjautumista kuin täsmäytys. Työskentely ja tallennus SQLiteen toimivat ilman yhteyttä. Vain erikseen valittu **Kirjaa Odoohon** voi luoda rivin testiympäristöön.

### Paikallinen täsmäytys

Valitse **Tuntikirjaukset → Päivitä projektit ja tehtävät** ja sen jälkeen **Täsmäytä paikallisesti**. Jälkimmäinen vertaa luonnoksia SQLiteen tallennettuihin projekteihin ja tehtäviin. Paikallinen uusinta toimii ilman verkkoa. Luettelon haun onnistuminen ja virhe kertovat, milloin käytössä oleva paikallinen luettelo päivitettiin. [Kuukauden täsmäytyksen käyttäjäpolku](docs/polut/tuntikirjaukset.md#täsmäytä-kuukausi-paikallisessa-sqlitessä) kuvaa myös aiempien tilausviitteiden käytön. Tunnit jäävät luonnoksiksi.

### Sisäisen työn ja laskutettavuuden mittaus

Avaa **Tuntikirjaukset** ja valitse kuukausi työpäivästä. Uudessa asennuksessa valitse **Päivitä projektit ja tehtävät** koko paikallisen luettelon lataamiseksi. Tämä käyttäjän käynnistämä luku käyttää `scripts/odoo-test-read --catalog` -toimintoa. **Täsmäytä paikallisesti** käsittelee myös sisäiset työt ja projektit, joilla ei ole tehtäviä. Se ei lähetä tuntirivejä. Vanha asiakaskohtainen haku säilyy erillisenä.

[Tarkista ja korjaa ehdotuksia](docs/polut/tuntikirjaukset.md#sisäiset-työt-ja-laskutettavuus) ja seuraa [laskutettavuutta työn tarkoituksen mukaan](docs/tekninen-design.md#työn-tarkoitus-ja-laskutettavuus).

[Selainversion asennus ja palautus](docs/polut/julkaisu.md) · [Julkaisuprosessi](docs/tekninen-design.md#toistettava-selainjulkaisu)
