# Google Kalenterin oma yhteys

Jokainen käyttäjä valtuuttaa oman Google-tilinsä paikallisesti. Scratchpad ei tarvitse Codexia, Codex CLI:tä eikä yhteistä Google-kirjautumista. Google OAuth -asiakas on Google Cloud -projektista ladattu Desktop app JSON. Ota Google Calendar API käyttöön kyseisessä projektissa. OAuth-kirjautumisessa käyttäjä valitsee oman Google-tilinsä.

## Asenna apuri

Tarvitset Python 3:n ja `uv`-työkalun. Tee apurin virtuaaliympäristö käyttäjäkohtaisesti ja asenna lukittu riippuvuus:

```sh
uv venv "$HOME/.config/brian-scratchpad/calendar-runtime"
uv pip install --python "$HOME/.config/brian-scratchpad/calendar-runtime/bin/python" google-auth-oauthlib==1.6.0
export SCRATCHPAD_CALENDAR_PYTHON="$HOME/.config/brian-scratchpad/calendar-runtime/bin/python"
```

Jos `uv` ei ole asennettu, voit luoda vastaavan venvin järjestelmän Pythonilla ja asentaa siihen saman paketin `python -m pip` -komennolla.

## Nimetyn työtilan ensiyhteys Macilla

Jos käynnistät Scratchpadin asetuksella `SCRATCHPAD_PROFILE=oma`, käytä ensimmäisessä apurin suorassa kutsussa alla olevaa polkua. Vaihda `oma` valitsemaasi pienellä kirjoitettuun nimeen. Käynnistin asettaa vastaavan hakemiston automaattisesti seuraavilla kerroilla.

```sh
SCRATCHPAD_GOOGLE_CONFIG="$HOME/Library/Application Support/brian-scratchpad/profiles/oma/google" scripts/connect-calendar /absolute/path/to/desktop-client.json
```

## Yhdistä oma kalenteri oletusprofiilissa

Aseta profiilin Google-asetushakemisto ennen apurin tai Scratchpadin käynnistystä. Käytä eri Google-tileille eri polkua. Jos `SCRATCHPAD_GOOGLE_CONFIG` ei ole asetettu, käytetään `~/.config/brian-scratchpad/google`.

```sh
export SCRATCHPAD_GOOGLE_CONFIG="$HOME/.config/brian-scratchpad/google-work"
scripts/connect-calendar /absolute/path/to/desktop-client.json
```

Ensimmäinen yhteys tallettaa OAuth-clientin kopion ja valtuutuksen profiilihakemistoon oikeuksin `0600`. Seuraavalla kerralla voit suorittaa `scripts/connect-calendar` ilman argumenttia. Vanhan asennuksen valtuutuksesta voidaan rakentaa OAuth-clientin paikallinen muoto uudelleenkirjautumista varten; salaisuus ei tulostu eikä sitä lähetetä muualle. Jos annat uuden client JSON -tiedoston, se korvaa profiilin tallennetun client-kopion onnistuneen kirjautumisen jälkeen. Kirjautuminen avaa selaimen paikallisesti ja pyytää vain `calendar.events.readonly`-oikeuden. Valitse Google-tili. Kalenterin uudelleenyhdistämistä varten aja sama komento; aiempaa valtuutusta ei tarvitse poistaa käsin.

Aseta palvelimelle sama profiilipolku ja token-apuri:

```sh
export SCRATCHPAD_GOOGLE_CONFIG="$HOME/.config/brian-scratchpad/google-work"
export SCRATCHPAD_CALENDAR_TOKEN_HELPER="$PWD/scripts/calendar-token"
./scratchpad
```

Token-apuri antaa palvelimelle lyhytikäisen käyttötunnuksen vakiotulosteessa. Se ei näytä tai tulosta tallennettuja salaisuuksia. OAuth-clientin ja käyttäjän tokenin tiedostot pysyvät profiilihakemistossa. Pidä myös Scratchpadin paikallinen tietokanta erillään käyttäjien välillä asettamalla kullekin oma `SCRATCHPAD_DATA_DIR`.

Google-valtuutus voidaan perua Google-tilin sovellusyhteyksistä. Paikallinen SQLite-kopio säilyy erikseen. Python-apurin lähdekoodi on `scripts/calendar-auth.py`; se ei käytä Codex- tai gcloud-istuntoja.
