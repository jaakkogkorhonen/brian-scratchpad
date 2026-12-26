# Scratchpad eli Muistilehtiö

Tuntien valmistelu, täsmäytys ja muokkaus käyttävät nyt samaa paikallista tuntiriviä. [Avaa tuntikirjausten ohje](docs/polut/tuntikirjaukset.md) tai tutustu [kollegajakelun vaiheisiin](docs/kollegajako.md).

Scratchpad on henkilökohtainen työtila Chromessa. Kirjaa kesken jäänyt ajatus, valmistaudu seuraavaan tapaamiseen tai tee muistiinpanosta jatkotehtävä. Go-palvelu ja SQLite toimivat omalla koneella.

**Aloitamme ilman Briania.** Kehitysversio toimii myös ilman Google-tiliä, Giteaa ja tekoälyavustajaa. Google Kalenterin voi kytkeä erikseen. Tuntikirjaukset, asiakastiedon korjaukset ja tapaamisyhteenvedot jäävät omalle laitteelle. Toteutuneet tunnit kirjataan 1.1.2027 alkaen Odoohon. Scratchpad ei lähetä tietoja automaattisesti Odoohon, Brianiin tai HubSpotiin.

[Valitse käyttäjän polku](docs/polut/README.md) · [Tekninen suunnitelma](docs/tekninen-design.md) · [Kollegajako](docs/kollegajako.md) · [Tallennus ja palautus](docs/tallennus.md)

## Työnäkymä

Työnäkymä on toteutettu paikallinen näkymä omien kirjausten ja niihin liittyvien lähteiden selaamiseen. Se suodattaa päivän, henkilön, asiakkaan ja projektin mukaan, näyttää vanhoja merkintöjä vain luettavina lähteinä ja tallentaa omat versioidut kirjaukset SQLiteen. Täsmällinen kenttä- ja HTTP-sopimus sekä toiminnan rajat ovat [Työnäkymän dokumentissa](docs/tyonakyma.md). Nopeustavoitteet ovat suunnittelutavoitteita, eivät mitattuja tuloksia.

## Mitä mitataan

- **Latenssi** – kuinka nopeasti käyttäjä näkee muutoksen.
- **Kadenssi** – kuinka monta kokeilukierrosta käyttäjä ehtii tehdä samassa ajassa.
- **Pivotointi** – kuinka nopeasti tapaamismuistiinpanosta syntyy esimerkiksi jatkotehtävä, asiakastiedon korjaus tai kollegalle tarkoitettu puheenaihe.

