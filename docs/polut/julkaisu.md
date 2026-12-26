# Asenna, päivitä tai poista Scratchpad

## Asenna

Lataa saman GitHub-esijulkaisun ZIP ja SHA256SUMS. Aja latauskansiossa seuraava komento. Jatka vain, jos ZIPin rivillä lukee OK.

```sh
grep '  Scratchpad-web-.*\.zip$' SHA256SUMS | shasum -a 256 -c -
```

Pura ZIP omaan tyhjään kansioonsa. VERSION kertoo version ja lähdekoodin commitin. Aja kansiossa Node.js 26:lla `node serve-chromeos.mjs app`. Avaa Chromessa http://127.0.0.1:18766/ ja tarkista versio välilehdestä. ChromeOS:ssa palvelimen voi ajaa Linux-ympäristössä. Selain tallentaa työt tämän osoitteen Chrome-profiiliin. Käynnistä samasta osoitteesta joka kerta. Google ja Gitea vaativat erikseen määritetyn koonnin.

## Päivitä ja palaa

1. Varmista työtila ennen vaihtoa. Säilytä ladattu varmistus yksityisessä paikassa ja säilytä vanha sovelluskansio. Tarkista yhden keskeneräisen työn otsikko ja seuraava teko.
2. Pura tarkistettu uusi paketti eri kansioon. Sulje Scratchpad-välilehdet ja pysäytä edellinen palvelin painamalla Ctrl+C sen päätteessä.
3. Käynnistä uusi palvelin samasta osoitteesta. Avaa Scratchpad ja ota tarjottu päivitys käyttöön. Tarvittaessa sulje kaikki sovelluksen ikkunat ja avaa uudelleen. Tarkista versio ja keskeneräinen työ.
4. Palaa vaihtamalla palvelin takaisin edelliseen kansioon samalla tavalla. Jos vanha versio ei avaa kantaa, säilytä uusin työtila ja palauta ennen päivitystä ladattu varmistus vanhaan versioon tyhjässä Chrome-profiilissa. Myöhemmät muutokset eivät sisälly siihen. Tarkista mahdolliset julkaisut kohdejärjestelmästä.

## Poista

Kun haluat säilyttää tiedot, pysäytä palvelin ja poista purettu sovelluskansio. Jos poistat myös Chromen asentaman sovelluksen, jätä sivustotietojen tyhjennys valitsematta. Uudelleenasennus samaan osoitteeseen samalla profiililla avaa säilyneet tiedot.

Jos tarkoitus on myös hävittää paikallinen työtila, poista erikseen juuri kyseisen osoitteen sivustotiedot Chromesta. Tämä hävittää paikallisen SQLite-kannan ja lähetyskuitit. Ladatut varmistukset ja ulkoisiin järjestelmiin jo julkaistut tiedot säilyvät erillään.
