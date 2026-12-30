# Die Silvester-Show

Familienspiel für den Browser, 3 bis 12 Personen, jeder am eigenen Handy.

- **Spielen:** Seite öffnen, „Neue Runde eröffnen“, die anderen scannen den QR-Code oder tippen den Code ein.
- **Texte ändern:** Rätsel, Begriffe und Sprüche stehen in `content.js`, die Karten der Schwarzen Lücke in `karten.js`.
- **Technik:** Das Gastgeber-Handy leitet die Runde. Supabase Realtime reicht nur Nachrichten weiter, es gibt keine Tabellen und nichts wird in einer Datenbank gespeichert.
- **Wörterbuch:** `woerter.js` enthält das Geschlecht deutscher Hauptwörter, abgeleitet aus Morphy (Wolfgang Lezius) und korrekturen.de/flexion über das npm-Paket `german-words-dict`. Diese Datei steht unter [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.de).
- **Vorlesen:** Ist in Supabase das Secret `ELEVENLABS_API_KEY` hinterlegt, liest die Funktion `horst` Fragen und Antworten live vor. Die Texte gehen dafür an ElevenLabs. Ohne Schlüssel bleibt es still.
