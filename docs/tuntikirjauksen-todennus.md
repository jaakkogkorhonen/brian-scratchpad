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
