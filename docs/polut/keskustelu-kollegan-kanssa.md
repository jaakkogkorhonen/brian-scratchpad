# Keskustelu kollegan kanssa

Tila. Pääpolku. Paikallinen toteutus.

## Toimija

Työntekijä omassa Muistilehtiössään.

## Tilanne

Työntekijä muistaa tapaamisten välillä kysymyksen kollegalle. Edellisessä keskustelussa kumpikin lupasi hoitaa oman osuutensa.

## Tavoite

Kun tapaan kollegan, haluan nähdä mitä piti ottaa puheeksi ja mitä olemme luvanneet toisillemme, jotta sovitut asiat eivät unohdu tapaamisten välillä.

## Vaiheet

| Vaihe | Toimijan teko | Järjestelmä | Brianin osuus | Näyttö |
|---|---|---|---|---|
| Valmistautuminen | Valitsee kollegan ja tarkistaa avoimet aiheet sekä kummankin lupaukset. | Muistilehtiö | Ei kutsua. | [Keskustelunäkymä][nakyma] |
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

Käyttäjä erottaa samannimiset kollegat omalla yksilöivällä tunnisteella. Henkilöhakemistoa ei käytetä.

## Tarvittava tieto

[Paikallinen kirjaus][malli] sisältää kollegan, asian, vastuusuunnan, tilan ja mahdollisen sovitun päivän. Goldin kenttiä ei tarvita.

## Testit

[Polun testit](../../tests/catchup.test.js) tarkistavat kohdistuksen ja lupausten suunnan.

[nakyma]: ../../web/catchup.js
[malli]: ../tekninen-design.md#keskustelu-kollegan-kanssa
