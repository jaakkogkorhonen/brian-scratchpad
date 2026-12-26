# Tallennus ja palautus

[Yhteinen Chrome-sovellus](chromeos.md) käyttää kaikilla työpöytäalustoilla SQLite WASMia, OPFS-tallennusta, DELETE-lokia ja FULL-synkronointia. Avaa keskeytyksen jälkeen sama osoite samalla laitteella ja samassa profiilissa. Tarkista viimeinen kuitattu muutos. Älä poista sivustotietoja. [Varmista ja palauta työtila](polut/tyotilan-palautus.md) ennen profiilin vaihtamista. Alla kuvatut tiedostopolut, avainnippu ja WAL koskevat natiiviversiota.

Välilehdet käyttävät yhtä OPFS-tietokantatyöntekijää. BroadcastChannel välittää niiden tietokantapyynnöt työntekijälle ja palauttaa tulokset pyytävään välilehteen. **Kirjaukset** kuuntelee saman työtilan paikallisia tallennuksia ja päivittää tuloksensa automaattisesti, kun toisessa välilehdessä tallennetaan. Käyttäjän ei tarvitse painaa **Päivitä kirjaukset**. Tämä ei ole ulkoinen synkronointi: se ei hae Googlelta, Odoosta tai muusta palvelusta eikä julkaise tietoja. Muiden näkymien tila ei päivity yleisesti välilehtien välillä. Avoinna olevan editorin luonnosta ei korvata Kirjausten listan päivityksellä. Tietueiden versionumerot suojaavat vanhentuneella versiolla tehdyiltä päivityksiltä: ristiriita hylätään, eikä uudempaa sisältöä korvata hiljaisesti. **Työtila → Avaa uusi välilehti** avaa rinnakkaisen näkymän. **Siirry avoimeen työtilaan** pyytää Chromea vaihtamaan välilehteä. Jos Chrome estää vaihtamisen, sen otsikkoon tulee merkki ● Työtila.

## Drive-tiedostot

[Drive-tallennus](drive.md) käyttää tauluja `drive_state`, `drive_files`, `drive_search`, `drive_versions` ja `drive_publications`. SQLitessä on myös haettavaksi tuotu selväkielinen teksti. Varmista erikseen SQLite sekä yksityinen Gitea ja sen LFS-objektit. Valtuutus tallentuu Google-profiiliin tiedostona `drive-user.json` oikeuksin 0600. Pidä jokaisella käyttäjällä erillinen Google-profiili, SQLite-kanta ja Gitea-repo.

## Yhteyksien valtuutukset

Työtila ja lähdetietojen paikalliset kopiot säilyvät SQLitessä. Google- ja Odoo-valtuutukset ovat erillisiä käyttäjäkohtaisia tiedostoja, joiden oikeudet ovat `0600`. Google käyttää oletuksena hakemistoa `~/.config/brian-scratchpad/google` ja Odoo tiedostoa `~/.local/state/brian-scratchpad/odoo-scratchpad-oauth.json`. Älä jaa näitä tiedostoja asennuspaketissa.

Asetuksella `SCRATCHPAD_PROFILE=oma` sovellus eristää profiilin käyttäjän asetushakemistoon: `brian-scratchpad/profiles/oma/data`, `google`, `state` ja `gitea/config.json`. Macilla asetushakemisto on tavallisesti `~/Library/Application Support`. Aseta sama profiili palvelun käynnistykseen sekä `backup`- ja `restore`-komentoihin. Pelkkä Chrome-profiilin vaihto ei vaihda paikallista kantaa tai valtuutuksia.

## Tuntirivin tallennus

Tietueen tunniste ja versio yhdistävät työnäkymän, täsmäytyksen ja kuittauksen. Alkuperäisen päivän tekstiä voi lukea. Sen muokkaus on poistettu käytöstä. Ota ennen päivitystä yhtenäinen SQLite-varmistus esimerkiksi SQLite Backup APIlla. Tarkista palautus erillisessä hakemistossa vertaamalla lähteitä, kohdistuksia ja minuutteja sekä ajamalla `PRAGMA quick_check`.

[Tietomalli ja siirtyminen vanhasta kannasta](tekninen-design.md)

## Mitä säilytetään

