# Tuntikirjaukset

Kirjaukset yhdistää haun ja tuloslistan. Tuntirivi avautuu edelleen omassa tuntikirjausten editorissaan.

[Kirjaudu Odoo-testiin](yhteydet.md) ennen ensimmäistä luettelon päivitystä. Paikallinen työ ei edellytä kirjautumista.

## Valmistele ja tarkista tunnit

1. Avaa **Tuntikirjaukset** ja valitse työpäivä. **Uusi tuntiluonnos** käyttää valittua päivää. Jos teit luonnoksen tapaamisesta, avaa jo syntynyt rivi.
2. Valitse **Täsmäytä paikallisesti** ja tarkista kuukauden projektit. Tehtävän voi jättää tyhjäksi, kun työ kohdistuu suoraan projektille. Tarkista työn tarkoitus ja laskutettavuus erikseen.
3. Valitse **Avaa tuntirivi Kirjauksissa**. Täydennä kuvaus ja toteutuneet minuutit työn jälkeen. **Tallenna työtilaan** säilyttää muutokset tällä laitteella.
4. Jos työ jakautuu usealle projektille, valitse **Tee uusi tuntiluonnos tästä** kullekin osuudelle. Jo ensimmäinen tallennettu osuus siirtää alkuperäisen pois summasta. Tarkista siksi osien yhteismäärä.
5. Palaa yhteenvetoon. Alkuperäinen päiväkirjaus löytyy avattavista lisätiedoista. Voit jättää tunnit luonnoksiksi. Lähetys Odoohon on erillinen toiminto.

## Täsmäytä omat työt ja julkaise toteuma

1. Avaa **Päivitä projektit ja tehtävät** omalla työtilillä. Tarkista työntekijä ja yritys. Jos tili vaihtui, palaa alkuperäiseen tiliin tai käytä toista työtilaa ja Chrome-profiilia.
2. Valitse **Täsmäytä paikallisesti**. Tarkista myös sisäinen työ. Merkitse laskutettavuus erikseen. Tehtävän voi jättää tyhjäksi, jos projekti sallii sen. Rajaa oma valinta yhteen kertaan, sarjaan tai samankaltaisiin töihin.
3. Valitse **Avaa tuntirivi Kirjauksissa**. Tallenna toteutuneet minuutit ja kuvaus työn valmistuttua. Tarkista päivä ja kohde. Tallennus jättää rivin luonnokseksi.
4. **Esikatsele** tarkistaa yhden rivin Odoon testissä. Tarkista työntekijä ja projekti. Vain **Kirjaa Odoohon** lähettää rivin. Näet kuitin, kun sama kirjaus löytyy päivän omista riveistä.
5. Jos yhteys katkesi, avaa rivi ja valitse **Tarkista epäselvä kirjaus**. Tarkistus ei lähetä riviä uudelleen. Jos vanha kuitti koskee aiempaa versiota, tarkista muutokset suoraan Odoosta.

[Katso miten tiedot säilyvät](../tekninen-design.md). Alla olevat vanhan päivätekstin muokkausta ja suoraa Odoo-täsmäytystä koskevat vaiheet kuvaavat aiempaa käyttöliittymää.

## Käyttö ilman Briania

Työntekijä valmistelee päivän työt omalla laitteellaan. Tavoitteena on pystyä tarkistamaan myöhemmin, mitä tehtiin, mille projektille ja kuinka kauan. Scratchpad ei tee laskutuspäätöstä.

