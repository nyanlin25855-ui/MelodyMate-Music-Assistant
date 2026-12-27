# MelodyMate Backend

FastAPI service: `POST /v1/jobs`, `GET /v1/jobs/{id}`, `GET /v1/jobs/{id}/files/{mp3|wav|midi}`.

Install and run:
```bash
pip install -r requirements.txt
uvicorn backend.main:app --host 0.0.0.0 --port 8000
```

Instrument options: `piano`, `guitar`, `band`. `band` layers synthesized chord pad, bass and simple electronic guide drums. These are not sampled/live instrument recordings.

Key/BPM/Chord are estimates. Job metadata is in memory and audio files are stored under `/tmp` by default; restart/sleep/redeploy can remove old jobs and outputs. Persistent storage and a job database are required before production use.
