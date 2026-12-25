# Työpäivän päättäminen

Tila. Ehdotus. Pääpolku.

## Toimija

Työntekijä omassa työtilassaan.

## Tilanne

Työpäivä on päättymässä. Työntekijä haluaa kirjata päivän tilanteen ja varmistaa, että avoimista töistä voi jatkaa myöhemmin.

## Tavoite

Kun päätän työpäivän, haluan kirjata päivän päätökset, avoimet ja valmistuneet asiat sekä seuraavat teot ja tallentaa yhteenvedon, jotta voin jatkaa myöhemmin ilman päivän tapahtumien selvittämistä uudelleen.

## Vaiheet

| Vaihe | Toimijan teko | Järjestelmä | Brianin osuus | Näyttö |
|---|---|---|---|---|
| Päivän läpikäynti | Tarkistaa päivän työt ja erottaa valmistuneet avoimista. | Muistilehtiö | Ei kutsua. | [Työn tila][tila] |
| Päätökset | Kirjaa tehdyt päätökset ja niiden perustana olevat lähteet. | Muistilehtiö | Ei kutsua. | [Työn tila][tila] |
| Avoimet asiat | Kirjaa keskeneräisille töille viimeisen tuloksen, seuraavan teon ja valmistumisehdon. | Muistilehtiö | Ei kutsua. | [Tallennus][tallennus] |
| Seuraavat teot | Tarkistaa, että avoimen työn seuraava teko on riittävän selkeä myöhempää jatkamista varten. | Muistilehtiö | Ei kutsua. | [Jatkamisen koe][koe] |
| Yhteenveto | Tallentaa päivän yhteenvedon ja tarkistaa tallennuksen tilan. | Muistilehtiö | Ei kutsua. | [Tallennus][tallennus] |
| Katko | Jos yhteys puuttuu, tarkistaa paikallisen jonon ja viimeisen varmennusajan. | Muistilehtiö | Ei kutsua. | [Tallennus][tallennus] |

## Ongelmat

Tallentamaton yhteenveto tai epäselvä seuraava teko vaikeuttaa työn jatkamista. Yhteyskatko voi jättää kirjauksen paikalliseen jonoon.

## Onnistuminen

Päivän päätökset, valmistuneet ja avoimet asiat sekä seuraavat teot on tallennettu. Työntekijä näkee, mitkä kirjaukset on varmennettu ja mitkä odottavat yhteyttä.

## Esimerkki

Työntekijä merkitsee yhden tehtävän valmistuneeksi, kirjaa toisen tehtävän tämän päivän tuloksen ja seuraavan teon sekä tallentaa yhteenvedon. Jos yhteys on poikki, hän tarkistaa odottavan kirjauksen ja viimeisen varmennusajan ennen työpäivän päättämistä.

## Oletukset

Työntekijä pystyy tallentamaan työn tilan paikallisesti myös yhteyskatkossa. Paikallinen tallennus ja etävarmennus näytetään eri tiloina.

## Tarvittava tieto

[Työn tila][tila] ja [tallennuksen uusintakäytäntö][tallennus] määrittävät, mitä yhteenvetoon kirjataan ja miten odottavat kirjaukset näytetään.

## Testit

[Jatkamisen koe][koe] kattaa katkon aikaisen kirjauksen ja myöhemmän avaamisen. Päivän päättämiselle ei ole tässä repossa omaa automatisoitua käyttöliittymätestiä.

[tila]: ../tekninen-design.md#työn-tila
[tallennus]: ../tekninen-design.md#tallennus-ja-uusinta
[koe]: ../tekninen-design.md#jatkamisen-koe
