# Käyttäjän polut

## Liikkuminen Scratchpadissa

Päivä-ryhmästä avaat päivän näkymän, Aamudailyn tai päivän päättämisen. Kirjaaminen-ryhmästä löydät **Kirjaukset** ja **Tapaamisen kirjaus**. Ihmiset-ryhmässä ovat kollegan kanssa käsiteltävät asiat ja asiakastiedon tarkistus. Tuntikirjauksiin ja Omaan Driveen pääset suoraan. Kapealla näytöllä avaa **Valikko**. Valinta sulkee valikon. Esc sulkee sen vaihtamatta näkymää.

**Uusi kirjaus** on aina yläreunassa. Avaa **Työtila**, kun tarvitset yhteyksiä, varmistusta, palautusta, versiotietoja tai päivityksiä. Asennus näkyy, jos Chrome tarjoaa sitä. Odottavan päivityksen näet myös valikon ollessa kiinni.

Pidä Aamudaily auki ja valitse **Työtila → Avaa uusi välilehti**. Avaa toisessa välilehdessä vaikkapa tapaamisen kirjaus. Vaihda takaisin valitsemalla **Työtila → Siirry avoimeen työtilaan**. Jos Chrome estää siirtymisen, valitse otsikolla **● Työtila** merkitty välilehti. Kun toinen välilehti kuittaa paikallisen tallennuksen, **Kirjaukset**-näkymän tulokset päivittyvät automaattisesti; **Päivitä kirjaukset** -painiketta ei tarvitse käyttää. Päivitys koskee paikallista Kirjaukset-listaa, eikä se käynnistä ulkoista hakua tai julkaisua. Se ei korvaa avoinna olevan editorin luonnosta. Voit sulkea kumman tahansa välilehden tallennuskuittauksen jälkeen. Osallistujan alla näkyvät vain kirjatut aiheet ja lupaukset.

Scratchpad on selainkäyttöinen Muistilehtiö. Avaa sama pysyvä osoite Chromessa Macilla, Linuxilla, Windowsilla tai ChromeOS:llä. Chrome-profiili ja sivuston osoite rajaavat paikallisen työtilan. Eri profiileilla on erilliset työtilat; tiedot eivät siirry laitteiden välillä itsestään. Siirrä työ varmistuksella. ChromeOS-laitteen asennusta ja käyttöä ei ole vielä todennettu.

[Oma Drive](oma-drive.md) yhdistää tiedostojen haun, Gitea-versiot, luonnokset ja jatkamisen tehtävänä tai tunteina.

[Yhdistä oma työtili](yhteydet.md), kun haluat päivittää Google Kalenterin tai Odoon testiluettelon.

Valitse sen mukaan, mitä haluat saada aikaan. Polku kuvaa tavoitetta, siihen johtavia toimia ja tarkistettavaa tulosta.

| Kun haluat | Valitse |
|---|---|
| Suunnitella päivän Aamudailyssa edellisen työpäivän avointen lupausten ja esteiden, kalenterin, käytettävissä olevan ajan ja tavoitteiden perusteella. | [Työpäivän aloittaminen](tyopaivan-aloittaminen.md) |
| Tarkistaa päivän päätteeksi tälle päivälle erääntyvät ja myöhässä olevat kiireelliset velvoitteet, vastaukset, toimitukset ja esteet. | [Työpäivän päättäminen](tyopaivan-paattaminen.md) |
| Muistaa keskeytyneen työn ja jatkaa toisessa työvälineessä. | [Kesken jääneen työn jatkaminen](kesken-jaaneen-tyon-jatkaminen.md) |
| Valmistautua keskusteluun, muistaa puheeksi otettavat asiat ja seurata molempien lupauksia. | [Keskustelu kollegan kanssa](keskustelu-kollegan-kanssa.md) |
| Jakaa asiakkaan kanssa sovitut asiat tiimille ja pitää omat luonnokset erillään. | [Asiakastapaamisen kirjaaminen](asiakastapaamisen-kirjaaminen.md) |
| Korjata työn aikana löytämäsi virheen yhtiön tiedoissa. | [Asiakastiedon korjaaminen](asiakastiedon-korjaaminen.md) |
| Kirjata päivän työtunnit luonnoksena. | [Tuntikirjaukset](tuntikirjaukset.md) |
| Etsiä ja avata kirjauksia, suodattaa niitä sekä jatkaa tehtävään, lupaukseen tai lähteeseen. | [Kirjaukset ja workspace-tietueen sopimus](../tyonakyma.md) |

