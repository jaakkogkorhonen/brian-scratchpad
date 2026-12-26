# Yhdistä oma työtili

## Aloita selaimessa

Avaa Scratchpadin pysyvä osoite Chromessa Macilla, Linuxilla, Windowsilla tai ChromeOS:llä. Käytä aina samaa osoitetta ja omaa Chrome-profiilia: paikallinen työtila kuuluu näille, eikä se siirry automaattisesti toiselle laitteelle tai profiiliin. Siirrä työ tarvittaessa [varmistuksella](tyotilan-palautus.md). ChromeOS-laitetta ei ole vielä testattu.

1. Avaa julkaistu Scratchpad-osoite Chromessa. Valitse haluamasi Chrome-profiili. Eri profiili on erillinen paikallinen työtila. Voit kirjoittaa ensimmäisen muistiinpanon heti.
2. Tarkista paikallinen tallennuskuittaus ja kokeile **Jatka tästä → Tehtävä**.
3. Valitse **Työtila → Yhteydet** ja yhdistä tarvitsemasi palvelu. Työtilan tiedot säilyvät tässä Chrome-profiilissa myös kirjautumisen päätyttyä.

## Selainversion yhteydet

[Asenna ja jatka työtä selaimessa](../chromeos.md#asenna-ja-jatka-työtä-selaimessa). Valitse **Työtila → Yhteydet → Valitse Google-työtili**. Päivitä kalenteri aamudailyssa. Hae Oma Drivessa nimellä ja valitse **Päivitä luettelo**. Avaa valittu Google Docs -asiakirja. Sen teksti ja luonnos säilyvät tässä selainprofiilissa.

Valitse **Työtila → Yhteydet → Yhdistä Odoo-testiin** ja käytä työtiliä. Valitse **Tuntikirjaukset → Päivitä projektit ja tehtävät**. Tarkista haetut määrät ja valitse **Täsmäytä paikallisesti**.

Kun oma arkisto on määritetty, valitse **Yhdistä yksityiseen Giteaan**. Tarkista arkiston osoite ennen käyttöavaimen antamista. Valitse Oma Drivessa **Näytä Giteassa arkistoidut tiedostot** tai avaa yksittäinen dokumentti ja valitse **Hae tiedosto Giteaan**. Google Docs -julkaisu tehdään erikseen.

**Katkaise yhteydet** päättää sovelluksen muistissa olevat istunnot. Palvelun oma käyttöoikeus säilyy, kunnes se perutaan palvelussa tai vanhenee. Paikallinen työ jatkuu myös yhteyden katkaisun jälkeen. Eri työntekijät tarvitsevat omat Chrome-profiilit ja omat lähdeyhteydet.

Luettelon päivitys näyttää työntekijän ja yrityksen. Käytä jokaiselle työntekijälle omaa työtilaa. Jos tunniste vaihtuu, vanha luettelo jää käyttöön paikallista työtä varten. Palaa alkuperäiselle tilille ennen [tuntien julkaisua](tuntikirjaukset.md#täsmäytä-omat-työt-ja-julkaise-toteuma).

## Paikallinen kehitys- tai pakettikäynnistys

Paketin ylläpitäjä rakentaa selainversion komennolla `node scripts/build-web.mjs <kohdehakemisto>` ja käynnistää paikallisen web-palvelun komennolla `node scripts/serve-web.mjs <kohdehakemisto>`. Vanha `build-chromeos.mjs`-alias toimii edelleen. Käyttäjä avaa saman palvelimen ilmoittaman osoitteen Chromessa. Nämä ovat ylläpito-ohjeita; julkaistun Scratchpadin käyttäjä ei tarvitse komentoriviä.

## Erillisen Go-paketin yhteydet

Seuraavat käynnistin- ja apuriohjeet koskevat vain aiempaa natiivipakettia.

### Uusi valtuutus tai vaihda työtilaa

Valitse **Kirjaudu uudelleen** saman työtilin valtuutuksen uusimiseksi. **Poista paikallinen valtuutus** poistaa valitun palvelun tallennetun kirjautumistiedon. Aiemmin haetut tiedot, luonnokset, Googlen asiakasasetukset ja palvelussa annetut oikeudet säilyvät. Sulje työtilan välilehdet ennen työtilin vaihtoa. Käytä eri henkilöille erillisiä Chrome-profiileja ja omia lähdeyhteyksiä.

### Google Drive

Valitse **Yhdistä Google Drive** ja jatka kirjautumista työtilillä. [Oma Drive](oma-drive.md) käyttää kalenterista erillistä valtuutusta. [Asennus ja Gitea-asetukset](../drive.md).

Drive-julkaisua varten tallenna Yhteydet-asetuksissa yksityisen `scratchpad-drive`-repositorion osoite. HTTPS käy etäpalvelulle; paikallinen Gitea voi käyttää HTTP:tä vain loopback-osoitteessa (`localhost`, `127.0.0.1` tai `::1`). Osoitteeseen ei tallenneta tunnuksia. Gitea-kirjautumisen pitää toimia paikallisen Gitin tunnistetietojen kautta.

Voit käyttää Muistilehtiötä ilman verkkoyhteyksiä. Kun tarvitset kalenterin tai Odoon tietoja, avaa Muistilehtiö työtilisi Chrome-profiilissa. Yhteydet ovat erillisiä.

### Google Kalenteri

Ensiasennuksessa tarvitaan [kalenteriapuri ja Google-asiakastiedosto](../google-yhteys.md). Jos olet jo yhdistänyt kalenterin, siirry suoraan Aamudailyyn.

1. Valitse **Yhteydet → Yhdistä Google Kalenteri**. Valitse Google-ikkunassa työtilisi ja anna kalenteritapahtumien lukuoikeus.
2. Avaa **Aamudaily** ja tarkista suunnittelupäivä. Valitse **Päivitä kalenteri**.
3. Tarkista lähdekalenterin varmennusaika. Jos päivitys ei onnistu, voit jatkaa aiemmin tallennetuilla tiedoilla.

### Odoo-testiyhteys

1. Valitse **Yhteydet → Kirjaudu Odoohon → Jatka työtilillä tässä selainprofiilissa**. Tarkista työtili, asiakas **scratchpad**, kohde **odoo** ja paluuosoite `http://127.0.0.1:18766/callback`. Vahvista yhteys kolmen minuutin kuluessa. Aiemman version käyttäjä kirjautuu kerran uudelleen. Paikalliset luonnokset säilyvät. Palaa Muistilehtiöön, kun näet ilmoituksen valmiista yhteydestä.
2. Valitse **Tuntikirjaukset → Päivitä projektit ja tehtävät**. Tämä päivittää paikallisen luettelon.
3. Valitse työpäivä ja **Täsmäytä paikallisesti**. Voit tarkistaa päivän Odoo-rivit erikseen valitsemalla **Näytä Odoon testiin kirjatut tunnit**. Kaikki nämä toiminnot jättävät [tunnit luonnoksiksi](tuntikirjaukset.md).

Jos Google näyttää virheen `403 org_internal`, avaa Muistilehtiö työtilin Chrome-profiilissa. Jos kirjautuminen on jo käynnissä, odota sen päättymistä ja käynnistä uusi kirjautuminen. Jos portti 18766 on käytössä, vapauta se kirjautumisen ajaksi. Odoo-haut toimivat myös sen jälkeen, kun muu palvelu on palannut porttiin.

### Odoon tilapäinen yhteysvirhe

Jos yhdyskäytävä palauttaa HTTP 502 -virheen profiilin, käyttöoikeuksien, projektien tai tehtävien haussa, selain yrittää samaa lukua kerran uudelleen lyhyen viiveen jälkeen. Jos haku epäonnistuu edelleen, aiempi paikallinen luettelo säilyy. Valitse silloin **Päivitä projektit ja tehtävät** uudelleen. Tuntien lähettämistä ei toisteta automaattisesti.
