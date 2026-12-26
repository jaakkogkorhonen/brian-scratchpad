# Oma Drive Muistilehtiössä

## Löydä tiedosto

1. Avaa **Yhteydet → Yhdistä Google Drive** ja jatka kirjautumista työtilisi Chrome-profiilissa. Kalenterin lukuoikeus ei kata Drivea.
2. Avaa **Oma Drive** ja valitse **Päivitä luettelo**. Ensimmäisellä kerralla Scratchpad hakee Oman Driven tiedostojen ja kansioiden tiedot. Luettelon päivitys ei siirrä tiedostojen sisältöä Giteaan.
3. Hae nimellä. Tallennettuasi sisältöä voit hakea myös tekstistä ja omista luonnoksista. Haku lukee paikallista SQLitea.
4. Avaa tiedosto. Valitse erikseen haku Giteaan, kun haluat kopioida tiedoston sisällön yksityiseen versiohistoriaasi. Tarkista lähdeversio ennen muokkausta.

## Jatka työskentelyä

- Tekstimuutos tallentuu automaattisesti paikalliseksi luonnokseksi SQLiteen lyhyen odotuksen jälkeen. Näet ensin **Tallennetaan paikallisesti hetken kuluttua…** ja sitten **Paikallinen luonnos tallennettu.** Uusi muutos tallennuksen aikana käynnistää uuden tallennuskierroksen. Tekstin voi avata myöhemmin ilman verkkoyhteyttä.
- Gitea-luonnos tallentaa oman tekstin lisäksi uuden version yksityiseen tiedostovarastoon. Alkuperäinen tiedosto säilyy Drivessa ennallaan.
- Automaattinen paikallinen tallennus ei luo Gitea-versiota eikä julkaise muutosta Google Docsiin. Nämä ovat erillisiä, käyttäjän käynnistämiä toimintoja.
- Valitse aiempi versio ja sen tiedostomuoto, kun haluat ladata tiedoston tai vertailla tekstejä. Tarvitset yhteyden Giteaan. Binääritiedoston sisältöä ei indeksoida tekstinä.
- Voit jatkaa havaintoa tehtävänä tai tuntikirjausluonnoksena. Lähdeviite säilyy Kirjauksissa. Tuntien lähetys on erillinen toiminto.

## Julkaise Google Docsissa

Tallenna muokattu teksti ensin luonnokseksi. Tarkista erot ja valitse **Julkaise Google Docsiin** vain, kun haluat muuttaa alkuperäistä asiakirjaa. Scratchpad tarkistaa tiedoston version ja kohdistaa muutoksen asiakirjan tarkistettuun versioon. Julkaisu koskee tavallista tekstiä. Monimutkaiset rakenteet, Sheets, Slides ja muut tiedostot muokataan alkuperäisessä palvelussa.

Jos lähde on muuttunut, hae uusin versio Giteaan. Vertaa sitä luonnokseen ja sovita muutokset käsin ennen uuden pohjaversion hyväksymistä. Jos julkaisu jäi ilman kuittausta, tarkista ensin alkuperäinen asiakirja. Muutos on saattanut jo tallentua Googleen.

## Tiedostojen säilyminen

Käyttöoikeuden menetys tai tiedoston poistaminen Drivesta ei poista aiempia Git-versioita. Versiohistoria on oma erillinen kopionsa. Yksityinen Gitea-repo sisältää käyttäjän erikseen tallentamat tiedostot. Pelkkä repon kopio ei palauta SQLiteen jääneitä luonnoksia.
