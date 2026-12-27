# MelodyMate Music Assistant — ပြင်ဆင်ထားသော Source

ဒီ ZIP သည် Expo / React Native App နှင့် FastAPI Backend ပါဝင်သော Source Project ဖြစ်သည်။ APK မဟုတ်သေးပါ။

## ယခု Version တွင် ပါဝင်သည့်အရာများ
- ဖုန်းမှ MP3 / WAV / M4A / AAC ဖိုင်ရွေးနိုင်သည်။
- Lyrics ထည့်နိုင်သည်။
- Librosa ဖြင့် Key / BPM / Chord ကို ခန့်မှန်းသည်။
- Piano-style, Guitar-style နှင့် အဖွဲ့ Demo (Chord + Bass + Drum) ရွေးနိုင်သည်။
- မူရင်း Vocal + Backing ပေါင်းထားသော MP3/WAV နှင့် Backing သီးသန့် MP3/WAV ထုတ်ယူနိုင်သည်။
- MIDI တွင် အဖွဲ့ Demo ရွေးပါက Chord, Bass, Drum Track သုံးခုပါဝင်သည်။
- imageio-ffmpeg ဖြင့် MP3 ထုတ်ရန် ကြိုးစားသည်။

## အရေးကြီးသော ကန့်သတ်ချက်များ
- အဖွဲ့ Demo သည် Synth ဖြင့် ဖန်တီးထားသော အသံတုပုံစံသာဖြစ်သည်။ တကယ့် Piano, Guitar, Bass, Drum recording မဟုတ်ပါ။
- မြန်မာသံစဉ်အစစ်၊ ဆိုင်းဝိုင်းအစစ်၊ လစ်ဂစ်တာ Solo မပါသေးပါ။
- Key / BPM / Chord သည် ခန့်မှန်းချက်သာဖြစ်သည်။
- Lyrics ပေါ် Chord တပ်ခြင်းသည် အကြမ်းဖျဉ်း Draft ဖြစ်ပြီး သီဆိုသံနှင့် စာလုံးအလိုက် alignment မဟုတ်ပါ။
- Backend Job နှင့် output ဖိုင်များကို လက်ရှိ memory နှင့် `/tmp` တွင်ထားသည်။ Server restart / sleep ပြီးနောက် ယခင်ရလဒ်များ ပျောက်နိုင်သည်။ Production အသုံးပြုရန် persistent storage နှင့် job database လိုအပ်သည်။

## Backend Deploy
1. GitHub Repository ထဲသို့ Project တစ်ခုလုံးကို Folder ဖွဲ့စည်းပုံမပျက်ဘဲ တင်ပါ။
2. Render တွင် Repository ကို ချိတ်ပြီး `render.yaml` အတိုင်း Web Service တည်ဆောက်ပါ။ Service name သည် `melodymate-api` ဖြစ်သည်။
3. Render မှ အမှန်တကယ်ပေးသော `onrender.com` URL ကို စစ်ပါ။ မျှော်မှန်း URL သည် `https://melodymate-api.onrender.com` ဖြစ်သော်လည်း Render Dashboard မှ ပြထားသော URL ကိုသာ အတည်ယူပါ။
4. App တွင် `EXPO_PUBLIC_API_BASE_URL` ကို အဲဒီ URL ဖြင့် သတ်မှတ်ပြီးမှ APK Build လုပ်ပါ။

## APK Build
`eas.json` တွင် Preview Profile ကို Android APK အဖြစ် သတ်မှတ်ထားသည်။ EAS Build လုပ်ရန် Expo/EAS account နှင့် Build credentials လိုအပ်သည်။ APK ကို တကယ်တည်ဆောက်ပြီး Android ဖုန်းပေါ်တွင် စမ်းသပ်မှသာ အလုပ်လုပ်ကြောင်း အတည်ပြုနိုင်သည်။
