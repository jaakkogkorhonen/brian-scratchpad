# Kesken jääneen työn jatkaminen

Kirjaukset yhdistää haun. Vanhan oman kirjauksen otsikko avaa alkuperäisen editorin; paluu säilyttää hakutilan ja valitsee aiemman tuloksen.

Tila. Ehdotus. Pääpolku.

## Käyttö ilman Briania

Tyhjässä kannassa Scratchpad avaa suoraan ensimmäisen muistiinpanon. Kirjoita siihen ja odota paikallisen tallennuksen kuittausta. Keskeneräinen ensimmäinen luonnos avautuu seuraavalla käynnistyskerralla jatkettavaksi myös ilman verkkoyhteyttä. Valitse **Jatka tästä → Tehtävä** tai **Jatka tästä → Tunnit**, tarkista tiedot ja valitse **Tallenna kirjauksiin**. Tila säilyy oman laitteen SQLitessä. Gitean paikallinen tehtäväkopio on valinnainen. Työ ei edellytä Briania.

## Toimija

Työntekijä omassa työtilassaan. [Luvitusmatriisi][matriisi] ja [luvitusmalli][luvitus] koskevat Brianista haettavaa tietoa.

## Tilanne

Työ keskeytyy tai työpäivä päättyy. Työntekijä haluaa palata asiaan myös eri työvälineellä ilman vanhaa keskustelua.

## Tavoite

Kun palaan tehtävään, haluan nähdä viimeisen tuloksen ja seuraavan teon, jotta voin jatkaa selvittämättä kaikkea uudelleen.

## Vaiheet

| Vaihe | Toimijan teko | Järjestelmä | Brianin osuus | Näyttö |
|---|---|---|---|---|
| Haku | Etsii asiaa omin sanoin tai avaa keskeneräiset työt. | Muistilehtiö | Ei kutsua. | [Työn tila][tila] |
| Kokeilu | Muokkaa paikallista luonnosta, vertaa tulosta ja vaihtaa seuraavaa tekoa odottamatta etätallennusta. | Muistilehtiö | Ei kutsua. | [Paikallinen työ][paikallinen] |
| Rajaus | Valitsee työn tai kirjaa uuden havainnon ilman kohdistusta. | Muistilehtiö | Ei kutsua. | [Työn tila][tila] |
| Kirjaus | Kirjaa tuloksen, lähteen, seuraavan teon ja valmistumisehdon. | Muistilehtiö | Ei kutsua. | [Tallennus][tallennus] |
| Katko | Tarkistaa kopion ajan. Jättää kirjauksen paikalliseen jonoon ja palaa yhteyden jälkeen. | Muistilehtiö | Ei kutsua. | [Tallennus][tallennus] |
| Ristiriita | Vertaa toisen asiakkaan muutosta omaan tekstiinsä ja valitsee säilytettävän sisällön. | Muistilehtiö | Ei kutsua. | [Tallennus][tallennus] |
| Jatkaminen | Avaa tallennetun työn toisessa asiakkaassa ja tarkistaa seuraavan teon. | Muistilehtiö | Ei kutsua. | [Jatkamisen koe][koe] |

## Ongelmat

[Pilotissa](../tekninen-design.md#toteuman-vertailu) tekninen tunniste peitti työn sisällön. Paikallisesta kopiosta puuttui ensin valmistumisehto. Molemmat havainnot koskivat jatkamista.

## Onnistuminen

Toinen asiakas näyttää saman varmennetun jatkotoimen ja valmistumisehdon kerran myös katkon jälkeen.

## Esimerkki

Asiantuntija kirjaa tarkistaneensa istuntoasetukset. Seuraavana aamuna hän näkee tehtävänä verrata avoimen istunnon päättymistä uuteen kirjautumiseen. Tehtävän avaaminen ei aja testiä.

## Oletukset

Selaimella ja avustajalla pääsee samaan työtilaan. Tämän osoittaa jatkamisen koe kahdessa käyttäjän sovelluksessa.

## Tarvittava tieto

[Työn tila][tila] riittää. Polku ei tarvitse goldin kenttiä.

## Testit

[Jatkamisen koe][koe] määrittelee odotetun tuloksen. Polun omaa automatisoitua käyttöliittymätestiä ei ole tässä repossa.

[tila]: ../tekninen-design.md#työn-tila
[tallennus]: ../tekninen-design.md#tallennus-ja-uusinta
[koe]: ../tekninen-design.md#jatkamisen-koe
[luvitus]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/docs/luvitus.md
[matriisi]: https://github.com/Gapps-Oy/brian/blob/a8ad933eb80e69ca76f8785e2793a1989410a394/config/luvitus.yaml
[paikallinen]: ../tekninen-design.md#paikallinen-työskentely-ja-suunnan-vaihtaminen

## Jatka tehtävää tai lupausta

Avaa työ päivän näkymästä tai aamudailysta. Tarkista lähde, viimeinen tulos, seuraava teko, valmistumisehto ja mahdollinen avoin kysymys. Valitse **Muokkaa**, täydennä tiedot ja valitse **Tallenna työtilaan**. Kun työ valmistuu, vaihda tilaksi **Valmis**. Voit palauttaa työn keskeneräiseksi Kirjauksissa.

## Jatka valitusta tekstistä

Valitse sanat ja paina niiden alla esimerkiksi **Tehtävä**. Ilman valintaa käytetään koko kentän tekstiä. Scratchpad tallentaa lähteen paikallisesti ja avaa uuden luonnoksen sen päälle. Tarkista aihe ja määräpäivä.

- **Tallenna kirjauksiin** tallentaa jatkotoimen ja palauttaa valinnan. **Palaa lähteeseen** ja Esc säilyttävät keskeneräisen luonnoksen. **Hylkää luonnos** poistaa vain avatun jatkoluonnoksen.
- Jos samalla lähteellä, tyypillä ja tekstillä on jo kirjaus, voit avata sen tai tehdä toisen. Muokattu teksti voi tuottaa eri osuman.
- Henkilölle osoitettu puheenaihe tai oma lupaus löytyy myös kohdasta **Kollegan kanssa**. Käytä kalenterin sähköpostiosoitetta, jotta avoin asia näkyy oikean osallistujan kohdalla Aamudailyssa.
- Tapaamisen yksityisistä huomioista voit jatkaa tehtävään, lupaukseen tai puheenaiheeseen. Tee tuntiluonnos, asiakirjaluonnos tai korjausehdotus sovittujen asioiden kentästä. Jatkotoimi ei julkaise mitään.