Tee sama tehtävä samalla aineistolla paikallisesti ja palvelinsovelluksessa. Erota näkyvä muutos, paikallinen tallennus ja mahdollinen etäkuittaus. [Vertailuohje](docs/tekninen-design.md#työskentelynopeuden-vertailu) kertoo koejärjestelyn. Vertailutuloksia ei vielä ole.

## Käynnistä paikallisesti

Tarvitset Go-työkalut projektin go.mod-tiedoston mukaisesti. Ensimmäinen koonti hakee SQLite-riippuvuudet. Valmis ohjelma sisältää käyttöliittymän ja toimii ilman verkkoyhteyttä.

```sh
go build -o scratchpad .
./scratchpad
```

Avaa Chromessa [Muistilehtiö](http://127.0.0.1:18765). Jätä ohjelma käyntiin. Lopeta se päätteessä painamalla Ctrl+C. Seuraavalla kerralla käynnistä sama ohjelma. Tiedot säilyvät käyttäjän omassa hakemistossa. Selain ei tarvitse laajennusta.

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

Avaa **Aamudaily**. Työpäivänä näet tämän päivän, viikonloppuna seuraavan työpäivän. Voit vaihtaa suunnittelupäivää ja selata työpäiviä molempiin suuntiin. Kalenteri ja tallennettava suunnitelma vaihtuvat yhdessä. Avaa osallistujan kohdalta **Avaa kollega**. Lisää puheenaihe tai lupaus ja palaa Aamudailyyn. Avoin asia näkyy niissä tapaamisissa, joissa sama sähköpostiosoite on osallistujana. Nimenä tallennetun asian voi kohdistaa muokkaamalla kollegan tunnisteeksi kalenterissa näkyvän sähköpostin.

Haun epäonnistuessa sovellus ilmoittaa, jos käytössä on paikallinen kopio. Päivitys käyttää [pääkalenterin tapahtumahakua](https://developers.google.com/workspace/calendar/api/v3/reference/events/list) vain lukemiseen. Ilman suoraa yhteyttä nähtävissä ovat aiemmin tuodut päivät. Tarkista kopion aika. Lataamaton päivä ei ole tyhjä kalenteri.

### Suoran päivityksen käyttöönotto

Jos organisaatiolla on jo lukuoikeudellinen tunnisteapuohjelma, aseta `SCRATCHPAD_CALENDAR_TOKEN_HELPER` sen absoluuttiseen polkuun. Ohjelman pitää kirjoittaa vakiotulosteeseen pelkkä lyhytikäinen Google OAuth -käyttötunnus. Palvelin kutsuu ohjelmaa vain päivittäessään tapahtumia. Älä laita tunnuksia selaimeen, lähdekoodiin tai versionhallintaan.

Mukana tuleva Google OAuth -apuohjelma pyytää vain oikeuden `calendar.events.readonly`. Ota Google Calendar API käyttöön omassa projektissasi ja lataa työpöytäsovelluksen OAuth-asiakastiedosto repon ulkopuolelle. Valitse omassa selaimessasi se Google-tili, jonka pääkalenteria haluat käyttää. Käytä eri Google-tileille eri paikallisia tietohakemistoja.

```sh
uv venv "$HOME/.config/brian-scratchpad/calendar-runtime"
uv pip install --python "$HOME/.config/brian-scratchpad/calendar-runtime/bin/python" google-auth-oauthlib==1.6.0
scripts/connect-calendar /absolute/path/to/desktop-client.json
export SCRATCHPAD_CALENDAR_TOKEN_HELPER="$PWD/scripts/calendar-token"
./scratchpad
```

Apuohjelma säilyttää päivitettävän valtuutuksen käyttäjän omassa tiedostossa `~/.config/brian-scratchpad/google/calendar-user.json` oikeuksilla `0600`. Se ei käytä tai korvaa gcloudin kirjautumisia. Jos Google peruu valtuutuksen, suorita yhteyden muodostus uudelleen. Valtuutuksen voi perua Google-tilin yhteyksistä. Paikallinen SQLite-kopio säilyy erikseen.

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

Muokkaus tallentaa luonnosta SQLiteen. Odota kuittausta ennen sulkemista. Päiväsuunnitelman ja iltatarkistuksen omat tallennuspainikkeet vahvistavat päiväkohtaisen version. Tuntikirjaukset pysyvät luonnoksina. Jos palvelu keskeytyy, käynnistä se uudelleen samasta tietohakemistosta ja avaa sama työ. Älä poista tietokannan vieressä olevaa WAL-tiedostoa. Katso [häiriöohje](docs/tallennus.md).

## Odoo-testitäsmäytys

Käynnistä Scratchpad repon juuresta asetuksella `export SCRATCHPAD_ODOO_TEST_HELPER="$PWD/scripts/odoo-test-read"`. Tarvitset Python 3.10+:n, Codex CLI:n sekä toimistoverkon tai VPN:n. Kirjautumiseen tarvitaan vapaa portti 8765.

Tuntikirjausten **Täsmäytä Odoohon** käyttää vain testikäyttöön tarkoitettua hosted-yhdyskäytävää osoitteessa `https://gateway.test.gcp.gapps.fi/servers/odoo`. Pyyntö tehdään erillisellä Codex app-server -istunnolla ja väliaikaisella MCP-palvelinasetuksella; yhteys ei muuta käyttäjän `config.toml`-tiedostoa. Yhdyskäytävän OAuth-valtuutus on erillinen ja kirjautuminen on nimenomainen komento `scripts/odoo-test-read --login`. Tavallinen täsmäytyspyyntö ei käynnistä kirjautumista.

Täsmäytys hakee projektit työluonnoksen asiakkaan ja tehtävän nimellä ja hakee niille avoimet tehtävät. Se ehdottaa tunnisteita vain, kun asiakas vastaa yksiselitteisesti Odoo-projektin asiakkaaseen ja tehtävä vastaa yksiselitteisesti avoimeen tehtävään. Ehdotus lisätään erilliselle `alustava odoo_test` -riville; luonnoksen omia tekstejä ja minuutteja ei muuteta. Epäselvä haku jää tarkistettavaksi. Tämä testiyhdyskäytävän toiminto on uusi eikä sen onnistunutta live-käyttöä ole vielä todennettu. Se ei kirjaa tunteja eikä korvaa Odoo MCP:n esikatselua tai tallennuskuittausta.

## Tietojen sijainti ja rajat

Paikallinen SQLite-tiedosto ja versiohistoria ovat käyttäjän asetushakemiston alikansiossa `brian-scratchpad`. Macilla se on `~/Library/Application Support/brian-scratchpad`. Voit valita oman erillisen hakemiston asetuksella `SCRATCHPAD_DATA_DIR`. Tiedostoa ei salata sovelluksessa. Käytä vain omalla luotetulla työasemalla. Paikalliset kopiot eivät poistu automaattisesti Gitean käyttöoikeuden muuttuessa.

Brianin verkkohaku, HubSpotin päivitykset ja niiden uudelleenluku ovat [tavoitetilaa](docs/tekninen-design.md). Selainversiossa tapaamisten ja asiakastietojen käsittely päättyy paikalliseen valmisteluun. Se ei julkaise yritystietoja. Käyttäjä tarkistaa ja tekee mahdollisen muutoksen lähdejärjestelmässä.

## Tarkistukset

```sh
go test ./...
go vet ./...
node --test
```

Valinnaisessa lukukokeessa aseta `TEST_BRAIN_BIN` ja `TEST_BRAIN_TASK` osoittamaan omaan ohjelmaan ja olemassa olevaan tehtävään, jolla on jatkotoimi. Aja `go test -count=1 -run TestLocalBrainResume`. Testi lukee paikallisen kopion eikä kirjoita Giteaan.

## Toteutuneiden tuntien kirjaus jälkikäteen

[Paikallinen luonnos ja Odoo-kuitti](docs/polut/tuntikirjaukset.md#jälkikäteinen-kirjaus-scratchpadista) täydentää yllä kuvattua lukutoimintoa. Käynnistä sovellus repon juuresta asetuksella `export SCRATCHPAD_ODOO_COMMIT_HELPER="$PWD/scripts/odoo-test-commit"`. Pidä myös `odoo-test-read` samassa hakemistossa. Apuri käyttää samaa testiyhdyskäytävää ja kirjautumista kuin täsmäytys. Työskentely ja tallennus SQLiteen toimivat ilman yhteyttä. Vain erikseen valittu **Kirjaa Odoohon** voi luoda rivin testiympäristöön.

### Paikallinen täsmäytys

Valitse **Tuntikirjaukset → Täsmäytä Odoon testitietoihin** ja myöhemmin **Täsmäytä paikallisesti**. Molemmat vertaavat luonnoksia SQLiteen tallennettuihin projekteihin ja tehtäviin. Paikallinen uusinta toimii ilman verkkoa. [Kuukauden täsmäytyksen käyttäjäpolku](docs/polut/tuntikirjaukset.md#täsmäytä-kuukausi-paikallisessa-sqlitessä) kuvaa myös aiempien tilausviitteiden käytön. Tunnit jäävät luonnoksiksi.

### Sisäisen työn ja laskutettavuuden mittaus

Avaa **Tuntikirjaukset** ja valitse kuukausi työpäivästä. Uudessa asennuksessa valitse **Päivitä projektit ja tehtävät** koko paikallisen luettelon lataamiseksi. Tämä käyttäjän käynnistämä luku käyttää `scripts/odoo-test-read --catalog` -toimintoa. **Täsmäytä paikallisesti** käsittelee myös sisäiset työt ja projektit, joilla ei ole tehtäviä. Se ei lähetä tuntirivejä. Vanha asiakaskohtainen haku säilyy erillisenä.

[Tarkista ja korjaa ehdotuksia](docs/polut/tuntikirjaukset.md#sisäiset-työt-ja-laskutettavuus) ja seuraa [laskutettavuutta työn tarkoituksen mukaan](docs/tekninen-design.md#työn-tarkoitus-ja-laskutettavuus).
