# Aks Baks 100 meter PokemonFlaks

Norsk, uoffisiell PWA for å vurdere Pokémon GO-skjermbilder og velge lag fra egen samling. Ingen konto, annonser eller betalte tjenester.

## Kjør lokalt

Bruk Node 24, npm, Python 3 og curl.

```sh
npm ci
npm test
npm run build
python3 -m http.server 3000 --directory dist
```

Åpne http://localhost:3000. Kjør `python3 update.py` før bygg for ferske data. Ved feil beholder du forrige lokale datasett. Testen `python3 browser_test.py` bruker kjørende server, Python-pakkene playwright og Pillow, Chromium og skrifttypen DejaVu Sans.

## GitHub Pages

Velg **Settings → Pages → Build and deployment → Source → GitHub Actions**. Godkjenn og slå sammen PR-en til main. Ved behov kan du starte PokemonFlaks manuelt under Actions. Etter vellykket publisering er delingsadressen [csvsyh88zr-png.github.io/aks-baks-pokemonflaks/](https://csvsyh88zr-png.github.io/aks-baks-pokemonflaks/).

Arbeidsflyten tester PR-er. På main bygger og publiserer den ved push og daglig rundt 04.27 UTC. Hvis innhenting eller validering feiler, erstattes ikke aktiv publisering. Oppdateringen skjer i Pages-artefakten. GitHub kan stanse planlagte jobber etter lang inaktivitet i offentlige prosjekter.

Installer fra Del i Safari på iPhone eller menyen i Chrome på Android. Nettilgang kreves første gang. Appen lagrer OCR-modellen og appfilene i hurtigbufferen. Åpne appen på nytt for nye data. På iPhone kan hjemmeappen ha egen lagring, så installer den helst før registrering.

## Datagrunnlag og forbehold

- [PvPoke](https://github.com/pvpoke/pvpoke) leverer Game Master og åpne ligarangeringer. Se [MIT-lisens](public/PvPoke-LICENSE.txt). Rangering, anbefalte angrep, Elite TM-status og motstandere gjelder arten og formen. Tåleevne er forsvar ganger HP. Ladetid gjelder fra null energi uten avbrudd. Lagbyggeren velger én art om gangen ut fra poeng, CP, ladetid og typedekning. Det er en tommelfingerregel, ingen garanti for optimalt lag. Appen viser endringer i topp 30 mellom lokalt observerte datasett.
- [PokéAPI](https://github.com/PokeAPI/pokeapi) leverer typetabellen. Immunitet telles som dobbel motstand i GO. Illustrasjoner av grunnformer hentes fra [PokéAPI sprites](https://github.com/PokeAPI/sprites) når nett er tilgjengelig. Bildeforespørsler inneholder artens nummer, aldri skjermbildet. Pokémon og illustrasjoner tilhører sine respektive rettighetshavere.
- [ScrapedDuck](https://github.com/bigfoott/ScrapedDuck) og [LeekDuck.com](https://leekduck.com/) leverer arrangementer og raid. Behold krediteringen, gratis tilgang og reklamefri visning. Hendelser uten starttid utelates. Navn og arrangementstitler følger kildene. Oppdateringstid er innhentingstid, ingen garanti om spillets nåværende tilstand.
- [Tesseract.js](https://github.com/naptha/tesseract.js) leser synlig navn og CP. Bruk hele, skarpe skjermbilder med standardnavn og åpne vurderingsstolper. Kallenavn, former, layout og bakgrunn kan gi manglende eller feil treff. Kontrollér avlesningene før lagring. Det gjøres ingen artsbestemmelse fra figurens utseende alene. IV-prosent er summen delt på 45. Appen beregner ikke individets eksakte PvP-IV-rang, nivå, kostnad eller CP etter utvikling.
- Samling og originalbilder lagres i IndexedDB, uten synkronisering. Deling sender bare nettadressen. Sletting av nettleserdata eller lagringspress kan fjerne samlingen.
- Velg egen logo i innstillingene. Felles standardlogo og installasjonsikoner ligger i public/logo.svg, public/192.png og public/512.png.

## Masseskanning

Velg **Last opp skjermbilder** på forsiden eller **Skann** i samlingen. Velg ett eller flere bilder. Du kan blande samlingsbilder og detaljbilder. Bruk hele, stående skjermbilder med tre kolonner, synlige navn og grønne helselinjer. Rader telles fra øverste registrerte rad i hvert bilde. Den første raden kan være delvis skjult.

Skanneren normaliserer bildebredden, finner helselinjer og tekstfelt og samler navn og CP i hver sin bildestripe. Én lokal OCR-arbeider behandler bildene i tur og orden og bruker WebAssembly SIMD når enheten støtter det. Originalbildene sendes ikke ut. Det finnes ingen grense for antall valgte bilder i appen, men store opplastinger kan bruke mye minne og lokal lagringsplass.

- Se gjennom utsnittene, korriger artsnavn, form og CP, eller fjern haken ved funn du ikke vil lagre. «Vis neste feil» hopper til et ufullstendig felt. «Hopp over ufullstendige» fjerner bare haker. Samlingen endres først ved lagring.
- Samme art og form med lik CP markeres som mulig duplikat i opplastingen eller den lagrede samlingen. Like funn har separate haker og får egne ID-er ved lagring. Ingen tidligere registreringer overskrives.
- IV er alltid ukjent i rutenett. Åpne en lagret Pokémon for å fylle inn verdier senere. Artsforslag bygger på OCR av navn og en fargesjekk for Shadow. Kallenavn, former, overlegg, svak kontrast og manglende helselinjer kan gi feil eller manglende treff. Appen gjenkjenner ikke arter fra figuren alene.
- Samlingen og lagbyggeren viser forslag for alle tre ligaer. En liga trenger minst tre ulike rangerte arter innenfor CP-grensen. Ulike former kan konkurrere om én plass på laget.

### Nettlesertest med ekte skjermbilder

Kjør `python3 grid_test.py` med samme server og avhengigheter som for `browser_test.py`. Testen henter sju eksempler fra [WorkOfStan/pogo-storage-mapper](https://github.com/WorkOfStan/pogo-storage-mapper/tree/a09aa73d081f501f07bcf7496249c88d0162cdcf/example/list) og ett eldre bilde fra [hintbox/Pokemon-Go-Screenshots](https://github.com/hintbox/Pokemon-Go-Screenshots/tree/8451d25cb6f35f774216dda79de84ea8e93dff3e/Pokemon%20and%20Encounters). Bildene følger ikke med appen. Testen kontrollerer 67 posisjoner, 57 CP-verdier, 10 tomme CP-felt og 43 kombinasjoner av art og CP. Den kontrollerer også manuell retting, duplikatvarsler, lagring og ligaoversikt. Dette er et avgrenset testsett med overlappende bilder.