Voit muuttaa luonnosta ja vaihtaa suuntaa paikallisesti myös lähdehaun aikana. [Työskentelynopeuden vertailu](../tekninen-design.md#työskentelynopeuden-vertailu) kertoo, miten hyöty mitataan.

## Kirjauksissa etsiminen ja jatkaminen

Seuraava käyttöohje kuvaa toteutettua Kirjaukset-näkymää.

**Toteutettu ensimmäinen erä:** sivupalkin **Kirjaukset** kokoaa vanhat omat kirjaukset, työtilakirjaukset, paikalliset tuntirungot ja haetut kalenteritapahtumat yhteen hakuun. Suodattimet rajaavat tyypin, tilan, asiakkaan, henkilön, projektin ja päivän mukaan. Kalenteritapahtuma näkyy Kalenterivaraus-tunnisteella. Vanha kirjaus avautuu alkuperäisessä editorissaan; paluu palauttaa hakutilan ja kohdistaa aiemman tuloksen. Toteutus on kuvattu [teknisessä suunnitelmassa](../tekninen-design.md#kirjaukset).

**Toteutettu jatko:** muistiinpanon, tapaamisen ja työtilan tekstistä voi valita lauseen ja avata sillä paikallisen tehtävän, lupauksen, puheenaiheen, korjausehdotuksen, asiakirjaluonnoksen tai tuntirungon lomakkeen. Lomake käyttää valmista työtilan tallennusta ja säilyttää lähdeviitteen. Paluu säilyttää lähteen ja tekstivalinnan. Tapaamisen yksityisistä huomioista tarjolla ovat vain tehtävä, lupaus ja puheenaihe; yksityistä tekstiä ei kopioida muihin luonnoksiin. Korjaus ja asiakirja ovat ehdotuksia, ja tunnit jäävät luonnokseksi.

1. Avaa **Kirjaukset** sivupalkista tai siirry sinne tapaamisen, kirjauksen tai tuntirivin jatkotoiminnosta.
2. Hae tekstillä ja rajaa tyypin, tilan, päivän, asiakkaan, henkilön tai projektin mukaan. Tuloksen otsikko avaa tietueen. Vanha oma kirjaus aukeaa alkuperäisessä editorissaan; palaa Kirjauksiin aiemmilla rajauksilla ja valitun tuloksen kohdalle.
3. Valitse tietonäkymän **Jatka tästä** -kohdasta **+ Tehtävä** tai tee pivot nykyisestä kirjauksesta. Valitse yksi 11 tyypistä: muistiinpano, tapaaminen, tehtävä, lupaus, puheeksi otettava aihe, korjaus, HubSpot, asiakirja, Gitea, tunnit tai muutos.
4. Lisää työn oma teksti ja halutut viitteet. Tallenna. Uusi rivi saa version 1; päivitys kasvattaa versiota. Vanhentunut versio palautuu ristiriitana. Lähteen tunniste, otsikko ja versio säilyvät päivityksessä.

Muistiinpanossa, tapaamisessa tai työtilan tekstissä voit vaihtoehtoisesti valita lauseen ja käynnistää jatkon suoraan editorista. Valitse tarjolla oleva tietuetyyppi, tarkista avautuva lomake ja tallenna. Tapaamisen yksityinen teksti rajaa valinnat tehtävään, lupaukseen ja puheenaiheeseen. Paluu vie takaisin samaan lähteeseen ja tekstivalintaan.

Workspace-kirjaukset tallentuvat paikalliseen SQLite-kantaan. Ulkoisen tai vanhan lähteen avaaminen ei julkaise muokkausta eikä muuta alkuperäistä riviä. Kirjaukset-näkymässä vanha muistiinpano avataan alkuperäisessä editorissaan ja paluu palauttaa haun, suodattimet, valinnan ja vierityskohdan. Kalenterilähteet luetaan paikallisesta kalenterikopiosta, vanhat kirjaukset paikallisesta tilasta ja tunnit paikallisista tuntirunkoista.

Työpäivän aloitus ja päätös ovat omat polkunsa. Aamudaily näyttää pääkalenterin tapahtumat valitun työpäivän mukaan SQLite-välimuistista. Päivän päättämisessä kalenteri ja Muistilehtiöön kirjaamattomat sitoumukset tarkistetaan edelleen käsin. Kalenteritapahtumaa ei yhdistetä automaattisesti projektiin tai myyntitapaamiseen. Kesken jääneen työn jatkaminen kattaa keskeytyksen, verkkokatkon ja työvälineen vaihdon. Haku ja täsmäytys kuuluvat siihen työhön, jota ne palvelevat.

## Yhteiset lähtökohdat

Tyhjän kannan ensikäyttö alkaa muistiinpanosta. Scratchpad avaa uuden kirjauksen ja näyttää ohjeen **Kirjaa ensimmäinen muistiinpano**. Luonnos tallentuu automaattisesti SQLiteen. Valitse **Jatka tästä → Tehtävä** tai **Jatka tästä → Tunnit** ja tarkista tiedot. Valitse sitten **Tallenna kirjauksiin**. Sama paikallinen tallenne on avattavissa myöhemmin offline-tilassa. Tämä ei edellytä Google Drivea eikä julkaise tietoja ulkoiseen järjestelmään.

Ensimmäinen jakelu toimii ilman Briania. Polkujen alussa kuvataan paikallinen käyttö. Myöhemmin toteutettavat lähdehaut ja julkaiseminen kuuluvat tavoitetilaan. Katso [tallennus ja palautus](../tallennus.md).

**Tallennuksen palaute erottaa paikallisen luonnoksen, odottavan toiminnon ja ulkoisen kuitin.** Kun luonnos ei tallennu, viesti kertoo, mitä käyttäjä voi tehdä ennen näkymän sulkemista. Kalenterin aiempi paikallinen kopio ja sen viimeisin hakuaika näkyvät, jos lähdehaku epäonnistuu. Odoon kirjauksen epäselvä tila tarkistetaan ennen uutta lähetystä. Drive-editorissa paikallinen luonnos, Gitea-arkisto ja Google Docs -julkaisu ovat erillisiä tiloja. Katso [tilan palaute](../tekninen-design.md#tilan-palaute) ja [tallennusohje](../tallennus.md#kun-muokkaat).

Scratchpadin polun nimi on tiedoston nimi ilman päätettä. Brianille lähtevässä kutsussa käytetään Brianin tunnistamaa polkua [asiakkuuden hoito][asiakkuus] tai [master-datan ylläpito][yllapito]. Pelkkä paikallinen kirjaus ei tee Brian-kutsua.

[pohja]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/docs/polut/README.md
[asiakkuus]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/docs/polut/asiakkuuden-hoito.md
[yllapito]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/docs/polut/master-datan-yllapito.md

## Tapaamisesta tuntien tarkistukseen

Kun teet tapaamisesta tuntiluonnoksen, jatka [Tuntikirjauksissa](tuntikirjaukset.md) samalta riviltä. Valitse työpäivä ja avaa rivi Kirjauksissa. Jos työllä ei ole tapaamista, aloita valitulle päivälle **Uusi tuntiluonnos**. Voit jättää toteuman avoimeksi. Päivän päättäminen ei lähetä tunteja Odoohon.

Muistiinpanosta voi tehdä myös tehtävän tai puheenaiheen. Vain tuntirivit kuuluvat tuntiyhteenvetoon. Jos jaat yhden työn osiin, täytä kaikkien osuuksien minuutit erikseen.

[Säilytä työ ja jatka toisella laitteella](tyotilan-palautus.md) kuvaa varmistuksen, palautuksen ja työn tarkistamisen.

[Selainversion käyttöönotto ja offline-kokeen tulokset](../chromeos.md#asenna-ja-jatka-työtä-selaimessa) kattavat tapaamisen, tuntiluonnoksen, asiakastarkistuksen ja päivityksen.

[Asenna, päivitä, palaa tai poista selainversio](julkaisu.md)

## Kokeile kirjausten löytymistä

Kirjoita havainto ja odota paikallista tallennuskuittausta. Hae siitä muistamallasi lauseella. Avaa tulos otsikosta ja palaa **Takaisin kirjauksiin**. Haku, rajaukset ja valittu rivi säilyvät saman istunnon aikana. Jos näet **Ei osumia**, valitse **Tyhjennä suodattimet**. Kalenterivaraus ja siitä tehty oma muistiinpano voivat molemmat näkyä tuloksissa. Varaus on merkitty erikseen.

## Katselmuksen jatkoehdotukset

- Päivän alussa käyttäjä näkisi ensin seuraavan työpäivän, sen tapaamiset, henkilöiden avoimet puheenaiheet ja vapaan ajan. Päivän lopussa etusijalla olisivat aikakriittiset velvoitteet ja tarkistuksen kattavuus.
- Tuntien tarkistus alkaisi keskeneräisistä kohdistuksista. Työn tarkoitus ja laskutettavuus säilyisivät erillisinä. Drive-muutoksen sovittamisessa käyttäjä näkisi pohjan, oman muutoksen ja uuden lähteen rinnakkain.
- Kirjauksen vieressä näkyisi, onko se tallessa laitteella, arkistossa tai vastaanottavassa palvelussa.
