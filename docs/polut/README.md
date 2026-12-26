# Käyttäjän polut

[Scratchpad Linuxissa](../linux.md) käyttää samaa paikallista Go-palvelua, SQLite-kantaa ja selaimen käyttäjäpolkuja kuin Mac-versio.

[ChromeOS-version työpäivä ja yhteydet](../chromeos.md#työpäivä-ja-yhteydet) kattavat aamudailyn, puheenaiheet, päivän päättämisen, tuntien paikallisen täsmäytyksen ja dokumenttien käsittelyn. Työtila säilyy selainprofiilin SQLitessä. Google toimii suoraan selaimesta. Odoon testiluettelo haetaan saman sivuston Node.js-palvelun kautta. Gitea tarvitsee saavutettavan yksityisen arkiston. Selainpolku ei tarvitse Macin käynnistintä. Chromebookin laitekoe on avoin.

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
| Jatkaa kirjauksesta linkitettyyn tehtävään, lupaukseen, aiheeseen tai lähteeseen päivä-, henkilö-, asiakas- tai projektikontekstissa. | [Työnäkymä](../tyonakyma.md) |

Voit muuttaa luonnosta ja vaihtaa suuntaa paikallisesti myös lähdehaun aikana. [Työskentelynopeuden vertailu](../tekninen-design.md#työskentelynopeuden-vertailu) kertoo, miten hyöty mitataan.

## Työnäkymässä jatkaminen

1. Avaa **Työnäkymä** sivupalkista tai valitse tapaamisen, kirjauksen tai tuntirivin **Jatka työnäkymässä** -toiminto.
2. Tarkastele alkuperäistä lähdettä vain luku -tilassa. Käytä haun sekä päivän, asiakkaan, henkilön ja projektin suodattimia löytääksesi rinnakkaiset kirjaukset.
3. Valitse **Jatka tästä** -kohdasta **+ Tehtävä** tai tee pivot nykyisestä kirjauksesta. Valitse yksi 11 tyypistä: muistiinpano, tapaaminen, tehtävä, lupaus, puheeksi otettava aihe, korjaus, HubSpot, asiakirja, Gitea, tunnit tai muutos.
4. Lisää työn oma teksti ja halutut viitteet. Tallenna. Uusi rivi saa version 1; päivitys kasvattaa versiota. Vanhentunut versio palautuu ristiriitana. Lähteen tunniste, otsikko ja versio säilyvät päivityksessä.

Työnäkymä tallentaa vain paikalliseen SQLite-kantaan. Ulkoisen lähteen avaaminen ei julkaise muokkausta eikä muuta alkuperäistä riviä. Kalenterilähteet luetaan paikallisesta kalenterikopiosta, vanhat kirjaukset paikallisesta tilasta ja tunnit paikallisista tuntirunkoista.

Työpäivän aloitus ja päätös ovat omat polkunsa. Aamudaily näyttää pääkalenterin tapahtumat valitun työpäivän mukaan SQLite-välimuistista. Päivän päättämisessä kalenteri ja Muistilehtiöön kirjaamattomat sitoumukset tarkistetaan edelleen käsin. Kalenteritapahtumaa ei yhdistetä automaattisesti projektiin tai myyntitapaamiseen. Kesken jääneen työn jatkaminen kattaa keskeytyksen, verkkokatkon ja työvälineen vaihdon. Haku ja täsmäytys kuuluvat siihen työhön, jota ne palvelevat.

## Yhteiset lähtökohdat

Tyhjän kannan ensikäyttö alkaa muistiinpanosta. Scratchpad avaa uuden kirjauksen ja näyttää ohjeen **Kirjaa ensimmäinen muistiinpano**. Luonnos tallentuu automaattisesti SQLiteen. Valitse **Jatka tehtävänä** tai **Tee tuntiluonnos** ja tarkista tiedot. Valitse sitten **Tallenna työtilaan**. Sama paikallinen tallenne on avattavissa myöhemmin offline-tilassa. Tämä ei edellytä Google Drivea eikä julkaise tietoja ulkoiseen järjestelmään.

Ensimmäinen jakelu toimii ilman Briania. Polkujen alussa kuvataan paikallinen käyttö. Myöhemmin toteutettavat lähdehaut ja julkaiseminen kuuluvat tavoitetilaan. Katso [tallennus ja palautus](../tallennus.md).

Scratchpadin polun nimi on tiedoston nimi ilman päätettä. Brianille lähtevässä kutsussa käytetään Brianin tunnistamaa polkua [asiakkuuden hoito][asiakkuus] tai [master-datan ylläpito][yllapito]. Pelkkä paikallinen kirjaus ei tee Brian-kutsua.

[pohja]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/docs/polut/README.md
[asiakkuus]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/docs/polut/asiakkuuden-hoito.md
[yllapito]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/docs/polut/master-datan-yllapito.md

## Tapaamisesta tuntien tarkistukseen

Kun teet tapaamisesta tuntiluonnoksen, jatka [Tuntikirjauksissa](tuntikirjaukset.md) samalta riviltä. Valitse työpäivä ja avaa rivi työnäkymässä. Jos työllä ei ole tapaamista, aloita valitulle päivälle **Uusi tuntiluonnos**. Voit jättää toteuman avoimeksi. Päivän päättäminen ei lähetä tunteja Odoohon.

Muistiinpanosta voi tehdä myös tehtävän tai puheenaiheen. Vain tuntirivit kuuluvat tuntiyhteenvetoon. Jos jaat yhden työn osiin, täytä kaikkien osuuksien minuutit erikseen.

[Säilytä työ ja jatka uudella Macilla](tyotilan-palautus.md) kuvaa varmistuksen, palautuksen ja työn tarkistamisen.

[ChromeOS-version käyttöönotto ja offline-kokeen tulokset](../chromeos.md#asenna-ja-jatka-työtä-selaimessa) kattavat tapaamisen, tuntiluonnoksen, asiakastarkistuksen ja päivityksen.

[Asenna, päivitä, palaa tai poista selainversio](julkaisu.md)
