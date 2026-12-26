# Asenna, päivitä tai poista Scratchpad

## Asenna

Scratchpad avataan Chromessa samalla pysyvällä osoitteella Macilla, Linuxilla, Windowsilla ja ChromeOS:llä. Julkaisuympäristön ylläpitäjä rakentaa ja julkaisee selainversion; tavallinen käyttö ei vaadi käyttäjältä paikallista Node.js-asennusta. ChromeOS-laitteen asennusta ei ole vielä todennettu.

Valitse **Työtila → Asenna Muistilehtiö**, jos haluat oman sovellusikkunan ja Chrome tarjoaa asennusta. Kun päivitys odottaa, odota tallennuskuittausta, sulje kaikki Scratchpad-ikkunat ja avaa sama osoite uudelleen. Tarkista **Versiotiedot** ja viimeinen työ.

### Paikallisen ZIP-paketin ylläpitäjälle

Jos käytössäsi on julkaistu ZIP-paketti, lataa saman GitHub-esijulkaisun ZIP ja SHA256SUMS. Aja latauskansiossa seuraava komento. Jatka vain, jos ZIPin rivillä lukee OK.

```sh
grep '  Scratchpad-web-.*\.zip$' SHA256SUMS | shasum -a 256 -c -
```

Windowsin PowerShellissä vertaa komennon `Get-FileHash .\Scratchpad-web-*.zip -Algorithm SHA256` tulosta SHA256SUMS-tiedoston ZIP-riviin.

Pura ZIP omaan tyhjään kansioonsa. VERSION kertoo version ja lähdekoodin commitin. Aja kansiossa Node.js 26:lla `node serve-web.mjs app` ja avaa palvelimen ilmoittama osoite Chromessa. Pidä osoite samana: paikallinen SQLite-työtila kuuluu kyseiselle osoitteelle ja Chrome-profiilille. Sama osoite eri Chrome-profiilissa avaa erillisen työtilan. Google ja Gitea vaativat erikseen määritetyn koonnin.

## Päivitä ja palaa

1. Varmista työtila ennen vaihtoa. Säilytä ladattu varmistus yksityisessä paikassa ja säilytä vanha sovelluskansio. Tarkista yhden keskeneräisen työn otsikko ja seuraava teko. Laitetta tai Chrome-profiilia vaihtaessasi palauta varmistus uuteen tyhjään kohteeseen.
2. Pura tarkistettu uusi paketti eri kansioon. Sulje Scratchpad-välilehdet ja pysäytä edellinen palvelin painamalla Ctrl+C sen päätteessä.
3. Käynnistä uusi palvelin samasta osoitteesta. Avaa Scratchpad ja ota tarjottu päivitys käyttöön. Tarvittaessa sulje kaikki sovelluksen ikkunat ja avaa uudelleen. Tarkista versio ja keskeneräinen työ.
4. Palaa vaihtamalla palvelin takaisin edelliseen kansioon samalla tavalla. Jos vanha versio ei avaa kantaa, säilytä uusin työtila ja palauta ennen päivitystä ladattu varmistus vanhaan versioon tyhjässä Chrome-profiilissa. Myöhemmät muutokset eivät sisälly siihen. Tarkista mahdolliset julkaisut kohdejärjestelmästä.

## Poista

Kun haluat säilyttää tiedot, pysäytä palvelin ja poista purettu sovelluskansio. Jos poistat myös Chromen asentaman sovelluksen, jätä sivustotietojen tyhjennys valitsematta. Uudelleenasennus samaan osoitteeseen samalla profiililla avaa säilyneet tiedot.

Jos tarkoitus on myös hävittää paikallinen työtila, poista erikseen juuri kyseisen osoitteen sivustotiedot Chromesta. Tämä hävittää paikallisen SQLite-kannan ja lähetyskuitit. Ladatut varmistukset ja ulkoisiin järjestelmiin jo julkaistut tiedot säilyvät erillään.
