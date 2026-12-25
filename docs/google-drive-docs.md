# Google Drive -dokumentit Muistilehtiössä

Tila. Ehdotus. Tämä sopimus rajaa ensimmäisen Google Docs -lukutoiminnon. Se ei vielä ota käyttöön Drive-yhteyttä eikä muuta tietokantaa.

## Tavoite

Käyttäjä avaa valitsemansa Google Docs -tiedoston Muistilehtiössä. Kun verkkoyhteys ja Google-oikeus ovat käytettävissä, sovellus hakee tiedoston sisällön avaushetkellä ja tallentaa sen paikalliseen SQLiteen. Paikallinen kopio on luettavissa myös verkkokatkossa. Muistilehtiö ei synkronoi taustalla eikä kirjoita Google-dokumenttiin.

## Käyttäjän polku

1. Käyttäjä valitsee tiedoston Google Pickerillä tai avaa tallennetun Drive-viitteen.
2. Muistilehtiö hakee Drive APIsta tiedoston metatiedot ja tarkistaa, että nykyinen Google-valtuus pääsee tiedostoon ja että sisältö voidaan ladata.
3. Muistilehtiö lukee Google Docs -tiedoston `files.export`-rajapinnalla. Ensimmäisen version vientimuoto on PDF, jotta offline-kopio säilyttää sivuasettelun ja avautuu Chromessa ilman omaa HTML-renderöijää. Vientiraja on 10 MB.
4. Sisältö ja lähteen metatiedot tallennetaan samaan SQLite-transaktioon. Vasta onnistuneen commitin jälkeen käyttöliittymä näyttää paikallisen tallennuksen kuitatuksi.
5. Käyttöliittymä näyttää PDF-kopion, linkin alkuperäiseen dokumenttiin, viimeksi haetun ajan ja lähteen viimeisimmän `modifiedTime`-arvon.
6. Seuraava avaus tarkistaa lähteen verkossa. Jos `modifiedTime` on muuttunut, käyttäjälle tarjotaan päivitys. Offline-tilassa avataan olemassa oleva kopio ja merkitään tuoreus vahvistamattomaksi.

Linkin avaaminen ja kopion lukeminen ovat erilliset toiminnot. Google-linkki tarvitsee selaimen Google-istunnon ja voimassa olevan tiedostokohtaisen käyttöoikeuden. SQLite-kopio toimii offline-tilassa, mutta sen sisältö voi olla vanhentunutta. Oikeuden menetys estää uuden haun; vanhan paikallisen kopion säilytys tai poistaminen jää työtilan säilytyssäännön piiriin.

## Käyttöoikeus

Suositeltu tiedoston valintatapa on Google Picker yhdessä `drive.file`-scopen kanssa. Se pyytää pääsyn tiedostoihin, jotka käyttäjä valitsee sovellukselle. Pelkkä `drive.metadata.readonly` ei riitä sisällön vientiin. Jos Picker ei ole käytettävissä, laajaa `drive.readonly`-scopea ei lisätä hiljaisesti: sen OAuth-varmennus- ja turvallisuusarviointivaikutus pitää ratkaista ennen toteutusta.

Pääsy tarkistetaan jokaisella verkkoluvulla. Tiedostosta pyydetään vain tarvittavat kentät, esimerkiksi `id`, `name`, `mimeType`, `modifiedTime`, `webViewLink` ja `capabilities.canDownload`. URL ei ole käyttöoikeustodiste. Token pysyy paikallisessa apuohjelmassa tai käyttöjärjestelmän suojatussa tunnistetallennuksessa; sitä ei palauteta selaimelle eikä tallenneta SQLiteen.

## Paikallinen tietomalli

Lisätään oma taulu, jotta ominaisuus ei muuta nykyisten luonnosten tai päiväkirjausten rakennetta:

```sql
CREATE TABLE drive_documents (
  file_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  web_view_link TEXT NOT NULL,
  source_modified_time TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  export_mime_type TEXT NOT NULL,
  content BLOB NOT NULL,
  content_sha256 TEXT NOT NULL
);
```

Päivitys korvaa yhden tiedoston kopion atomisesti. Epäonnistunut verkko- tai vientipyyntö ei tyhjennä aiempaa sisältöä. Kopio on käyttäjän paikallisessa, salaamattomassa Scratchpad-kannassa, joten sitä ei viedä lokiin, Git-repoon tai virheilmoitukseen.

## Rajaus

- Vain käyttäjän käynnistämä luku ja päivitys.
- Vain Google Docs -tiedostot ensimmäisessä versiossa; ei Sheets-, Slides- tai tavallisten tiedostojen vientiä.
- Ei taustasynkronointia, muokkausta eikä Googleen julkaisemista.
- Ei Brian-, Gitea- tai palvelinsynkronointiriippuvuutta.
- Lataus- ja vientirajat käsitellään näkyvinä virheinä, ja aiempi kopio säilytetään.
- Kanta ja sen käyttöoikeus säilyvät nykyisen [tallennusohjeen](tallennus.md) mukaisina.

## Muutosrajat pitkäikäiselle haaralle

Varsinainen toteutus pidetään omissa tiedostoissa: Drive API -asiakas, OAuth-apuohjelma, `web/drive.html` ja `web/drive.js`. Yhteisiin tiedostoihin tehdään vain välttämätön rekisteröinti: yksi reitti, yksi DB-migraation kutsu sekä yksi etusivun linkki. Käsittelijät eivät muuta `drafts`, `items`, `daily`- tai kalenteritauluja. Näin haaran pääosa voi kehittyä ilman samoihin käyttöliittymä- ja tietomallitiedostoihin osumista.

Ennen yhteisten rivien lisäämistä päivitetään haaran pohja `main`-haaran uusimpaan commit-pisteeseen. Jos mainissa on jo muuttunut sama rekisteröintikohta, ratkaistaan vain kyseinen pieni liitos uudelleen; uutta pohjaa ei yhdistetä ominaisuuden datamalliin. Ominaisuuden muutokset tehdään omissa committeissaan, jotta liitos voidaan rebasettaa ilman sivuvaikutuksia.

## Valmistumisen ehdot

- Valittu Google Docs -tiedosto avautuu ja paikallinen PDF-kopio säilyy Scratchpadin SQLite-kannassa.
- Offline-tilassa viimeisin kuitattu kopio avautuu, ja käyttöliittymä näyttää sen hakuajan sekä vahvistamattoman tuoreuden.
- Verkossa muuttunut lähde tunnistetaan ennen vanhan kopion näyttämistä tuoreena.
- Puuttuva tai peruttu oikeus estää uuden luvun. Virhe ei poista aiempaa kopiota eikä paljasta tokenia.
- Saman tiedoston päivitys ei luo rinnakkaisia kopiorivejä; kesken jäänyt päivitys ei riko edellistä kopiota.
- Googleen ei lähetetä muokkauksia, eikä automaattista taustapyyntöä tehdä.
