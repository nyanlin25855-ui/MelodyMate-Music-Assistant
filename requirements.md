# MelodyMate Music Assistant — Requirements

## Product goal
MelodyMate helps a musician who can create a vocal melody but finds it difficult to identify notes, keys, chords and accompaniment. The app accepts a vocal recording and lyrics, then presents an editable, copyable musical draft and downloadable accompaniment.

## MVP user flow
1. User chooses an audio file from the phone.
2. User pastes or types Burmese lyrics.
3. User chooses Piano or Guitar accompaniment.
4. User taps Analyze.
5. The app shows processing status, duration, estimated key, BPM and chord suggestions.
6. The app shows lyrics with chord hints in a copyable text block.
7. The app shows a Suno-compatible music-style prompt with a copy action.
8. When the backend job finishes, the app exposes MP3, WAV and MIDI/result links when available.

## Accessibility and language
- Burmese is the primary UI language.
- Use large, high-contrast controls, clear labels, generous spacing and one-handed portrait flows.
- Never rely on color alone to communicate status.
- Keep the main actions visible without requiring precise gestures.

## Audio rules
- Accept MP3, WAV, M4A and AAC.
- Keep the current backend's seven-minute maximum visible in the UI.
- Preserve the original vocal recording; accompaniment is generated as a separate layer and then mixed by the backend.
- Explain that key/chord detection is an estimate and allow the user to copy/edit the result.

## Analysis output
- Estimated musical key and major/minor mode.
- Estimated BPM/tempo.
- Chord suggestions and chord-bearing lyrics draft.
- Melody-note timeline is a planned next phase; the MVP UI reserves a result area for it but does not invent note-level certainty.

## Non-goals for the first UI pass
- User accounts and history.
- Professional-grade arrangement editing.
- Perfect automatic harmony for every vocal style.
- Native release APK claim before a device build is actually completed.
