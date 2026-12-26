# Työpäivän aloittaminen

Avaa **Päivä → Aamudaily**. Valitse päivämäärä tai siirry edelliseen tai seuraavaan työpäivään. Kun olet toisessa päivässä, **Palaa päivään** näyttää oletustyöpäivän päivämäärän. Avaa kollegan asiat painikkeesta, jossa on hänen nimensä.

[Yhdistä oma Google Kalenteri](yhteydet.md) ensimmäistä päivitystä varten.

Tila. Ehdotus. Pääpolku.

## Käyttö ilman Briania

Aamudaily avautuu SQLitestä. Suunnitelman luonnos säilyy päivittäin. Tallenna aamun suunnitelma, kun haluat vahvistaa sen. Jos kalenteri on kytketty, Päivitä kalenteri lukee valitun päivän. Aiemmin hakematon poissaolo voi vaikuttaa oletuspäivään. Briania ei tarvita.

## Toimija

Työntekijä omassa työtilassaan.

## Tilanne

Työntekijä valmistautuu työpäivään etukäteen tai saman päivän aamuna. Esimerkiksi sunnuntaina hän näkee maanantain suunnitelman, ellei maanantai ole pyhäpäivä tai poissaolopäivä. Päivän suunnittelua varten hän tarkistaa edellisen työpäivän avoimet lupaukset ja esteet, päivän kalenterin, käytettävissä olevan ajan sekä tavoitteet.

## Tavoite

Kun aloitan työpäivän, haluan sovittaa edellisen työpäivän avoimet lupaukset ja esteet suunnittelupäivän kalenteriin, käytettävissä olevaan aikaan ja tavoitteisiin, jotta voin suunnitella päivän työt.

## Vaiheet

| Vaihe | Toimijan teko | Järjestelmä | Brianin osuus | Näyttö |
|---|---|---|---|---|
| Edellisen työpäivän tulos | Tarkistaa paikallisista kirjauksista avoimet työt, lupaukset ja esteet sekä viimeisen tuloksen ja seuraavan teon. | Muistilehtiö | Ei ulkoista liitäntää. | [Työn tila][tila] |
| Kalenterin päivänäkymä | Tarkistaa valitun työpäivän tapahtumat paikallisesta kopiosta. Päivänäkymä näyttää nimen ja osallistujan nimen sekä sähköpostiosoitteen sekä siihen täsmäävät henkilö- ja yhteyshenkilöroolit. | Aamudaily ja SQLite-välimuisti | Tapahtuma luetaan SQLitestä. Sille ei päätellä projektia eikä myyntitapaamista. | [Kalenterin liitos][kalenteriliitos] |
| Kollegan asiat | Avaa tapahtuman osallistujan sähköpostiosoitteella kyseisen kollegan aiheet ja lupaukset. | Aamudaily ja Muistilehtiö | Osallistuja kohdistetaan täsmälliseen `person.email`-osoitteeseen. | [Keskustelu kollegan kanssa][kollega] |
| Käytettävissä oleva aika | Arvioi kalenteritapahtumien väliin jäävän ajan ja sovittaa siihen päivän tavoitteet. | Aamudaily ja Muistilehtiö | Kalenterimerkinnät tulevat päivänäkymästä. | [Paikallinen työ][paikallinen] |
| Tavoitteet | Kirjaa tai tarkistaa päivän tavoitteet ja vertaa niitä käytettävissä olevaan aikaan. | Muistilehtiö | Ei ulkoista liitäntää. | [Työn tila][tila] |
| Suunnittelu | Valitsee päivän työt huomioiden lupaukset, esteet, kalenterin, ajan ja tavoitteet. | Muistilehtiö | Ei ulkoista liitäntää. | [Paikallinen työ][paikallinen] |
| Jatkaminen | Avaa valitun työn ja tarkistaa, että sen paikallinen sisältö riittää jatkamiseen. | Muistilehtiö | Ulkoista lähdehakua ei tehdä tässä polussa. | [Kesken jääneen työn jatkaminen][jatkaminen] |

## Ongelmat

Aamudaily lukee vain SQLitea. Tarkista kopion aika ja valitse tarvittaessa **Päivitä kalenteri**. Etusivun **Tuo Brianin tietoja** tallentaa käsiteltävät rivit paikallisesti. Avaa Aamudaily nähdäksesi täsmäävien osallistujien asiakas- ja projektitiedot. Jos lähde ei vastaa, tarkista näkyvä varoitus ja paikallisen kopion aika. Muut kalenterit ja Muistilehtiöön kirjaamattomat sitoumukset eivät näy. Tapahtuman otsikkoa, aikaa tai osallistujia ei käytetä projektin tai myyntitapaamisen automaattiseen valintaan. Puuttuvaa tietoa ei täydennetä arvauksella.

## Onnistuminen

Työntekijällä on päivän suunnitelma, joka huomioi edellisen työpäivän paikalliset avoimet lupaukset ja esteet, pääkalenterin valitun työpäivän tapahtumat ja osallistujat, käytettävissä olevan ajan sekä tavoitteet.

## Esimerkki

Työntekijä tarkistaa Aamudailyssa edellisen työpäivän avoimet lupaukset ja esteet, katsoo pääkalenterin päivänäkymän, arvioi vapaan työajan ja asettaa päivän tavoitteet. Tapahtuman osallistujan sähköpostiosoitteesta hän voi avata tämän kollegan aiheet ja lupaukset.

