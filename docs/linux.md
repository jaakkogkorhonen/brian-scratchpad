# Scratchpad Linuxissa

Linux-paketti sisältää Go-palvelun, siihen upotetun selainkäyttöliittymän ja yhteysapurit. Paikallinen työtila toimii ilman verkkoyhteyttä, Pythonia tai Codexia. Käynnistys tarvitsee Bashin ja GNU coreutilsin. Valitse paketiksi x86_64-koneelle amd64 ja aarch64-koneelle arm64.

## Asenna ja käynnistä

Avaa pääte paketin kansiossa. Vaihda ensimmäiselle riville tarvittaessa arm64.

```sh
arch=amd64
mkdir -p "$HOME/.local/opt"
tar -xzf "scratchpad-linux-$arch.tar.gz" -C "$HOME/.local/opt"
cd "$HOME/.local/opt/scratchpad-linux-$arch"
./scratchpad
```

Pidä pääte auki. Käynnistin avaa oletusselaimen xdg-openilla graafisessa istunnossa. Voit myös avata päätteen osoitteen Chromessa. Oletus on http://127.0.0.1:18765/. Syötä päätteen kertakoodi. Kirjoita ensimmäinen muistiinpano, odota tallennuskuittausta ja valitse **Jatka tehtävänä**. Lopeta palvelin painamalla Ctrl+C. Käynnistä samasta kansiosta uudelleen komennolla `./scratchpad`.

## Työtila ja päivitys

Oletuskanta on `$HOME/.config/brian-scratchpad/scratchpad.db`. XDG_CONFIG_HOME vaihtaa asetusten juurikansion. Käynnistä erillinen työtila komennolla `SCRATCHPAD_PROFILE=projekti ./scratchpad`. Sen kanta sijaitsee asetushakemiston alla polussa `brian-scratchpad/profiles/projekti/data/scratchpad.db`. Käytä eri työntekijöille omia Linux-tilejä.

Ota varmistus ennen päivitystä. Sulje palvelin ja pura uusi paketti samaan ohjelmakansioon. Palauta tarvittaessa tyhjään profiiliin. Seuraava esimerkki varmistaa oletustyötilan.

```sh
./scratchpad backup "$HOME/scratchpad-varmistus.db"
SCRATCHPAD_PROFILE=palautus ./scratchpad restore "$HOME/scratchpad-varmistus.db"
SCRATCHPAD_PROFILE=palautus ./scratchpad
```

Suojaa varmistus. Google- ja Odoo-valtuutukset sekä Gitean arkisto varmistetaan erikseen.

## Valinnaiset yhteydet

Odoo-testin apurit käyttävät Python 3:a. Gitean arkistointi käyttää Gitiä ja käyttäjän Git-tunnistetietojen hallintaa. Valitse Yhteydet-näkymässä oma yksityinen scratchpad-drive-repositorio. Google-yhteyksiä varten käytä organisaation OAuth-työpöytäasiakkaan JSON-tiedostoa. Oletusprofiilin asennus Python 3.12:lla paketin kansiossa on seuraava.

```sh
runtime="$HOME/.config/brian-scratchpad/calendar-runtime"
python3.12 -m venv "$runtime"
"$runtime/bin/python" -m pip install --require-hashes -r scripts/python-runtime.lock
"$runtime/bin/python" -I scripts/calendar-auth.py install-client /polku/asiakas.json
```

Kirjaudu Yhteydet-näkymässä vain tarvittaviin palveluihin. Päivitä kalenteri aamudailyssa ja projektit tuntikirjauksissa. Tuntien lähetys ja dokumentin julkaisu ovat erillisiä toimintoja.

## Rakentaminen ja tarkistus

Aja lähdekoodin juuressa Go-moduulin määrittämällä Go-versiolla `scripts/package-linux.sh amd64` tai `scripts/package-linux.sh arm64`. Paketti syntyy dist-kansioon. Toisena argumenttina voi antaa tuloshakemiston. Tarkista purettu paketti Linuxissa komennolla `python3 tests/linux-package.py /polku/scratchpad-linux-arm64/scratchpad`. Koe käyttää väliaikaista kotihakemistoa ja porttia 18769.

Debian 13 ARM64 -virtuaalikoneessa testattiin käynnistys, istunnon suojaus, kertakoodin kertakäyttöisyys, paikallinen tehtävän tallennus, pakkopysäytyksen jälkeinen uudelleenavaus sekä varmistus ja palautus erilliseen profiiliin. AMD64-versiosta tarkistettiin käännös. Graafisen Linux-työpöydän selainavaus ja palveluyhteydet jäivät laitekokeeseen.

Debianissa läpäistiin lisäksi yhdeksän Go-testiä, jotka kattoivat ensikäytön, istuntoeristyksen, SQLite-version tarkistuksen, palautuksen ja työpäivävalinnan. Kehityskoneella läpäistiin Go-testit, go vet, 98 JavaScript-testiä ja 12 Python-testiä.

## Suomen pyhäpäivät

Kun Google Kalenteri on yhdistetty, valitse aamudailyssa **Päivitä kalenteri**. Tarkista **Pyhäpäivät**-kohdasta päivät ja haun aika. Scratchpad tallentaa valitun vuoden ja molempien viereisten vuosien pyhäpäivät SQLiteen. Työpäivien selaus toimii sen jälkeen myös ilman verkkoyhteyttä.
