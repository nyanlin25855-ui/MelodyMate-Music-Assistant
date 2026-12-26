# MelodyMate Backend

ဒီ Backend သည် FastAPI service ဖြစ်သည်။ `POST /v1/jobs` တွင် audio, lyrics, instrument, key, style multipart fields ကို လက်ခံပြီး `GET /v1/jobs/{id}` နှင့် `/files/{mp3|wav|midi}` ဖြင့် ရလဒ်ထုတ်ပေးသည်။

Run:
```bash
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000
```

Deploy လုပ်ပြီးမှ App ရှိ `API_BASE` ကို Backend URL ဖြင့်ပြောင်းပါ။ MP3 export အတွက် server တွင် ffmpeg တပ်ဆင်ထားရမည်။

မှတ်ချက်: Key/Chord သည် librosa chroma အခြေခံ ခန့်မှန်းချက်သာဖြစ်သည်။ accompaniment သည် ရိုးရှင်းသော synthesized chord pad ဖြစ်ပြီး professional arrangement သို့မဟုတ် မြန်မာဆိုင်းဝိုင်းအစစ် မဟုတ်ပါ။ လက်ရှိ job store သည် memory-only ဖြစ်၍ server restart ဖြစ်လျှင် job metadata ပျောက်နိုင်သည်။ Production မတင်မီ persistent storage/queue ထည့်ရန်လိုသည်။
