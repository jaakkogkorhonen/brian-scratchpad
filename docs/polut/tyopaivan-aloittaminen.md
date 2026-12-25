# Työpäivän aloittaminen

Tila. Ehdotus. Pääpolku.

## Toimija

Työntekijä omassa työtilassaan.

## Tilanne

Työntekijä aloittaa työpäivän ja haluaa muodostaa ajantasaisen kuvan keskeneräisistä töistä ja päivän sitoumuksista.

## Tavoite

Kun aloitan työpäivän, haluan nähdä avoimet työt, odottavat lupaukset, määräajat ja tärkeysjärjestyksen, jotta voin valita seuraavan tehtävän tietoisesti.

## Vaiheet

| Vaihe | Toimijan teko | Järjestelmä | Brianin osuus | Näyttö |
|---|---|---|---|---|
| Avoimet työt | Avaa keskeneräiset työt ja tarkistaa viimeisen tuloksen sekä seuraavan teon. | Muistilehtiö | Ei kutsua, jos tiedot ovat omassa työtilassa. | [Työn tila][tila] |
| Lupaukset | Tarkistaa odottavat lupaukset ja niihin liittyvät kirjaukset. | Muistilehtiö | Ei kutsua. | [Työn tila][tila] |
| Määräajat | Tarkistaa kirjattujen tehtävien määräajat ja merkitsee puuttuvan tiedon tuntemattomaksi. | Muistilehtiö | Ei kutsua. | [Työn tila][tila] |
| Priorisointi | Järjestää työt tärkeysjärjestykseen ja valitsee seuraavan teon. | Muistilehtiö | Ei kutsua. | [Paikallinen työ][paikallinen] |
| Jatkaminen | Avaa valitun työn ja tarkistaa, että sen lähde ja tila riittävät jatkamiseen. | Muistilehtiö | Lähdehaku vain tarvittaessa ja käyttäjän oikeuksilla. | [Kesken jääneen työn jatkaminen][jatkaminen] |

## Ongelmat

Työn tilasta voi puuttua määräaika tai lupauksen sisältö. Puuttuva tieto merkitään tuntemattomaksi eikä sitä täydennetä arvauksella.

## Onnistuminen

Työntekijä näkee avoimet työt, odottavat lupaukset, määräajat ja tärkeysjärjestyksen sekä valitsee työn, jonka seuraava teko on ymmärrettävä.

## Esimerkki

Työntekijä avaa päivän alussa keskeneräiset tehtävät, huomaa odottavan asiakaslupauksen ja kirjatun määräajan sekä siirtää tämän työn päivän ensimmäiseksi. Hän avaa työn ja tarkistaa lähteen ennen jatkamista.

## Oletukset

Työtilaan tallennettu tila on saatavilla. Lähteen ajantasaisuus tarkistetaan erikseen, kun tehtävä sitä edellyttää.

## Tarvittava tieto

[Työn tila][tila] sisältää tehtävän, havainnon, seuraavan teon, valmistumisehdon ja varmennusajan. Lupaus tai määräaika näytetään vain, jos se on kirjattu.

## Testit

[Jatkamisen koe][koe] kuvaa työn avaamisen sopimuksen. Päivän aloitukselle ei ole tässä repossa omaa automatisoitua käyttöliittymätestiä.

[tila]: ../tekninen-design.md#työn-tila
[paikallinen]: ../tekninen-design.md#paikallinen-työskentely-ja-suunnan-vaihtaminen
[jatkaminen]: kesken-jaaneen-tyon-jatkaminen.md
[koe]: ../tekninen-design.md#jatkamisen-koe
