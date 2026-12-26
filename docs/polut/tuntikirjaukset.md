# Tuntikirjaukset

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

1. Kun työ on tehty, avaa **Tuntikirjaukset → Uusi tuntiluonnos**. Voit myös avata lähteen Työnäkymässä ja valita **+ Tunnit**. Pelkkä päivän tekstimuistio ei ole lähetettävä rivi.
2. Anna työpäivä, aihe, Odoohon tarkoitettu työkuvaus ja toteutuneet minuutit. Täytä lisätietoihin Odoon testiprojektin numerotunniste ja mahdollinen tehtävätunniste. Valitse **Tallenna työtilaan**. Voit jatkaa ilman verkkoa.
3. Tarkista tarvittaessa aiemmat rivit valitsemalla työpäivä ja **Näytä Odoon testiin kirjatut tunnit**. Tämä vain lukee päivän omat rivit.
4. Avaa tallennettu tuntiluonnos ja valitse **Esikatsele**. Tarkista työntekijä, projekti, mahdollinen tehtävä, päivä, kuvaus ja aika. Olemassa oleva sama rivi estää uuden kirjauksen. Voit jättää työn tähän.
5. Kun haluat kirjata juuri tämän rivin testiympäristöön, valitse **Kirjaa Odoohon**. Tarkistettu tulos ja Odoon rivitunniste säilyvät paikallisesti. Jos tulos on epäselvä, valitse **Tarkista epäselvä kirjaus**. Tämä lukee Odoota lähettämättä riviä uudelleen.

Odoo-kuitti osoittaa tuntirivin olemassaolon. Asiakaslaskun käsittely tapahtuu erikseen.

## Täsmäytä kuukausi paikallisessa SQLitessä

1. Avaa **Tuntikirjaukset** ja valitse työpäivä halutulta kuukaudelta.
2. **Täsmäytä Odoon testitietoihin** päivittää kuukauden projektit ja avoimet tehtävät paikalliseen tietokantaan. Hakuvihjeinä toimivat luonnosten nimetyt asiakkaat ja aiempien kohdistusehdotusten tilausnumerot.
3. **Täsmäytä paikallisesti** toistaa vertailun tallennetuilla tiedoilla ilman verkkohakua. Jos kuukauden aineisto puuttuu tai hakuun on tullut uusi asiakas tai tilaus, päivitä testitiedot.
4. Avaa päivän luonnos. Ehdotuksessa näkyvät työn aihe, projekti ja tehtävä. **Avaa työnäkymässä** näyttää myös kohdistuksen perusteen. Ehdotuksen lähde on Odoon testiympäristö. Avoin rivi voi olla myös sisäistä työtä ilman asiakastoimeksiantoa.

Kumpikaan täsmäytys ei kirjaa tunteja Odoohon. Kalenterivarauksesta ei päätellä toteutuneita minuutteja. Ehdollinen viite tai useampi mahdollinen projekti jää tarkistettavaksi.