Scratchpad tallentaa kaiken pysyvän työtilan paikalliseen SQLite-tietokantaan. Kirjaukset ja historia, päiväkohtainen suunnitelma ja loppuarvio, lomakkeiden luonnokset, tuntikirjaukset, kalenteripäivät, pyhät, poissaolot, käsitellyt Gold-rivit sekä valinnaisen Gitea-yhteyden paikalliset viitteet ja kuitit ovat samassa kannassa. Käyttöliittymän hetkellinen tila, kuten kohdistin, ei ole työn tallennus. Google-valtuus sekä ulkoisen sovittimen omat tunnukset säilyvät erillään.

Työnäkymä tallentaa `workspace_records`-tauluun versioidut kirjaukset ja `workspace_history`-tauluun jokaisen onnistuneen JSON-version. Tallennus ja historia syntyvät samassa SQLite-transaktiossa. `workspace_entities` ja `workspace_links` tukevat asiakkaan, henkilön, kontaktin, projektin ja tehtävän paikallista ryhmittelyä. Vanhojen merkintöjen, kalenteritapahtumien ja tuntirunkojen Työnäkymä-esitys luetaan olemassa olevista paikallisista tiedoista; sitä ei kirjoiteta takaisin lähteeseen. Työnäkymä ei lisää taustasynkronointia.

Oletuspolku Macilla on `~/Library/Application Support/brian-scratchpad/scratchpad.db`. Käytä eri tileille eri tietohakemistoja ja omia kalenterivaltuuksia. Hakemiston oikeudet ovat 0700 ja tietokannan 0600. Käytä paikallista levyä. Älä siirrä avointa kantaa synkronoitavaan kansioon. Kanta on salaamaton. Älä jaa sitä sovelluksen mukana.

## Kun muokkaat

Muistiinpano tallentuu paikallisesti automaattisesti SQLiteen. Drive-editorissa jokainen tekstimuutos ajoittaa paikallisen luonnoksen tallennuksen 500 ms päähän. Tallennukset järjestetään: käynnissä olevan Drive-toiminnon aikana tullut uudempi teksti tallentuu seuraavalla kierroksella käyttäen palautettua versiota. Tuntikirjauksilla, Aamudailylla ja päivän päätöksellä on omat päiväkohtaiset avaimet. Uudelle tavalliselle kirjaukselle on yksi keskeneräinen luonnos. Myös tapaamisella, korjausehdotuksella ja kollegalomakkeella on kullakin yksi luonnospaikka.

Luonnos, Giteaan arkistoitu versio ja Google Docsiin julkaistu versio ovat eri asioita. Paikallinen automaattitallennus kuittaa vain SQLiteen tallennetun luonnoksen. Se ei luo Gitea-versiota eikä julkaise Googleen. Ennen paikallista kuittausta selaimessa oleva muutos voi kadota. Jos näkyy tallennusvirhe, kopioi oma muutos talteen ennen uudelleenlatausta. Vertaa ristiriitatilanteessa molempia versioita. Palvelu ei korvaa uudempaa luonnosta vanhemman välilehden kirjoituksella.

Käyttöliittymän tilaviesti kertoo, onko paikallinen luonnos tallessa, tallentuuko se vai epäonnistuiko tallennus. Virheessä säilytä teksti esimerkiksi kopioimalla se ennen näkymän vaihtoa tai uudelleenlatausta. Tuntirivin esikatselu ei ole Odoo-kuitti. `pending` tarkoittaa, että toiminto odottaa tilan varmistusta; tarkista Odoon rivi ennen mahdollista uusintaa. `confirmed` tarkoittaa, että vastaanottaja vahvisti kirjauksen. `unknown` tarkoittaa, ettei kuittaus ole varmistunut. Älä tulkitse paikallista tallennusta ulkoiseksi kirjaukseksi.

Drive-editori näyttää kolme asiaa erikseen: tällä laitteella olevan luonnoksen, Gitean arkistoversion ja Google Docsin julkaisukuittauksen. Jos Google Docs -julkaisu jäi epäselväksi, tarkista haulla lähdekopio ennen uutta julkaisua. Kalenterin aiemmin haettu paikallinen kopio säilyy lähdehaun epäonnistuessa; käyttöliittymä näyttää kopion viimeisen onnistuneen hakuajan. Päivää, jota ei ole haettu, ei voi tulkita tyhjäksi kalenteriksi.

## Kun sovellus tai Mac sammuu

