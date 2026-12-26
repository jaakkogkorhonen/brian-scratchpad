# Oma Drive, SQLite ja yksityinen Gitea

[Käyttäjän polku](polut/oma-drive.md) · [Tallennus ja palautus](tallennus.md) · [Tekninen suunnitelma](tekninen-design.md)

## Asennus

1. Rakenna palvelu komennolla `go build -o scratchpad .` ja pidä `scripts`-hakemisto sekä käynnistin sen vieressä. Käytä Gitin tunnistetietojen hallintaa Gitealle. Asenna Git LFS suuria binäärejä varten.
2. Käytä [Google-työpöytäsovelluksen asetuksia](google-yhteys.md). Drive-apuri tarvitsee Python 3:n ja käyttää oletuksena kalenterin Python-ympäristöä. Voit valita tulkin muuttujalla `SCRATCHPAD_CALENDAR_PYTHON`. Apuri lukee profiilin `calendar-client.json`-tiedoston tai aiemman kalenterivaltuutuksen asiakasasetukset. Google-projektissa tarvitaan Drive API ja käytettävien tiedostomuotojen Docs-, Sheets- ja Slides-rajapinnat.
3. Valitse yksityisen repon sijainti. Aseta esimerkiksi `SCRATCHPAD_DRIVE_REMOTE=https://gitea.example.org/oma-tunnus/scratchpad-drive.git` tai määritä `SCRATCHPAD_GITEA_URL` ja `SCRATCHPAD_GITEA_OWNER`. Jos asetukset puuttuvat, apuri voi päätellä palvelimen ja käyttäjän tiedoston `~/.config/employee-scratchpad-brain/config.json` kentästä `work.remote`. Apuri ei tarvitse Brain-ohjelmaa. Salaamaton HTTP hyväksytään vain paikalliseen Giteaan.
4. Avaa `Käynnistä Muistilehtiö.command` ja valitse **Yhteydet → Yhdistä Google Drive**. Kirjautumiseen on kolme minuuttia. Google pyytää Driven lukuoikeuden ja Google Docs -asiakirjojen muokkausoikeuden. Valtuutus on laajempi kuin näkymän Oma Drive -rajaus. Sovellus käyttää Docs-kirjoitusta vain erikseen valitun luonnoksen julkaisuun.

## Mitä siirtyy

| Toiminto | Google | SQLite | Yksityinen Gitea |
|---|---|---|---|
| Avaa näkymä tai hae | Ei pyyntöä | Haku nimellä ja tekstillä | Ei pyyntöä |
| Päivitä luettelo | Oman Driven metatiedot ja muutokset | Metatiedot ja muutosten jatkotunniste | Ei pyyntöä |
| Hae tiedosto Giteaan | Lue valittu versio | Hakuteksti ja kuitti | Uusi tiedostoversio |
| Tallenna paikallinen luonnos | Ei pyyntöä | Teksti ja pohjaversio | Ei pyyntöä |
| Arkistoi versio Giteaan | Ei pyyntöä | Luonnos ja kuitti | Oma luonnos |
| Vertaa tai lataa | Ei pyyntöä | Versioviite | Lue valittu tiedosto |
| Julkaise Google Docsiin | Tarkista, muuta ja lue takaisin | Julkaisukuitti ja uusi hakuteksti | Varmennettu lähdeversio |

## Versiointi

Jokaisella tiedostolla on pysyvä hakemisto `<drive-id>/`. Nimen tai kansion vaihto säilyttää saman hakemiston. Tiedostomuodon mukaiset esitykset ovat seuraavat.

- Docs tallentuu Markdownina, tekstinä ja rakenteisena JSONina. [Docs-välilehdet](https://developers.google.com/workspace/docs/api/how-tos/tabs) luetaan myös rakenteiseen esitykseen.
- Sheets tallentuu taulukkona JSONiin ja ensimmäinen välilehti CSV-tiedostoon. Tekstihaku kattaa CSV:n.
- Slides tallentuu tekstinä ja JSONina.
- Muut ladattavat tiedostot tallentuvat nimellä `original.bin`. Alkuperäinen nimi löytyy tiedostosta `metadata.json`. Vähintään 10 MiB:n binäärille käytetään Git LFS:ää. Jos LFS-siirto epäonnistuu, Git-viitettä ei päivitetä.
- Oma muokkaus tallentuu tiedostoon `draft.md`. Tallennuskuitti yksilöi commitin ja siihen sisältyvät esitykset. Tiedostoversio ja luonnos ovat eri asioita.

Gitean omistaja, nimi ja yksityisyys tarkistetaan palvelun rajapinnasta. Ensimmäinen tallennus voi luoda puuttuvan yksityisen repon. Git käyttää väliaikaista paljasta repositoriota. Tiedostoa ei ylläpidetä erillisessä pysyvässä työhakemistossa. Lähdepalveluiden vastaukset käsitellään muistissa, joten suuri tiedosto voi vaatia moninkertaisesti kokoaan vastaavan määrän muistia.

## Muutokset ja häiriöt

`POST /api/drive` käyttää samaa paikallista istuntoa kuin muut näkymät. Ensihaku tallentaa [Drive-muutosrajapinnan](https://developers.google.com/workspace/drive/api/reference/rest/v3/changes/list) jatkotunnisteen ja luettelon samassa transaktiossa. Hakemiston päivitys ei muuta luonnoksen pohjaversiota. Poistuneet lähteet piilotetaan tavallisesta hausta. Keskeneräinen luonnos säilyy. Vanhoja Git-versioita ei poisteta automaattisesti.

Docs-julkaisu tarkistaa Drive-version, muuttaa vain poikkeavan tekstialueen ja käyttää Docsin `requiredRevisionId`-ehtoa. Monivälilehtiset asiakirjat, taulukot ja tekstin seassa olevat muut objektit eivät kuulu julkaisuun. Muokatun alueen muotoilu voi muuttua. Sovellus tarkistaa tekstin uudelleen lähteestä. Google, Git ja SQLite eivät jaa yhtä transaktiota. Keskeytynyt julkaisu voi näkyä Googlessa, vaikka arkistokuittaus puuttuisi. Tarkista lähde ennen uusintaa.

## Todennus

Aja `go test ./...`, `go vet ./...`, `node --test` ja `python3 -B -m unittest discover -s tests`. Erikseen käynnistettävä `SCRATCHPAD_TEST_PRIVATE_GUIDE=yes go test -count=1 -run '^TestDrivePrivateRepositoryGuide$'` kirjoittaa tämän ominaisuuden käyttöohjeen yksityiseen Giteaan ja vertaa takaisin luettua sisältöä alkuperäiseen. Se ei käytä Google Drivea.
