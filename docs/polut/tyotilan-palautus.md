# Säilytä työ ja jatka toisella laitteella

Scratchpadin selainversio säilyttää paikallisen työtilan Chrome-profiilissa ja saman sivuston osoitteen alla. Käytä samaa pysyvää osoitetta aina, kun avaat työtilan. Eri Chrome-profiili tai osoite saa erillisen työtilan. Macin, Linuxin, Windowsin ja ChromeOS:n työtilat eivät synkronoidu keskenään; siirto tehdään varmistuksella. ChromeOS-laitteen palautusta ei ole vielä todennettu.

## Ota varmistus ennen päivitystä tai siirtoa

1. Odota viimeisen muutoksen paikallista kuittausta. Tarkista myös avoimet Drive-luonnokset ja muut välilehdet. Jos tallennus epäonnistui, säilytä oma tekstisi ennen sivun sulkemista.
2. Avaa **Työtila → Varmistus ja palautus**. Valitse **Luo varmistustiedosto** ja tarkistuksen jälkeen **Lataa varmistustiedosto**. Tarkista lataus Chromesta. Voit myös käyttää valintaa **Tallenna nimellä ja tarkista tiedosto**, jos se on saatavilla.
3. Säilytä salaamaton tiedosto yksityisessä paikassa laitteen ulkopuolella. Gitean arkisto säilyy erikseen.

## Jatka varmistuksesta

1. Avaa Scratchpad tyhjässä Chrome-profiilissa kohdelaitteella ennen ensimmäistä kirjausta tai palvelujen yhdistämistä.
2. Avaa **Työtila → Varmistus ja palautus**. Valitse **Varmistustiedosto** ja selaimesta lataamasi .db-tiedosto. Valitse **Palauta valittu tiedosto**. Nykyistä työtilaa ei korvata.
3. Onnistuneen palautuksen jälkeen sivu latautuu uudelleen. Tarkista viimeisin luonnos, seuraava teko ja lähteiden päivämäärät. Yhdistä [palvelut](yhteydet.md) uudelleen.

Jos laite sammui kesken työn, avaa ensin aiempi osoite samassa profiilissa ja tarkista viimeinen kuitattu muutos. [Tallennusohje](../tallennus.md) kuvaa keskeytyksestä palautumisen.

## Erillisen Mac-paketin palautus

Seuraavat vaiheet koskevat Go-palvelun työtilaa ja sen omaa varmistusta.

### Ota varmistus ennen päivitystä tai siirtoa

1. Odota viimeisen muutoksen paikallista kuittausta. Tarkista myös avoimet Drive-luonnokset ja muut välilehdet. Jos tallennus epäonnistui, säilytä oma tekstisi ennen sivun sulkemista.
2. Avaa **Yhteydet → Varmista ja palauta työtila**. Tarkista työtilan nimi ja valitse **Luo varmistus**.
3. Kun tarkistus valmistuu, valitse **Lataa varmistus**. Tarkista Chromen latauksista, että tiedosto valmistui. Vasta lataaminen jättää tiedoston talteen välilehden sulkemisen jälkeen.
4. Siirrä salaamaton tiedosto omaan suojattuun tallennuspaikkaan erilleen Macista. Varmista Gitean tiedostot ja LFS-objektit erikseen. Älä liitä varmistusta tukipyyntöön tai lähdekoodirepoon.

### Jatka varmistuksesta

1. Avaa Scratchpad Macilla. Jos vanha työtila ei avaudu, anna käynnistimessä tilapäiselle työtilalle uusi nimi.
2. Avaa **Yhteydet**. Valitse **Aiempi Mac-varmistus** ja oma luotettu .db-tiedostosi. Samalla välilehdellä voit palauttaa myös juuri luodun varmistuksen. Tarkista valitun tiedoston nimi.
3. Anna uusi työtilan nimi ja valitse **Palauta uuteen työtilaan**. Olemassa oleva työtila säilyy. Jos palautus epäonnistuu, tarkista levytila ja kokeile aiempaa ehjää varmistusta.
4. Sulje sovellus ja käynnistä se palautuksen kuittaamalla nimellä. Tarkista viimeisin luonnos, seuraava teko, tuntirivit ja lähteiden päivämäärät. Yhdistä omat [palvelusi](yhteydet.md) uudelleen. Tarkista mahdollisen keskeneräisen julkaisun tila kohteessa ennen uusintaa.

Jos Mac sammui yllättäen, avaa ensin alkuperäinen työtila. [Tallennusohje](../tallennus.md) kertoo tapahtumalokin käsittelystä. [ChromeOS-versiolla](../chromeos.md) on oma varmistusmuotonsa.
