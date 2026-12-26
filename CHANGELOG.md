# v0.2.0-rc.2

Mac, Windows, Linux ja ChromeOS käyttävät samaa Chrome-pakettia. Käynnistä paikallinen paketti komennolla `node serve-web.mjs app` tai avaa ylläpitäjän julkaisema osoite. Vanhat komennot ja selainprofiilin työtila säilyvät. Selain kertoo puuttuvista tallennusominaisuuksista. Google ja yksityinen Gitea edellyttävät julkaisukohtaiset asetukset.

# v0.2.0-rc.1

Scratchpadin ensimmäinen selainpaketti kokeiluun. Se sisältää paikallisen SQLite-työtilan, päivän suunnittelun, tapaamisista johdetut tehtävät ja henkilökohtaisen tuntien täsmäytyksen. Odoo-yhteys käyttää testiympäristöä. Julkaisu on erillinen käyttäjän toiminto.

Lataa ZIP, SHA256SUMS ja README.md. Tarkista tiedosto ennen purkamista. Käynnistä puretussa kansiossa Node.js 26:lla komento `node serve-chromeos.mjs app`. Avaa http://127.0.0.1:18766/. Varmista työtila ennen päivitystä. Säilytä edellinen paketti paluuta varten. Katso tarkat vaiheet README.md-tiedostosta.

Paketti ei sisällä käyttäjätietoja, Google-asiakastunnusta, Gitea-osoitetta eikä Mac-asennusohjelmaa. Google ja Gitea vaativat oman koonnin asetuksineen. Chromebookin laitekoe ja oikean tuntikirjauksen lähetys ovat vielä avoinna.
