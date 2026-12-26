# Tuntikirjauksen vertailu vaatimuksiin

| Vaatimus | Toteutus ja näyttö |
| --- | --- |
| Paikallinen työ ensin | SQLite-luonnos ja verkkokutsu ovat erillisiä. Tallennus ei käynnistä lähetystä. |
| Jälkikäteinen kirjaus | Yksi tallennettu versio kerrallaan. Palvelintesti tarkistaa, ettei kirjaus käynnisty ilman esikatselua. |
| Testi oikeilla tiedoilla | Chrome näytti käyttäjän aiemman tuntirivin testiyhdyskäytävästä. Apurin esikatselu havaitsi saman rivin kaksoiskirjaukseksi. Pelkkä paluuluku vahvisti aiemman rivin ja palautti sen Odoo-tunnisteen. |
| Kuitti ja toistojen esto | Regressiotestit kattavat katkoksen, tarkistuksen alkuperäisellä sisällöllä, tunnisteen säilymisen ja uudelleenlähetyksen eston. |
| Älä kirjaa | Kokeessa ei kutsuttu Odoon luontitoimintoa. |

## Avoimet havainnot

Uuden rivin luontia ja siitä seuraavaa kuittausta ei todennettu elävässä Odoo-testissä. Palvelintestit käyttävät eristettyä tietokantaa ja testiapuria. Jos palvelu ei pysty vahvistamaan yksittäistä osumaa, kuitti jää odottamaan tarkistusta.

## Paikallisen täsmäytyksen vertailu

Tammikuun kokeessa alkuperäisten 17 päiväluonnoksen sisältö varmennettiin aiemmalla tarkistussummalla. Testikannan lähtötiedoissa oli 45 riviä, niiden kalenteritiedot, 58 projektia ja 80 avointa tehtävää. Vertailukohdistukset pidettiin erillään syötteistä.

Ensimmäinen Chrome-ajo löysi 39 projektikohdistusta. Kahden taivutusmuodon korjauksen jälkeen 41 projektia ja yhdeksän tehtävää kohdistuivat riveille, ja neljä riviä jäi avoimeksi. Projektin ja tehtävän tunnisteita verrattiin tapahtumittain. Kaikki 45 tulosta vastasivat aiempaa selvitystä. Luonnokset säilyivät eikä Odoo-kuitteja syntynyt.

Viimeinen alkuperäisaineiston paikallinen laskenta vei noin 13 ms ja selaimen mittaama aika pyynnöstä näkymän päivitykseen oli 147 ms. Luku ei sisällä Odoo-hakua eikä mittaa näytön fyysistä piirtoa. Tämä on yhden aineiston toistokoe. Säännöt on kehitetty samaa aineistoa käyttäen, joten tulos ei mittaa tarkkuutta uusissa kuukausissa. Asiakaslaskutuksen oikeellisuutta ei ole vahvistettu.
