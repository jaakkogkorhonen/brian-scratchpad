# brian-scratchpad
A personal workspace for exploring ideas, experimenting with code, and developing unfinished solutions before they find their final form. Compatible with B.R.I.A.N..

## Scratchpad eli Muistilehtiö

Scratchpadissa voit kokeilla ideaa, nähdä tuloksen ja vaihtaa suuntaa odottamatta palvelimen vastausta jokaisella kierroksella. Voit muuttaa luonnoksen rakennetta kesken työn. Yhteisen järjestelmän tietomalli tulee vastaan vasta, kun valitset mitä haluat julkaista.

Kirjaa kesken jääneestä työstä havainto ja seuraava teko. Kun palaat asiaan, näet mistä jatkaa. Asiakastapaamisesta voit erottaa tiimille kuuluvan yhteenvedon omista muistiinpanoistasi ja viedä sen oikealle HubSpotin tapaamiselle.

[Valitse käyttäjän polku](docs/polut/README.md) · [Lue tekninen suunnitelma](docs/tekninen-design.md)

## Käynnistä paikallisesti

Tarvitset Go-työkalut projektin go.mod-tiedoston mukaisesti. Ensimmäinen koonti hakee SQLite-riippuvuudet. Valmis ohjelma sisältää käyttöliittymän ja toimii ilman verkkoyhteyttä.

```sh
go build -o scratchpad .
./scratchpad
```

Avaa Chromessa [Muistilehtiö](http://127.0.0.1:18765). Jätä ohjelma käyntiin. Lopeta se päätteessä painamalla Ctrl+C. Seuraavalla kerralla käynnistä sama ohjelma. Tiedot säilyvät käyttäjän omassa hakemistossa. Selain ei tarvitse laajennusta.

## Kokeile omaa työpäivää

- [Suunnittele päivä Aamudailyssa](docs/polut/tyopaivan-aloittaminen.md). Tarkista eilisen avoimet lupaukset ja esteet, katso kalenteri käsin, arvioi käytettävissä oleva aika ja aseta tavoitteet.
- [Jatka työtä](docs/polut/kesken-jaaneen-tyon-jatkaminen.md). Hae otsikolla tai sisällöllä, muuta kirjausta ja tallenna. Avaa sivu uudelleen tarkistaaksesi tallennuksen.
- [Keskustelu kollegan kanssa](docs/polut/keskustelu-kollegan-kanssa.md). Valitse **Kollegan kanssa** ja kirjaa puheenaiheet, omat lupaukset ja kollegan lupaukset erikseen.
- [Kirjaa tapaaminen](docs/polut/asiakastapaamisen-kirjaaminen.md). Pidä omat havainnot erillään jaettavasta yhteenvedosta.
- [Tarkista asiakastieto](docs/polut/asiakastiedon-korjaaminen.md). Vertaa nykyistä ja ehdotettua arvoa ennen jatkoa.
- [Päätä päivä](docs/polut/tyopaivan-paattaminen.md). Tarkista paikallisista kirjauksista tänään erääntyvät ja myöhässä olevat kiireelliset velvoitteet, vastaukset, toimitukset ja esteet. Yhteenvetoa tai huomisen suunnitelmaa ei vaadita.

Aamudaily ja päivän päätöstarkistus käyttävät paikallisia kirjauksia ja Gitean paikallisia kopioita. Kalenteri tarkistetaan käsin, ja kirjaamattomat sitoumukset jäävät näkymättä. Näillä poluilla ei ole ulkoisia liitäntöjä.

## Käytä yksityistä Gitea-varastoa

Valinnainen yhteys employee-scratchpad-brainiin käyttää sen Go-asiakkaasta sovitettua viestien tarkistusta ja asennetun ohjelman omaa koodia. Aseta BRAIN_BIN luotetun ohjelman absoluuttiseen polkuun. Käytä valmiiksi määritettyä yksityistä Gitea-varastoa ja sen paikallista kopiota. Älä käynnistä eri tilejä saman paikallisen tietohakemiston kanssa.

```sh
BRAIN_BIN=/absolute/path/to/brain ./scratchpad
```

Gitean lista käyttää komentoa `start --offline`. Valitun tehtävän luku käyttää sovittimen `resume`-toimintoa ilman verkkoyhteyttä. Yksityiseen Giteaan erikseen lähetetty kirjaus käyttää `checkpoint`-toimintoa ja sisältää havainnon sekä seuraavan teon. Odottava kirjaus ei ole etäkuittaus. Uusi samoilla tiedoilla. Avaa uusin kopio ennen uutta muutosta. Paikallinen tallennus ei itsessään lähetä tietoja.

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
