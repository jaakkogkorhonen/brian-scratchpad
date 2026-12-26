# Työpäivän päättäminen

Tila. Ehdotus. Pääpolku.

## Käyttö ilman Briania

Tarkista tämän päivän aikakriittiset asiat. Valintojen luonnos säilyy SQLitessä. Tallenna tarkistus erikseen. Voit täydentää [tuntikirjausten luonnosta](tuntikirjaukset.md) ilman että siitä tulee lopettamisen ehto.

## Toimija

Työntekijä omassa työtilassaan.

## Tilanne

Työpäivä on päättymässä. Työntekijä haluaa tarkistaa paikallisista kirjauksista tälle päivälle erääntyvät ja myöhässä olevat kiireelliset velvoitteet, vastaukset, toimitukset ja esteet.

## Tavoite

Kun päätän työpäivän, haluan tarkistaa kiireelliset velvoitteet, vastaukset, toimitukset ja esteet, jotta voin nähdä päivän tilanteen paikallisten kirjausten perusteella.

## Vaiheet

| Vaihe | Toimijan teko | Järjestelmä | Brianin osuus | Näyttö |
|---|---|---|---|---|
| Kiireelliset velvoitteet | Tarkistaa paikallisiin kirjauksiin merkityt tänään erääntyvät ja myöhässä olevat velvoitteet. | Muistilehtiö | Ei ulkoista liitäntää. | [Työn tila][tila] |
| Vastaukset | Tarkistaa paikallisiin kirjauksiin merkityt odottavat vastaukset ja niiden tilan. | Muistilehtiö | Ei ulkoista liitäntää. | [Työn tila][tila] |
| Toimitukset | Tarkistaa tänään erääntyvät ja myöhässä olevat paikallisesti kirjatut toimitukset. | Muistilehtiö | Ei ulkoista liitäntää. | [Työn tila][tila] |
| Esteet | Tarkistaa kirjattujen esteiden tilanteen ja päivittää paikallisen merkinnän tarvittaessa. | Muistilehtiö | Ei ulkoista liitäntää. | [Tallennus][tallennus] |
| Kalenteri ja sitoumukset | Tarkistaa kalenterin käsin ja huomioi mahdolliset Muistilehtiöön kirjaamattomat sitoumukset itse. | Kalenteri ja Muistilehtiö | Kalenteria tai muita järjestelmiä ei lueta. | [Työn tila][tila] |

## Ongelmat

Muistilehtiössä näkymättömät kalenterimerkinnät ja kirjaamattomat sitoumukset voivat jäädä tarkistuksen ulkopuolelle. Paikallinen kirjaus ei vahvista ulkoisen velvoitteen, vastauksen tai toimituksen tilaa.

## Onnistuminen

Työntekijä on tarkistanut paikallisiin kirjauksiin merkityt tänään erääntyvät ja myöhässä olevat kiireelliset velvoitteet, vastaukset, toimitukset ja esteet. Tarkistus ei edellytä yhteenvetoa eikä seuraavan päivän suunnitelmaa.

## Esimerkki

Työntekijä tarkistaa paikallisesti kirjatun tänään erääntyvän toimituksen, myöhässä olevan vastauksen ja avoimen esteen. Hän vertaa tilannetta kalenteriin käsin. Hän voi päivittää yksittäisiä paikallisia kirjauksia, mutta yhteenvetoa tai huomisen suunnitelmaa ei vaadita.

## Oletukset

Polku lukee vain Muistilehtiön paikallisia kirjauksia. Kalenterin tarkistus on käsin tehtävä, eikä polulla ole ulkoisia liitäntöjä.

## Tarvittava tieto

[Työn tila][tila] määrittää, mitä paikallisesti kirjattuja velvoitteita, vastauksia, toimituksia ja esteitä tarkistetaan. Tallennusta tarvitaan vain, jos työntekijä itse päivittää kirjauksen.

## Testit

[Jatkamisen koe][koe] kattaa työn myöhemmän avaamisen. Päivän päätösten tarkistukselle ei ole tässä repossa omaa automatisoitua käyttöliittymätestiä.

[tila]: ../tekninen-design.md#työn-tila
[tallennus]: ../tekninen-design.md#tallennus-ja-uusinta
[koe]: ../tekninen-design.md#jatkamisen-koe

## Tarkista työnäkymän velvoitteet

Tehtävät ja lupaukset ovat mukana iltatarkistuksessa. Valitse **Avaa työ** tarkistaaksesi avoimen kysymyksen ja jatkaaksesi työtä. Erääntyvää työtä ei voi siirtää toiminnolla **Voi odottaa**. Iltatarkistus ei merkitse tehtävää valmiiksi eikä lähetä tuntikirjauksia.

### Vastausta odottavat työt

Tarkista myös odottavien töiden määräajat. Kirjaa saatu vastaus kysymyksen **Kirjaa vastaus** -toiminnolla. Pelkkä iltatarkistuksen kuittaus ei ratkaise kysymystä eikä sulje tehtävää.

## Mihin työaika kului?

Voit merkitä tehtävälle tai omalle lupaukselle työtyypin ja tänään aktiivisesti käyttämäsi minuutit. Laske päivän työjaksot yhteen ja jätä tauot ja odottaminen pois. Jätä minuutit tyhjäksi, jos et tiedä kestoa.

Valitse **Tallenna tarkistus**. Voit korjata minuutit saman päivän aikana tai poistaa havainnon tyhjentämällä minuutit ja tallentamalla uudestaan. Havainto auttaa [seuraavan päivän suunnittelussa](tyopaivan-aloittaminen.md). Se ei päätä tehtävää, kuittaa päivän velvoitteita eikä tee tuntikirjausta.
