# လက်ရှိအခြေအနေ — MelodyMate

## ပြင်ဆင်ပြီး / စမ်းသပ်ပြီး
1. Android File Picker အတွက် MIME filter ကို `audio/*` တစ်ခုတည်းသို့ ပြောင်းထားသည်။
2. File Picker cancel/error handling ထည့်ထားသည်။
3. MP3/WAV/M4A/AAC MIME type mapping ထည့်ထားသည်။
4. FastAPI backend MVP ကို ထည့်ထားသည်။
5. TestClient ဖြင့် WAV upload → analysis → WAV/MIDI/MP3 download endpoints ကို local test အောင်မြင်ခဲ့သည်။

## Backend စမ်းသပ်ချက်
- ၅ စက္ကန့် WAV နမူနာတစ်ခုဖြင့် `POST /v1/jobs` အောင်မြင်ခဲ့သည်။
- Job result တွင် key, BPM, chord suggestions ထွက်ခဲ့သည်။
- WAV, MIDI, MP3 download endpoints သုံးခုစလုံး HTTP 200 ပြန်ခဲ့သည်။
- ဒါသည် local test သာဖြစ်ပြီး အင်တာနက်ပေါ်တွင် deploy လုပ်ပြီးသည့်အခြေအနေ မဟုတ်ပါ။

## ကျန်ရှိသည့် မဖြစ်မနေအဆင့်များ
- Backend ကို Render/Railway စသည့် hosting ပေါ် deploy လုပ်ရန်။ ဒီနေရာမှ user account မရှိဘဲ deploy မလုပ်နိုင်ပါ။
- App ရှိ `API_BASE` ကို deploy ပြီးသော backend URL သို့ပြောင်းရန်။
- EAS Build account ချိတ်ပြီး Android APK ထုတ်ရန်။ ဒီအလုပ်လုပ်နေသည့်ပတ်ဝန်းကျင်တွင် EAS account credentials / Android signing credentials မရှိသဖြင့် APK မထုတ်နိုင်သေးပါ။
- တကယ့် Android ဖုန်းပေါ်တွင် file picker ကို စမ်းသပ်ရန်။

## ကန့်သတ်ချက်
- Chord/Key သည် audio chroma အခြေခံ estimate ဖြစ်သည်၊ အပြည့်အဝတိကျမှုမရှိပါ။
- Accompaniment သည် piano/guitar ပုံစံ synthesized chord layer ဖြစ်ပြီး professional arrangement / မြန်မာဆိုင်းဝိုင်းအစစ် မဟုတ်ပါ။
- Job metadata သည် လက်ရှိ memory-only ဖြစ်သည်။ Backend restart ဖြစ်လျှင် ရှိပြီးသား job status မရနိုင်တော့ပါ။ Production အတွက် database/job queue နှင့် persistent storage ထည့်ရန်လိုသည်။
