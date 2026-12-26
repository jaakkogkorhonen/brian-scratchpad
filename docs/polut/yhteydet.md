# Yhdistä oma työtili

Käynnistä Muistilehtiö valitulla profiililla, esimerkiksi `SCRATCHPAD_PROFILE=oma ./"Käynnistä Muistilehtiö.command"`. Macilla profiilin paikalliset tiedot ovat käyttäjän asetushakemiston alla `brian-scratchpad/profiles/oma/`: kanta `data`-hakemistossa, Google-asetukset `google`-hakemistossa, Odoo-tila `state`-hakemistossa ja Gitea-osoite SQLite-kannassa. Valitse kullekin työtilille oma profiili ennen kirjautumista. Käytä varmistuksessa lähdeprofiilia ja palautuksessa tyhjää kohdeprofiilia. Käynnistyksen yhteydessä terminaalissa näkyy paikallinen osoite ja kertakoodi; avaa osoite selaimessa ja syötä kertakoodi.

## Google Drive

Valitse **Yhdistä Google Drive** ja jatka kirjautumista työtilillä. [Oma Drive](oma-drive.md) käyttää kalenterista erillistä valtuutusta. [Asennus ja Gitea-asetukset](../drive.md).

Drive-julkaisua varten tallenna Yhteydet-asetuksissa yksityisen `scratchpad-drive`-repositorion osoite. HTTPS käy etäpalvelulle; paikallinen Gitea voi käyttää HTTP:tä vain loopback-osoitteessa (`localhost`, `127.0.0.1` tai `::1`). Osoitteeseen ei tallenneta tunnuksia. Gitea-kirjautumisen pitää toimia paikallisen Gitin tunnistetietojen kautta.

Voit käyttää Muistilehtiötä ilman verkkoyhteyksiä. Kun tarvitset kalenterin tai Odoon tietoja, avaa Muistilehtiö työtilisi Chrome-profiilissa. Yhteydet ovat erillisiä.

## Google Kalenteri

Ensiasennuksessa tarvitaan [kalenteriapuri ja Google-asiakastiedosto](../google-yhteys.md). Jos olet jo yhdistänyt kalenterin, siirry suoraan Aamudailyyn.

1. Valitse **Yhteydet → Yhdistä Google Kalenteri**. Valitse Google-ikkunassa työtilisi ja anna kalenteritapahtumien lukuoikeus.
2. Avaa **Aamudaily** ja tarkista suunnittelupäivä. Valitse **Päivitä kalenteri**.
3. Tarkista lähdekalenterin varmennusaika. Jos päivitys ei onnistu, voit jatkaa aiemmin tallennetuilla tiedoilla.

## Odoo-testiyhteys

1. Valitse **Yhteydet → Kirjaudu Odoohon → Jatka työtilillä tässä selainprofiilissa**. Viimeistele kirjautuminen kolmen minuutin kuluessa. Palaa Muistilehtiöön, kun näet ilmoituksen valmiista yhteydestä.
2. Valitse **Tuntikirjaukset → Päivitä projektit ja tehtävät**. Tämä päivittää paikallisen luettelon.
3. Valitse työpäivä ja **Täsmäytä paikallisesti**. Voit tarkistaa päivän Odoo-rivit erikseen valitsemalla **Näytä Odoon testiin kirjatut tunnit**. Kaikki nämä toiminnot jättävät [tunnit luonnoksiksi](tuntikirjaukset.md).

Jos Google näyttää virheen `403 org_internal`, avaa Muistilehtiö työtilin Chrome-profiilissa. Jos kirjautuminen on jo käynnissä, odota sen päättymistä ja käynnistä uusi kirjautuminen. Jos portti 8765 on käytössä, vapauta se kirjautumisen ajaksi. Odoo-haut toimivat myös sen jälkeen, kun muu palvelu on palannut porttiin.