1. Valitse **Tuntikirjaukset**. Avaa olemassa oleva päivä tai valitse päivä ja paina **Avaa työpäivä**.
2. Kirjoita työkohtaisesti asiakas, Odoo-projekti, mahdollinen tehtävä ja konkreettinen työkuvaus. Pidä arvio ja toteutunut aika erillään.
3. Tarkista kalenterista vahvistamattomat kutsut, päällekkäisyydet ja tauot. Erota valmistelu tapaamisesta. Älä laske samaa aikaa kahdesti.
4. Tarkista kohdistus oman työohjeesi ja projektin ehtojen mukaan. Jätä ratkaisematon kohdistus auki.
5. Voit valita **Täsmäytä Odoon testitietoihin**. Toiminto hakee valitun kuukauden työluonnoksista vain rivit, joilla asiakas ja työtehtävä on nimetty muodossa `Asiakas · Tehtävä`. Se vertaa niitä Odoo-testiyhdyskäytävän projekteihin ja avoimiin tehtäviin. Yksiselitteinen osuma tulee näkyviin erillisenä alustavana ehdotuksena. Tarkista se itse. Epäselvä kohdistus jää auki. Jos yhteys tai valtuutus ei toimi, sovellus näyttää virheen ja luonnokset säilyvät.
6. Odota luonnoksen tallennuskuittausta. Kirjaa 1.1.2027 alkaen toteutuneet minuutit päivittäin Odoohon. Merkitse halutessasi luonnokseen, mitkä rivit olet jo kirjannut.

## Kun käytät Odoo MCP:tä

Tarkista omassa MCP-asiakkaassa ympäristö ja työntekijä. Etsi projekti ja mahdollinen tehtävä Odoosta. Vanhan järjestelmän projektiviite on hakuvihje. Tarkista päivän olemassa olevat tunnit ja esikatsele toteutuneet rivit. Korjaa mahdolliset päällekkäisyydet. Vasta käyttäjän valitsemat rivit kirjataan. Tarkista kirjaukset Odoosta ennen kuin merkitset ne kirjatuiksi. Jos vastaus jäi epäselväksi, tarkista tulos ennen uusintaa.