1. Käynnistä Scratchpad samalla käyttäjällä ja tietohakemistolla. Anna SQLiten avata kanta ja käsitellä tapahtumaloki. Säilytä myös tietokannan vieressä olevat `-wal` ja `-shm` tiedostot.
2. Avaa sama päivä tai kirjaus. Tarkista viimeinen kuitattu muutos. Tarkista ulkoisen kirjauksen tila kohteesta ennen mahdollista uusintaa.
3. Jos tietokanta ei avaudu, pysäytä sovellus ja säilytä koko hakemistosta erillinen yksityinen kopio. Tarkista kopio komennolla `sqlite3 scratchpad.db 'PRAGMA quick_check;'`. Odotettu tulos on `ok`. Älä alusta viallista kantaa vanhan päälle.
4. Palauta varmennettu kopio uuteen profiiliin, esimerkiksi `SCRATCHPAD_PROFILE=palautus ./scratchpad restore /polku/yksityinen-varmistus.db`. Profiilin `data`-hakemiston on oltava tyhjä. Käynnistä sen jälkeen sovellus samalla profiililla ja tarkista viimeisin kirjaus, päivän luonnos, historia ja tuntirivit ennen käyttöä.

## Miksi viimeinen kuitattu muutos säilyy

[Go-palvelu](../main.go) käyttää yhteyskohtaisia asetuksia `journal_mode=WAL`, `synchronous=FULL` ja `fullfsync=ON`. [SQLite WAL](https://sqlite.org/wal.html) säilyttää vahvistetut muutokset lokissa ennen niiden siirtoa päätiedostoon. [FULL](https://sqlite.org/pragma.html#pragma_synchronous) pyytää lokin synkronoinnin jokaisen vahvistuksen yhteydessä. [fullfsync](https://sqlite.org/pragma.html#pragma_fullfsync) pyytää tuetuilla Mac-alustoilla vahvempaa levysynkronointia. Kestävyys riippuu myös levyjärjestelmästä.

Kirjaus ja historia päivitetään samassa tapahtumassa. Luonnoksen versio ja sisältö vaihtuvat yhdessä SQL-lauseessa. [Keskeytyskoe](../drafts_test.go) lopettaa aliprosessin kesken kirjoituksen ja tarkistaa edellisen vahvistuksen, asetukset ja tietokannan eheyden. Koe ei katkaise virtaa fyysiseltä laitteelta.

## Varmistus ennen päivitystä

Luo varmistus sovelluksen ollessa pysäytettynä komennolla `SCRATCHPAD_PROFILE=oma ./scratchpad backup /polku/yksityinen-hakemisto/oma.db`. Kohdetiedostoa ei saa olla ennestään; hakemiston pitää olla yksityinen (`0700`). Komento käyttää SQLite Backup APIa ja tarkistaa kopion `quick_check`-eheystarkistuksella. Palautuskomento hyväksyy vain eheän kopion ja tyhjän profiilin `data`-hakemiston. WAL ei korvaa varmuuskopiota. Automatisoitu varmistus, palautus toiselle koneelle ja sähkökatkokoe ovat avoimia.

## Paikallinen tuntikohdistus

`odoo_test_project_snapshot` ja `odoo_test_task_snapshot` sisältävät viimeksi ladatun projekti- ja tehtäväluettelon. `local_calendar_context` sisältää kalenteriviitteiden paikallisen asiayhteyden. Kalenteripäivän poistaminen poistaa myös kyseisen päivän asiayhteyden. `local_match_rows` sisältää korvattavat tulokset luonnosavaimen ja rivin järjestysnumeron mukaan. `local_decisions` säilyttää käyttäjän valitsemat poikkeukset ja niiden soveltamisalan. Laskenta käyttää yhtä transaktiota. Se ei muuta lähdeluonnoksia eikä luo lähetyskuitteja.

Uusi Scratchpad-asiakas jättää aiemman asiakkaan odoo-oauth.json-tiedoston koskematta. Uudelleenkirjautuminen tallentaa erillisen valtuutuksen. Valtuutuksen poisto koskee uutta tiedostoa.

## Mac-varmistus Chromessa

[Avaa käyttäjän polku](polut/tyotilan-palautus.md). Varmistus käyttää samaa SQLite Backup APIa kuin komentorivi. Sen voi luoda avoimesta työtilasta. Käyttöliittymä tarkistaa tiedoston ennen latauslinkin tarjoamista. Chromen latauspaikka ja tiedoston käyttöoikeudet ovat käyttäjän hallinnassa. Palautuksessa palvelu käsittelee ladatun tiedoston omassa yksityisessä väliaikaishakemistossa. Selain ei voi määrätä palvelimella avattavaa tiedostopolkua.
