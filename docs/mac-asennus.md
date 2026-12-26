# Scratchpadin Mac-asennus ja päivitys

## Asentaminen

Käytä omalle arkkitehtuurillesi rakennettua, Developer ID -allekirjoitettua ja notarisoitua pakettia. Paikallinen `-local.pkg` on kehityskokeeseen. Älä jaa sitä kollegoille. Tarkista julkaisun SHA-256 ja asennuspaketin allekirjoitus ennen asentamista.

1. Sulje aiempi Scratchpad. Jos käytät komentoriviversiota, pysäytä se sen omassa pääteikkunassa. Oletusportti on 18765.
2. Avaa asennuspaketti ja asenna nykyiselle käyttäjälle. Avaa `~/Applications/Scratchpad.app`.
3. Valitse [paikallinen työtila](polut/yhteydet.md) tai jätä nimikenttä tyhjäksi oletustyötilaa varten. Pidä Scratchpadin ikkuna auki. Valitse **Avaa Chromessa** ja syötä ikkunan kertakoodi. Jos Chromea ei löydy, käynnistin avaa oletusselaimen.
4. Tarkista **Yhteydet**-näkymästä versio ja profiili. Kirjoita ensimmäinen muistiinpano tai jatka aiempaa työtä. Sovellusikkunan sulkeminen lopettaa paikallisen palvelun.

Paikallinen käyttö ei edellytä Go-, Python- tai Codex-asennusta. [Python ja OAuth-kirjastot](python-runtime.md) ovat mukana. Ulkoiset palvelut tarvitsevat omat [yhteysasetukset](polut/yhteydet.md), Google oman työpöytäasiakkaan ja valinnainen Gitea Gitin tunnistetietoineen sekä suurille tiedostoille Git LFS:n. Finder-käynnistys kysyy työtilan nimeä. Nimetyn profiilin voi käynnistää päätteessä komennolla `SCRATCHPAD_PROFILE=oma "$HOME/Applications/Scratchpad.app/Contents/MacOS/Scratchpad"`.

## Päivittäminen ja palautus

Odota paikallisen luonnoksen tallennuskuittausta ja sulje sovellus. Tee ennen päivitystä [varmistus](tallennus.md). Paketin oma komentoriviohjelma on `$HOME/Applications/Scratchpad.app/Contents/Resources/scratchpad`. Käytä samaa profiilia kuin työskentelyssä.

Asenna uudempi versio samalle käyttäjälle. Tarkista tiedot, keskeneräiset luonnokset ja versio. Jos palautusta tarvitaan, säilytä nykyinen tietohakemisto ja palauta varmistus tyhjään profiiliin. Käytä edellisen version kanssa sille yhteensopivaa varmistusta. Pelkkä sovelluksen siirtäminen roskakoriin säilyttää käyttäjätiedot.

## Paketin kokoaminen

Rakenna kohdearkkitehtuurin Macilla. Tarvitaan Xcoden komentorivityökalut, Go go.mod-tiedoston mukaisesti, uv sekä pääsy lukittuihin riippuvuuksiin. Swift-käynnistimen kohde on macOS 13 tai uudempi. Tarkista myös palvelun ja Pythonin yhteensopivuus kohdekoneella.

```sh
scripts/package-mac.sh 0.1.1 dist --local
scripts/test-mac-update.sh vanha.pkg uusi.pkg /polku/yksityiseen/varmistukseen.db
```

Testiskripti purkaa molemmat paketit erilliseen hakemistoon, tarkistaa sovelluksen allekirjoituksen ja käynnistää kummankin palvelun varmistuksen kopiolla. Se vertaa SQLite-rakennetta ja rivisisältöjä. Rakennemuutokset tarvitsevat erillisen migraatiotestin. Testaa lisäksi molempien versioiden asennus macOS Installerilla ja avaa kirjaukset Chromessa.

## Jakeluversion allekirjoitus

Aseta koontiympäristössä `MACOS_SIGNING_IDENTITY` (Developer ID Application), `MACOS_INSTALLER_IDENTITY` (Developer ID Installer) ja `MACOS_NOTARY_PROFILE` (notarytoolin avainnippuprofiilin nimi). Molempiin varmenteisiin tarvitaan vastaava yksityinen avain. Säilytä salaisuudet avainnipussa.

```sh
scripts/package-mac.sh 0.1.1 dist
cd dist
shasum -a 256 -c Scratchpad-0.1.1.pkg.sha256
pkgutil --check-signature Scratchpad-0.1.1.pkg
xcrun stapler validate Scratchpad-0.1.1.pkg
spctl --assess --type install --verbose=2 Scratchpad-0.1.1.pkg
```

Koonti allekirjoittaa sisäiset ohjelmat ja sovelluksen, allekirjoittaa asennuspaketin ja lähettää sen Applelle. Julkaise paketti ja tarkistussumma vasta onnistuneen notarisaation, lipukkeen liittämisen ja jakelutarkistusten jälkeen.

## Suomen pyhäpäivät

Kun Google Kalenteri on yhdistetty, valitse aamudailyssa **Päivitä kalenteri**. Tarkista **Pyhäpäivät**-kohdasta päivät ja haun aika. Scratchpad tallentaa valitun vuoden ja molempien viereisten vuosien pyhäpäivät SQLiteen. Työpäivien selaus toimii sen jälkeen myös ilman verkkoyhteyttä.

## Käynnissä olevan työtilan avaaminen

Kun oletustyötila on jo käynnissä, Scratchpad avaa saman paikallisen osoitteen Chromessa. Jos käynnistimen ikkuna on jo auki, sen uudelleenavaus Dockista tuo myös kertakoodin sisältävän ikkunan näkyviin. Toisen prosessin käynnistämän työtilan alkuperäinen istunto ja kertakoodi säilyvät ennallaan. Uusi välilehti käyttää Chromen nykyistä istuntoa.

Käynnistin tarkistaa käyttäjän, paikallisen kuunteluosoitteen ja saman Scratchpad-prosessin avaaman profiilikohtaisen SQLite-tiedoston järjestelmän lsof-komennolla. Jos nimetty työtila on käynnissä erillisenä prosessina, valitse sama nimi. Vierasta kuuntelijaa tai eri profiilia ei avata automaattisesti.

Aja Macilla `scripts/test-mac-reopen.sh "$HOME/Applications/Scratchpad.app/Contents/Resources/scratchpad"`. Koe tarkistaa vapaan portin, vieraan kuuntelijan, täsmäävän työtilan ja väärän tietokannan erillään käyttäjän tiedoista.