## Oletukset

Polku käyttää Muistilehtiön paikallisia kirjauksia ja pääkalenterin SQLite-välimuistia. Kalenteritapahtuma ei automaattisesti luo eikä valitse projektiaktiviteettia tai myyntitapaamista. Muut kalenterit ja kirjaamattomat sitoumukset jäävät näkymättä.

## Tarvittava tieto

[Työn tila][tila] sisältää paikallisesti kirjatut tehtävät, havainnot, seuraavat teot ja määräajat. Lupaus tai este näkyy vain, jos se on kirjattu Muistilehtiöön.

## Testit

[Jatkamisen koe][koe] kuvaa työn avaamisen sopimuksen. Aamudailyn suunnittelulle ei ole tässä repossa omaa automatisoitua käyttöliittymätestiä.

[tila]: ../tekninen-design.md#työn-tila
[paikallinen]: ../tekninen-design.md#paikallinen-työskentely-ja-suunnan-vaihtaminen
[jatkaminen]: kesken-jaaneen-tyon-jatkaminen.md
[koe]: ../tekninen-design.md#jatkamisen-koe
[kalenteriliitos]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/docs/kalenterin-liitos.md
[kollega]: keskustelu-kollegan-kanssa.md

## Varaa aikaa keskeneräiselle työlle

Avoimet työt sisältävät myös työnäkymän tehtävät ja lupaukset. Valitse työ, varaa aikaa tai valitse **Avaa** nähdäksesi työn lähteen ja seuraavan teon. Määräpäivä on erillinen kirjauksen päivästä.

### Kun työ odottaa vastausta

Valitse työn kohdalla **Odotan vastausta** nähdäksesi kysymyksen. Kirjaa saatu vastaus ja palaa aamudailyyn. Voit varata työlle aikaa, kun viimeinen siihen liitetty avoin kysymys on ratkaistu. Sähköpostilla kohdistettu kysymys näkyy myös kyseisen osallistujan tapaamisissa.

## Ehdinkö tehdä päivän työt?

1. Tarkista **Ajan käyttö** ja säädä päivän alkua ja loppua. Oletus on 9–17. Tarkista kalenterikopion ajankohta ja koko päivän tapahtumat.
2. Anna halutessasi oma enimmäisaika minuutteina. Käytä sitä esimerkiksi silloin, kun haluat jättää aikaa lounaalle tai kalenteripäivää ei ole vielä ladattu. Tyhjennä kenttä palataksesi kalenterin laskemaan aikaan.
3. Valitse avoimista töistä päivän työt ja arvioi niiden kesto. Vertaa varauksia vapaaseen aikaan. Puuttuva kesto tekee arviosta vajaan.
4. Katso **Aloitettavissa** ja ensimmäinen vapaa väli. Esimerkiksi puolen tunnin tehtävä mahtuu väliin 9.30–10.00. Avaa työ napsauttamalla sen nimeä.
5. Tarkista erääntyvät työt ja vastausta odottavat tehtävät. Jos aikaa puuttuu, muuta valintoja itse ja valitse **Tallenna aamun suunnitelma**.

Aamudaily ei merkitse töitä valmiiksi. Päivän päättäminen on oma tarkistuksensa.

## Kuinka paljon aikaa varaan samanlaiselle työlle?

Kirjoita tehtävän tai oman lupauksen **Työtyyppi** samalla nimellä kuin [päivän tarkistuksessa](tyopaivan-paattaminen.md). Näet havaintojen määrän. Jos aiemmilla työjaksoilla oli arvio, positiivinen erotus kertoo arvion ylittymisestä ja negatiivinen alittumisesta. Virheen itseisarvo kertoo poikkeaman suuruuden suunnasta riippumatta.

Kolmen aiemman työjakson jälkeen voit valita työn ja painaa **Käytä mediaania**. Tarkista heti, mahtuuko työ päivään. Voit muuttaa minuutteja itse. Valitse **Tallenna aamun suunnitelma**.

## Mahtuvatko valitsemani työt päivään?

Valitse tehtävät ja omat lupaukset. Katso **Ajan käyttö** -kohdasta **Valittujen tehtävien ja lupausten työaika**. Jos ennuste puuttuu, tarkista työtyyppi ja havaintomäärä. Voit suunnitella päivän omilla arvioilla heti.

Kun jokaisella työtyypillä on vähintään kolme havaintoa, näet tyypillisen ja varovaisen yhteiskeston. Ne vastaavat simuloitujen kestojen 50. ja 85. prosenttipistettä. Jos varovainen arvio ylittää käytettävissä olevan ajan, kokeile poistaa valinta vähemmän kiireelliseltä työltä. Vertaa muuttunutta ennustetta omiin varauksiisi ja tarkista vapaat välit erikseen. Vastausta odottavat työt jäävät ennusteen ulkopuolelle.


### Tarkista pyhäpäivät selainversiossa

Valitse aamudailyssa **Päivitä kalenteri**. Avaa **Pyhäpäivät** tarkistaaksesi, mitkä päivät Google on merkinnyt virallisiksi pyhäpäiviksi. Tavallinen merkkipäivä ei siirrä suunnittelupäivää. Tiedot säilyvät paikallisesti ja niitä käytetään myös ilman yhteyttä. Jos päivitys epäonnistuu, tarkista edellisen haun aika.
