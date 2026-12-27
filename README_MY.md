# MelodyMate Music Assistant — ပြင်ဆင်ထားသော Source

ဒီ Project တွင် Expo / React Native App နှင့် FastAPI Backend ပါဝင်သည်။

## ယခု Version တွင် ပါဝင်သည့်အရာများ
- ဖုန်းမှ MP3 / WAV / M4A / AAC ဖိုင်ရွေးနိုင်သည်။
- Lyrics ထည့်နိုင်သည်။
- Librosa ဖြင့် Key / BPM / Chord ကို ခန့်မှန်းသည်။
- Piano-style, Guitar-style နှင့် အဖွဲ့ Demo (Chord + Bass + Drum) ရွေးနိုင်သည်။
- မူရင်း Vocal + Backing ပေါင်းထားသော MP3/WAV နှင့် Backing သီးသန့် MP3/WAV ထုတ်ယူနိုင်သည်။
- MIDI တွင် အဖွဲ့ Demo ရွေးပါက Chord, Bass, Drum Track သုံးခုပါဝင်သည်။
- MP3 ထုတ်ရန် imageio-ffmpeg ပါဝင်သည်။

## အရေးကြီးသော ကန့်သတ်ချက်များ
- အဖွဲ့ Demo သည် Synth ဖြင့် ဖန်တီးထားသော အသံတုပုံစံသာဖြစ်သည်။ တကယ့် Piano, Guitar, Bass, Drum recording မဟုတ်ပါ။
- မြန်မာသံစဉ်အစစ်၊ ဆိုင်းဝိုင်းအစစ်၊ လစ်ဂစ်တာ Solo မပါသေးပါ။
- Key / BPM / Chord သည် ခန့်မှန်းချက်သာဖြစ်သည်။
- Lyrics ပေါ် Chord တပ်ခြင်းသည် အကြမ်းဖျဉ်း Draft ဖြစ်ပြီး သီဆိုသံနှင့် စာလုံးအလိုက် alignment မဟုတ်ပါ။
- Backend Job နှင့် output ဖိုင်များကို လက်ရှိ `/tmp` တွင်ထားသည်။ Server restart / sleep ပြီးနောက် ယခင်ရလဒ်များ ပျောက်နိုင်သည်။ Production အသုံးပြုရန် persistent storage နှင့် job database လိုအပ်သည်။

## Backend Deploy
1. Render တွင် Repository ကို ချိတ်ပြီး `render.yaml` အတိုင်း Web Service တည်ဆောက်ပါ။
2. Build command သည် root `requirements.txt` ကို အသုံးပြုသည်။
3. Render မှ အမှန်တကယ်ပေးသော `onrender.com` URL ကို အတည်ယူပါ။
4. App တွင် `EXPO_PUBLIC_API_BASE_URL` ကို အဲဒီ URL ဖြင့် သတ်မှတ်ပါ။ လက်ရှိ APK source တွင် `https://music-cloud-backend-2.onrender.com` ကို သတ်မှတ်ထားသည်။

## APK Build
GitHub Actions ရှိ `Build Android APK` workflow သည် Android Release APK ကို တည်ဆောက်ပြီး JavaScript bundle ပါဝင်မှုနှင့် APK signature ကို စစ်ဆေးသည်။ Workflow အောင်မြင်ပါက `MelodyMate-Android-APK` artifact ကို ဒေါင်းလုဒ်လုပ်နိုင်သည်။
