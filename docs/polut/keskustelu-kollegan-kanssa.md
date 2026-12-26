# Keskustelu kollegan kanssa

Tila. Pääpolku. Paikallinen toteutus.

## Käyttö ilman Briania

Avaa kollega kalenterista tai kirjoita osoite. Keskeneräinen lomake jää SQLiteen. Lisää asia, jotta se näkyy avoimissa asioissa. Saman sähköpostin puheenaiheet ja lupaukset näkyvät Aamudailyssa ilman Briania.

## Toimija

Työntekijä omassa Muistilehtiössään.

## Tilanne

Työntekijä muistaa tapaamisten välillä kysymyksen kollegalle. Edellisessä keskustelussa kumpikin lupasi hoitaa oman osuutensa.

## Tavoite

Kun tapaan kollegan, haluan nähdä mitä piti ottaa puheeksi ja mitä olemme luvanneet toisillemme, jotta sovitut asiat eivät unohdu tapaamisten välillä.

## Vaiheet

| Vaihe | Toimijan teko | Järjestelmä | Brianin osuus | Näyttö |
|---|---|---|---|---|
| Valmistautuminen | Valitsee kollegan nimen tai täsmällisen sähköpostiosoitteen ja tarkistaa avoimet aiheet sekä kummankin lupaukset. Aamudailyn kalenteritapahtumasta voi avata osallistujan osoitteella. | Muistilehtiö | Osallistujan osoite kohdistetaan täsmälliseen `person.email`-arvoon. | [Keskustelunäkymä][nakyma] |
| Muistaminen | Lisää asian puheeksi otettavaksi heti kun se tulee mieleen. | Muistilehtiö | Ei kutsua. | [Kirjaus][malli] |
| Sopiminen | Muuttaa aiheen omaksi tai kollegan lupaukseksi ja lisää sovitun päivän. Jos kumpikin lupaa jotakin, kirjaa teot erikseen. | Muistilehtiö | Ei kutsua. | [Kirjaus][malli] |
| Seuranta | Merkitsee käsitellyn aiheen tai toteutuneen lupauksen hoidetuksi. Jättää muut asiat avoimiksi. | Muistilehtiö | Ei kutsua. | [Keskustelunäkymä][nakyma] |
| Seuraava tapaaminen | Palaa saman kollegan asioihin ja avaa tarvittaessa käsitellyn asian uudelleen. | Muistilehtiö | Ei kutsua. | [Keskustelunäkymä][nakyma] |

## Ongelmat

[Asiakastapaamisen kirjaaminen](asiakastapaamisen-kirjaaminen.md) ei erottele kollegalle annettua lupausta kollegalta odotettavasta vastauksesta.

## Onnistuminen

Kun työntekijä avaa saman kollegan uudelleen, hän näkee avoimet aiheet ja lupaukset oikean osapuolen kohdalla. Vain omat lupaukset vaikuttavat [päivän päättämiseen](tyopaivan-paattaminen.md).

## Esimerkki

Työntekijä haluaa kysyä kollegalta aikataulusta. Keskustelussa hän lupaa lähettää arvion ja kollega lupaa tarkistaa resurssit. Arvion lähettämisen jälkeen vain resurssien tarkistus jää seurantaan.

## Oletukset

Käyttäjä erottaa samannimiset kollegat sähköpostiosoitteella. Aamudaily näyttää tapahtuman nimen sekä osallistujan nimen ja täsmällisen `person.email`-osoitteen. Brianin henkilökohdistuksen kenttä on `person.email`; kalenteritapahtumaa ei yhdistetä automaattisesti projektiin tai myyntitapaamiseen.

## Tarvittava tieto

[Paikallinen kirjaus][malli] sisältää kollegan täsmällisen sähköpostiosoitteen, asian, vastuusuunnan, tilan ja mahdollisen sovitun päivän. `topic` on puheenaihe, `mine` oma lupaus ja `theirs` kollegan lupaus. Kaikki kolme kohdistuvat samaan sähköpostiosoitteeseen. Goldin projektin tai myyntitapaamisen kenttiä ei tarvita.

## Testit

[Polun testit](../../tests/catchup.test.js) tarkistavat kohdistuksen ja lupausten suunnan.

[nakyma]: ../../web/catchup.js
[malli]: ../tekninen-design.md#keskustelu-kollegan-kanssa

## Odotan vastausta

1. Avaa **Kollegan kanssa** ja kirjoita henkilön sähköpostiosoite, jos haluat nähdä kysymyksen myös hänen tapaamisissaan. Paikalliseen käyttöön riittää nimi.
2. Valitse **Odotan vastausta**. Kirjoita kysymys ja valitse kaikki työt, joita vastaus koskee. Voit jättää työt valitsematta.
3. Valitse **Tallenna kysymys**. Kysymys tallentuu vain omaan työtilaan. Kysy asia kollegalta haluamassasi kanavassa.
4. Valitse **Kirjaa vastaus**, kirjoita saamasi vastaus ja vahvista **Kirjaa vastaus**. Vastauksen löydät kohdasta **Käsitellyt asiat**.
5. Jos vastaus jäi puutteelliseksi, valitse **Muokkaa vastausta**, tyhjennä vastauskenttä ja tallenna kysymys uudelleen.

Esimerkiksi yksi toimituspäivän vahvistus voi vapauttaa tarjouksen ja käyttöönottosuunnitelman. Jos tarjous odottaa myös hintaa, vain käyttöönottosuunnitelma vapautuu.
