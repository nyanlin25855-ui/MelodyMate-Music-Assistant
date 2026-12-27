# MelodyMate Architecture & Design

## Product architecture
- **Mobile client:** fixed Expo Router / React Native / TypeScript starter.
- **MVP integration:** client calls the existing Cloud Music Assistant API at `https://music-cloud-backend-2.onrender.com` for `POST /v1/jobs`, `GET /v1/jobs/{job_id}` and result downloads.
- **Client state:** local React state for selected audio, lyrics, instrument, processing status, analysis, copyable lyrics and Suno prompt.
- **Next backend phase:** replace local Render storage with durable job/storage infrastructure and add melody-note timeline + chord placement confidence.

## Design direction: Accessible warm studio
The chosen direction is an accessible warm-studio interface: a calm dark ink canvas with amber signal accents, like a small recording room where the important controls are lit clearly for one-handed use.

- **Core principles:** make the next musical action obvious; reduce visual noise; show progress as a reassuring conversation; keep every generated result editable/copyable.
- **Color philosophy:** deep ink/navy provides low-glare contrast; warm amber marks active musical decisions and primary actions; mint indicates completed analysis; coral is reserved for problems.
- **Layout paradigm:** a vertical studio console rather than a dashboard grid. The user moves from source to analysis to export down one scrollable path.
- **Signature elements:** amber waveform bars, rounded “track card” panels, and small numbered step markers.
- **Interaction philosophy:** large touch targets, explicit labels, no hidden swipe-only actions, and a clear status sentence beside every progress indicator.
- **Animation:** subtle press scale/opacity feedback only; avoid distracting continuous motion. Processing uses a gentle pulsing dot and progress bar.
- **Typography:** system sans-serif with strong Burmese-friendly weight hierarchy; 30–34px hero title, 18–20px section titles, 15–16px body copy, 13px supporting labels.
- **Brand essence:** “တေးသွားကို သီချင်းဖြစ်အောင် ကူညီပေးတဲ့ ကိုယ်ပိုင် music desk” — clear, patient, empowering.
- **Brand voice:** practical and encouraging. Example: “သင့်တေးသွားကို အရင်နားထောင်မယ်” and “ကော့ဒ်တွေကို ပြင်ပြီး copy ကူးနိုင်ပါတယ်။”
- **Wordmark concept:** an amber eighth note crossing a three-bar waveform; the wordmark is reserved for the app header/icon phase.
- **Signature brand color:** amber `#F7B955`.

## Screen map
- `(tabs)/index`: single scrollable studio workflow: audio source, lyrics, instrument, analysis, copyable outputs and export links.
- Future screens: history, detailed melody timeline, chord editor and settings.

## API behavior
The client sends multipart fields `audio`, `lyrics`, `instrument`, `key` and `style`. It polls until a job reaches `completed` or `failed`. The client treats analysis as estimated and renders missing result fields safely.
