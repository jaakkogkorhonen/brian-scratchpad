# Työpäivän aloittaminen

Tila. Ehdotus. Pääpolku.

## Toimija

Työntekijä omassa työtilassaan.

## Tilanne

Työntekijä aloittaa työpäivän Aamudailylla. Päivän suunnittelua varten hän tarkistaa eilisen avoimet lupaukset ja esteet, päivän kalenterin, käytettävissä olevan ajan sekä tavoitteet.

## Tavoite

Kun aloitan työpäivän, haluan sovittaa eilisen avoimet lupaukset ja esteet tämän päivän kalenteriin, käytettävissä olevaan aikaan ja tavoitteisiin, jotta voin suunnitella päivän työt.

## Vaiheet

| Vaihe | Toimijan teko | Järjestelmä | Brianin osuus | Näyttö |
|---|---|---|---|---|
| Eilisen työ | Tarkistaa paikallisista kirjauksista avoimet työt, lupaukset ja esteet sekä viimeisen tuloksen ja seuraavan teon. | Muistilehtiö | Ei ulkoista liitäntää. | [Työn tila][tila] |
| Kalenteri | Tarkistaa päivän menot käsin ja arvioi niiden väliin jäävän käytettävissä olevan ajan. | Kalenteri ja Muistilehtiö | Kalenteria ei lueta eikä synkronoida. | [Paikallinen työ][paikallinen] |
| Tavoitteet | Kirjaa tai tarkistaa päivän tavoitteet ja vertaa niitä käytettävissä olevaan aikaan. | Muistilehtiö | Ei ulkoista liitäntää. | [Työn tila][tila] |
| Suunnittelu | Valitsee päivän työt huomioiden lupaukset, esteet, kalenterin, ajan ja tavoitteet. | Muistilehtiö | Ei ulkoista liitäntää. | [Paikallinen työ][paikallinen] |
| Jatkaminen | Avaa valitun työn ja tarkistaa, että sen paikallinen sisältö riittää jatkamiseen. | Muistilehtiö | Ulkoista lähdehakua ei tehdä tässä polussa. | [Kesken jääneen työn jatkaminen][jatkaminen] |

## Ongelmat

Kalenterin menot ja Muistilehtiöön kirjaamattomat sitoumukset eivät näy paikallisissa kirjauksissa. Työntekijä tarkistaa kalenterin itse ja lisää tarvittavat tiedot käsin. Puuttuvaa tietoa ei täydennetä arvauksella.

## Onnistuminen

Työntekijällä on päivän suunnitelma, joka huomioi paikallisiin kirjauksiin tallennetut eilisen avoimet lupaukset ja esteet, käsin tarkistetun kalenterin, käytettävissä olevan ajan sekä tavoitteet.

## Esimerkki

Työntekijä tarkistaa Aamudailyssa eilisen avoimet asiakaslupaukset ja esteet, katsoo kalenterin käsin, arvioi vapaan työajan ja asettaa päivän tavoitteet. Hän järjestää työt näiden tietojen mukaan.

## Oletukset

Polku käyttää vain Muistilehtiön paikallisia kirjauksia. Kalenteria ei integroida, eikä polku löydä kirjaamattomia sitoumuksia.

## Tarvittava tieto

[Työn tila][tila] sisältää paikallisesti kirjatut tehtävät, havainnot, seuraavat teot ja määräajat. Lupaus tai este näkyy vain, jos se on kirjattu Muistilehtiöön.

## Testit

[Jatkamisen koe][koe] kuvaa työn avaamisen sopimuksen. Aamudailyn suunnittelulle ei ole tässä repossa omaa automatisoitua käyttöliittymätestiä.

[tila]: ../tekninen-design.md#työn-tila
[paikallinen]: ../tekninen-design.md#paikallinen-työskentely-ja-suunnan-vaihtaminen
[jatkaminen]: kesken-jaaneen-tyon-jatkaminen.md
[koe]: ../tekninen-design.md#jatkamisen-koe
