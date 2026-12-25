# Scratchpadin jakaminen kollegoille

Tavoite on ensimmäinen itsenäisesti asennettava Mac-versio Chrome-käyttöön ilman Briania. Tämä on jakelusuunnitelma. Lähdekoodista rakennettava kehitysversio on käytettävissä.

## Ennen jakelua

| Työ | Mistä onnistuminen tunnistetaan |
|---|---|
| Säilytä työ paikallisesti | Kirjoita aamun tavoite, avaa kollega, palaa takaisin ja käynnistä sovellus uudelleen. Viimeksi kuitattu teksti säilyy. Tarkista [palautus](tallennus.md) ja ristiriita toisessa välilehdessä. |
| Erota käyttäjät | Kokeile kahta käyttäjätiliä ja kalenteritilin vaihtoa. Kummankaan tiedot tai valtuudet eivät näy toiselle. Sido paikallinen istunto käyttäjään ennen monen käyttäjän jakelua. |
| Tee asennuksesta itsenäinen | Paketoi Go-palvelu, käyttöliittymä ja valinnainen kalenteriapu riippuvuuksineen. Allekirjoita ja notarisoi Mac-paketti. Testaa puhtaalla Macilla ilman kehittäjän työkaluja tai avustajaa. |
| Tarkista ensikäyttö | Aloita tyhjästä, kirjoita muistiinpano ja jatka sitä offline-tilassa. Kytke halutessasi oma kalenteri, hae päivä ja varmista kopion aika. Kokeile viikonloppua, pyhää ja aiemmin hakematonta poissaoloa. |
| Julkaise toistettavasti | Aja testit, kokoa versioitu paketti puhtaasta lähdekoodista ja julkaise GitHub Releasesissa asennusohjeen, tarkistussumman, muutosluettelon sekä palautusohjeen kanssa. Testaa päivitys, paluu edelliseen versioon ja poisto säilyttäen tiedot käyttäjän valinnan mukaan. |

## Ensimmäinen kokeilu

Ehdotus on aloittaa muutamalla eri työtä tekevällä kollegalla. Kukin käyttää omia työtehtäviään. Jaa sovellus ilman kehittäjän tietokantaa, tunnuksia, varmuuskopioita tai henkilökohtaista Giteaa. Kirjaa havainnot erikseen käyttöpoluista, työn säilymisestä ja [työskentelynopeudesta](tekninen-design.md#työskentelynopeuden-vertailu). Kokeile myös tuntien valmistelua ja varmista, ettei se julkaise mitään.

## Avoimet asiat

Valitse jaeltavan kalenteriasiakkaan ylläpitotapa ja jakelukanava. Todentamatta ovat käyttäjien automaattinen eristys, puhdas laiteasennus, välimuistin erillinen tyhjennys, tilin sulkeminen, laitepalautus ja vertailu palvelinsovellukseen. Gitean käyttö on valinnaista. Brianin tuotantohaku, oikeuksien muuttuessa tehtävä välimuistin rajaus ja julkaisu yhtiön järjestelmiin käsitellään erikseen ennen kyseisten yhteyksien käyttöönottoa.
