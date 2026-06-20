# -*- coding: utf-8 -*-
"""
Telegram ovozli xabar (OGG/Opus) -> o'zbekcha matn.
Google Speech API (uz-UZ) orqali — sinalgan, aniq variant.

Ishlatish:  python ovoz2text.py <fayl.ogg>
Natija stdout'ga chiqadi. Exit kodlari:
  0 — muvaffaqiyat, 2 — argument yo'q, 3 — audio bo'sh,
  4 — nutq tushunilmadi, 5 — Google so'rov xatosi
O'rnatish:  pip install SpeechRecognition av numpy
"""
import sys


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    if len(sys.argv) < 2:
        sys.stderr.write("fayl yo'li berilmadi")
        return 2

    import av
    import numpy as np
    import speech_recognition as sr

    TEZLIK = 16000
    container = av.open(sys.argv[1])
    resampler = av.AudioResampler(format="s16", layout="mono", rate=TEZLIK)
    bolaklar = []
    for frame in container.decode(audio=0):
        for qayta in resampler.resample(frame):
            bolaklar.append(qayta.to_ndarray())
    container.close()
    if not bolaklar:
        sys.stderr.write("audio bo'sh")
        return 3

    pcm = np.concatenate(bolaklar, axis=1).tobytes()
    r = sr.Recognizer()
    audio = sr.AudioData(pcm, TEZLIK, 2)
    try:
        print(r.recognize_google(audio, language="uz-UZ"))
        return 0
    except sr.UnknownValueError:
        return 4
    except sr.RequestError as e:
        sys.stderr.write(str(e))
        return 5


if __name__ == "__main__":
    sys.exit(main())