[Odoo MCP:n tuntityökalut](https://github.com/Gapps-Oy/gapps-odoo-mcp#timesheets) toimivat erillään Scratchpadin täsmäytyksestä. Täsmäytys käyttää testiyhdyskäytävää vain projektien ja avoimien tehtävien lukuun. Se ei tarkista kirjattuja tunteja, esikatsele tuntierää eikä kirjoita Odoohon. Paikallinen luonnos ja alustava tunniste-ehdotus eivät ole Odoon esikatselu tai tallennuskuitti. Testiyhdyskäytävän onnistunutta live-käyttöä ei ole vielä todennettu.

## Todentaminen

Avaa päivä uudelleen verkkoyhteys katkaistuna. Varmista, että viimeksi kuitattu teksti näkyy ja muut päivät säilyvät koskemattomina. Päiväkohtainen teksti on muokattavissa. Sovellus ei muodosta automaattisesti laskurivejä kalenterista eikä lähetä niitä eteenpäin.

## Jälkikäteinen kirjaus Scratchpadista

Tämä polku täydentää aiempaa paikallista valmistelua ja erillisen MCP-asiakkaan käyttöä.

1. Kun työ on tehty, avaa **Tuntikirjaukset → Uusi tuntiluonnos**. Voit myös avata lähteen Kirjauksissa ja valita **+ Tunnit**. Pelkkä päivän tekstimuistio ei ole lähetettävä rivi.
2. Anna työpäivä, aihe, Odoohon tarkoitettu työkuvaus ja toteutuneet minuutit. Täytä lisätietoihin Odoon testiprojektin numerotunniste ja mahdollinen tehtävätunniste. Valitse **Tallenna työtilaan**. Voit jatkaa ilman verkkoa.
3. Tarkista tarvittaessa aiemmat rivit valitsemalla työpäivä ja **Näytä Odoon testiin kirjatut tunnit**. Tämä vain lukee päivän omat rivit.
4. Avaa tallennettu tuntiluonnos ja valitse **Esikatsele**. Tarkista työntekijä, projekti, mahdollinen tehtävä, päivä, kuvaus ja aika. Olemassa oleva sama rivi estää uuden kirjauksen. Voit jättää työn tähän.
5. Kun haluat kirjata juuri tämän rivin testiympäristöön, valitse **Kirjaa Odoohon**. Tarkistettu tulos ja Odoon rivitunniste säilyvät paikallisesti. Jos tulos on epäselvä, valitse **Tarkista epäselvä kirjaus**. Tämä lukee Odoota lähettämättä riviä uudelleen.

Odoo-kuitti osoittaa tuntirivin olemassaolon. Asiakaslaskun käsittely tapahtuu erikseen.

## Täsmäytä kuukausi paikallisessa SQLitessä

1. Avaa **Tuntikirjaukset** ja valitse työpäivä halutulta kuukaudelta.
2. **Täsmäytä Odoon testitietoihin** päivittää kuukauden projektit ja avoimet tehtävät paikalliseen tietokantaan. Hakuvihjeinä toimivat luonnosten nimetyt asiakkaat ja aiempien kohdistusehdotusten tilausnumerot.
3. **Täsmäytä paikallisesti** toistaa vertailun tallennetuilla tiedoilla ilman verkkohakua. Jos kuukauden aineisto puuttuu tai hakuun on tullut uusi asiakas tai tilaus, päivitä testitiedot.
4. Avaa päivän luonnos. Ehdotuksessa näkyvät työn aihe, projekti ja tehtävä. **Avaa Kirjauksissa** näyttää myös kohdistuksen perusteen. Ehdotuksen lähde on Odoon testiympäristö. Avoin rivi voi olla myös sisäistä työtä ilman asiakastoimeksiantoa.

Kumpikaan täsmäytys ei kirjaa tunteja Odoohon. Kalenterivarauksesta ei päätellä toteutuneita minuutteja. Ehdollinen viite tai useampi mahdollinen projekti jää tarkistettavaksi.

## Sisäiset työt ja laskutettavuus

1. **Päivitä projektit ja tehtävät** lukee koko käytettävissä olevan Odoo-testin tuntiprojektiluettelon, myös sisäiset projektit. Tee tämä ensimmäisellä käyttökerralla tai lähdetietojen muuttuessa. Päivitys poistaa vanhat laskentatulokset ja säilyttää omat päätökset.
2. **Täsmäytä paikallisesti** käy läpi valitun kuukauden päiväluonnosten tuntirivit. Pelkkä projekti voi riittää kohdistusehdotukseen. Tehtävävalikko kertoo, jos avoimia tehtäviä ei ole. Mahdollinen kirjauskelpoisuus tarkistetaan myöhemmin erillisessä Odoo-esikatselussa.
3. Avaa rivi. Tarkista ehdotus ja peruste, valitse tarvittaessa toinen projekti ja sen tehtävä. Aseta työn tarkoitus ja laskutettavuus toisistaan riippumatta. Esimerkiksi oman tiimin asiakkaalle tekemä ongelmanratkaisu voi olla laskutettavaa. Oman virheen korjaus asiakkaalle voi jäädä laskuttamatta. Ratkaise asia todellisen työn ja sopimuksen mukaan.
4. **Tallenna päätös** tallentaa sen yhdelle tapahtumalle, tunnistetulle toistuvalle sarjalle tai samankaltaisille töille. Samankaltaisuus tarkoittaa tässä samaa normalisoitua otsikkoa. Valinta koskee myös laskutettavuutta. Tarkista muut kuukaudet ajamalla ne uudelleen.
5. Jos työ jakautuu usealle projektille, käytä **Tee uusi tuntiluonnos tästä** jokaiselle osuudelle. Täytä kunkin osan oma toteuma. Alkuperäinen varaus ja lähdeviite säilyvät. Tarkista päällekkäisyydet ja jaetut minuutit. Mittaritaulukossa lasketaan päiväluonnosten toteumat, ja jatkoluonnokset näytetään erikseen.
6. Lue taulukkoa riveittäin. Näet kunkin tarkoituksen laskutettavat, laskuttamattomat ja tuntemattomat rivit ja minuutit. Tieto puuttuvasta toteumasta säilyy, vaikka kalenterissa olisi varaus. Paikallinen päätös ei käynnistä Odoo-kirjausta.
