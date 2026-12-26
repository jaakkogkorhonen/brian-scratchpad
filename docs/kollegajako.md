# Scratchpadin jakaminen kollegoille

[ChromeOS-version työpäivä ja yhteydet](chromeos.md#työpäivä-ja-yhteydet) kattavat aamudailyn, puheenaiheet, päivän päättämisen, tuntien paikallisen täsmäytyksen ja dokumenttien käsittelyn. Työtila säilyy selainprofiilin SQLitessä. Google toimii suoraan selaimesta. Odoon testiluettelo haetaan saman sivuston Node.js-palvelun kautta. Gitea tarvitsee saavutettavan yksityisen arkiston. Selainpolku ei tarvitse Macin käynnistintä. Chromebookin laitekoe on avoin.

## Matka yhteisestä tietomallista kollegapilottiin

Ensimmäinen vaihe on toteutettu. Tuntien valmistelu ja täsmäytys käyttävät samaa [paikallista tietomallia](tekninen-design.md). Yhdellä Macilla tehty koe kattoi olemassa olevan kannan päivityksen ja uudelleenkäynnistyksen.

Toinen vaihe on toteutettu. [Yhteydet](polut/yhteydet.md) toimivat ilman Codexia. Yhdellä Macilla Chrome varmisti Google Kalenterin lähdetiedot ja luki Odoo-testistä 58 projektia ja 80 tehtävää. Tammikuun 45 luonnoksesta 41 kohdistui projektille ja 9 myös tehtävälle. Kirjausta ei tehty. Puhtaan käyttäjätilin asennus on vielä todentamatta.

Ensimmäinen tyhjän kannan polku on toteutettu kehitysversioon. Ensikäynnistyksessä Scratchpad avaa muistiinpanon ja ohjaa tallentamaan ensimmäisen ajatuksen paikallisesti. Muistiinpanosta voi jatkaa Työnäkymään ja tehdä tehtävän tai tuntikirjausluonnoksen. Tallennettu työ jatkuu seuraavalla käynnistyskerralla offline-tilassa. Puhdas käyttäjätili ja kollegan työasemalla tehtävä polkukoe ovat vielä todentamatta.

1. Erota Google- ja Odoo-yhteydet kehittäjän työkaluista. Kollegan pitää voida käyttää omia tunnuksiaan ilman Codexia. Paikallinen työ toimii myös ilman Briania.
2. Varmista ensikäytön muistiinpano → tehtävä tai tuntikirjausluonnos → offline-jatkaminen -polku toisella käyttäjätilillä ja puhtaalla asennuksella.
3. Tarkista täsmäytyssäännöt toisen käyttäjän omilla projekteilla. Pidä henkilökohtaiset päätökset käyttäjän omassa kannassa.
4. Paketoi ja allekirjoita Mac-sovellus, tee notarisaatio ja testaa asennus, päivitys ja palautus puhtaalla käyttäjätilillä.
5. Kokeile pienellä kollegajoukolla ja vertaa latenssia, kadenssia ja pivotointiin kulunutta aikaa.

Tavoite on ensimmäinen itsenäisesti asennettava Mac-versio Chrome-käyttöön ilman Briania. Tämä on jakelusuunnitelma. Lähdekoodista rakennettava kehitysversio on käytettävissä.

## Profiilien ja palautuksen koe

Yhdellä Mac-käyttäjällä kokeiltiin kahta nimettyä Scratchpad-profiilia. Chrome näytti SQLite-varmistuksesta palautetun muistiinpanon, tehtävän ja tuntiluonnoksen. Toisen profiilin käynnistäminen samassa osoitteessa vaati uuden kertakoodin. Kirjaukset ja tallennettu Gitea-osoite eivät näkyneet toisessa profiilissa. Eri Mac-käyttäjät, erilliset Google- ja Odoo-kirjautumiset sekä toisen työntekijän täsmäytys ovat vielä kokeilematta.

## Mac-paketin päivityskoe

[Mac-paketin](mac-asennus.md) kaksi paikallista koontia asennettiin peräkkäin macOS Installerilla samaan käyttäjäkohtaiseen Ohjelmat-kansioon. Vertailukoonnissa 0.1.0 käytettiin palvelua versiosta `63d7367`. Chrome avasi erilliseen kantaan palautetun julkaisukokeen muistiinpanon, tehtävän ja tuntiluonnoksen. Versiossa 0.1.1 näkyivät myös ennen päivitystä kirjoitetun luonnoksen otsikko ja teksti. Kokeessa käynnistettiin paketin palvelu erikseen. Natiivin käynnistysikkunan käyttö, puhdas Mac, Developer ID -allekirjoitukset, notarisaatio ja Gatekeeperin jakelutarkistus ovat vielä todentamatta.

## Ennen jakelua

| Työ | Mistä onnistuminen tunnistetaan |
|---|---|
| Säilytä työ paikallisesti | Kirjoita aamun tavoite, avaa kollega, palaa takaisin ja käynnistä sovellus uudelleen. Viimeksi kuitattu teksti säilyy. Tarkista [palautus](tallennus.md) ja ristiriita toisessa välilehdessä. |
| Erota käyttäjät | Kokeile kahta käyttäjätiliä ja kalenteritilin vaihtoa. Kummankaan tiedot tai valtuudet eivät näy toiselle. Sido paikallinen istunto käyttäjään ennen monen käyttäjän jakelua. |
| Tee asennuksesta itsenäinen | Paketoi Go-palvelu, käyttöliittymä ja valinnainen kalenteriapu riippuvuuksineen. Allekirjoita ja notarisoi Mac-paketti. Testaa puhtaalla Macilla ilman kehittäjän työkaluja tai avustajaa. |
| Tarkista ensikäyttö | Aloita tyhjästä, varmista että muistiinpanon ohje näkyy, kirjoita ja odota automaattisen paikallistallennuksen kuittausta. Valitse **Jatka tehtävänä** tai **Tee tuntiluonnos**, tarkista tiedot ja valitse **Tallenna työtilaan**. Käynnistä uudelleen offline-tilassa ja jatka työtä. Kytke halutessasi oma kalenteri, hae päivä ja varmista kopion aika. Kokeile viikonloppua, pyhää ja aiemmin hakematonta poissaoloa. |
| Julkaise toistettavasti | Aja testit, kokoa versioitu paketti puhtaasta lähdekoodista ja julkaise GitHub Releasesissa asennusohjeen, tarkistussumman, muutosluettelon sekä palautusohjeen kanssa. Testaa päivitys, paluu edelliseen versioon ja poisto säilyttäen tiedot käyttäjän valinnan mukaan. |

## Ensimmäinen kokeilu

Ehdotus on aloittaa muutamalla eri työtä tekevällä kollegalla. Kukin käyttää omia työtehtäviään. Jaa sovellus ilman kehittäjän tietokantaa, tunnuksia, varmuuskopioita tai henkilökohtaista Giteaa. Kirjaa havainnot erikseen käyttöpoluista, työn säilymisestä ja [työskentelynopeudesta](tekninen-design.md#työskentelynopeuden-vertailu). Kokeile myös tuntien valmistelua ja varmista, ettei se julkaise mitään.

## Avoimet asiat

Valitse jaeltavan kalenteriasiakkaan ylläpitotapa ja jakelukanava. Todentamatta ovat käyttäjien automaattinen eristys, puhdas laiteasennus, välimuistin erillinen tyhjennys, tilin sulkeminen, laitepalautus ja vertailu palvelinsovellukseen. Gitean käyttö on valinnaista. Brianin tuotantohaku, oikeuksien muuttuessa tehtävä välimuistin rajaus ja julkaisu yhtiön järjestelmiin käsitellään erikseen ennen kyseisten yhteyksien käyttöönottoa.

## Itsenäisen ensikäytön koe kahdessa profiilissa

Macin Chromessa käynnistettiin palvelu eristetyllä kotihakemistolla ja tyhjällä nimetyllä työtilalla. Aiemman julkaisukokeen oikea otsikko ja seuraava teko säilyivät uudelleenlatauksessa, ja johdettu tehtävä tallentui. Toinen tyhjä työtila samassa osoitteessa pyysi uuden kertakoodin. Ensimmäisen tiedot eivät näkyneet. Yhteydet näytti puuttuvat valtuutukset ja Google-asetusten tuontiohjeen. Odoo-kirjautumisen porttivarauksen virhe toistettiin.

Kokeessa käytettiin yhtä macOS-käyttäjää ja suoraan käynnistettyä palvelua. Käynnistin käännettiin ja asiakastiedoston tuonti testattiin erikseen. Asennetun paketin käyttö toisella macOS-tilillä sekä uudet Google- ja Odoo-valtuutukset odottavat päästä päähän -koetta.

## Scratchpadin oma Odoo-kirjautuminen

Porttiristiriita korjattiin rekisteröimällä testiyhdyskäytävään asiakas `scratchpad` ja paluuosoite `http://127.0.0.1:18766/callback`. Macin paikallisesta 0.1.2-paketista purettu palvelu ja sen mukana toimitetut apurit käynnistettiin erillisessä kotihakemistossa tyhjällä Scratchpad-profiililla. Chrome vahvisti kirjautumisen ja luettelopäivityksen. Paikallisessa SQLite-kannassa oli 58 projektia ja 80 tehtävää. Aiempi palvelu jatkoi portissa 8765. Tunteja ei kirjattu.

Tämä koe todentaa uuden asiakkaan kirjautumisen ja Odoo-testin lukuyhteyden. Käytössä oli nykyinen macOS-istunto. Toisen macOS-käyttäjän Finder-asennus ja Google Kalenterin sekä Driven omat valtuutukset jäävät erikseen kokeiltaviksi.

## Työn säilyminen ja palautus Chromessa

Macin Chrome-kokeessa lähteenä oli aiemman Odoo-kokeen paikallinen tietokanta. Varmistus luotiin työtilan ollessa auki ja palautettiin samasta välilehdestä eri profiiliin. Toistettu palautus samaan nimeen estyi. Kaikkien 39 taulun rivit täsmäsivät, mukaan lukien 58 projektia, 80 tehtävää ja uusi luonnos. SQLite integrity_check palautti ok. Palautetun profiilin käynnistyttyä Chrome näytti luonnoksen otsikon ja seuraavan teon.

Tässä kokeessa sovellus käynnistettiin uudelleen samalla Macilla. Ladatun tiedoston siirto toiselle fyysiselle laitteelle, levyn todellinen täyttyminen ja virran katkaisu ovat vielä todentamatta.

[ChromeOS-version käyttöönotto ja offline-kokeen tulokset](chromeos.md#asenna-ja-jatka-työtä-selaimessa) kattavat tapaamisen, tuntiluonnoksen, asiakastarkistuksen ja päivityksen.
