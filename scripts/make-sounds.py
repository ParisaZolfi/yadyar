# ساخت صداهای اعلان یادیار: python3 scripts/make-sounds.py <پوشهٔ مقصد> [<پوشهٔ دیگر> ...]
import wave, struct, math, os, sys
outs = sys.argv[1:]  # یک یا چند پوشهٔ مقصد
for o in outs: os.makedirs(o, exist_ok=True)
sr = 22050
def tone(freq, dur, vol=0.7, decay=0.0, parts=((1, 1.0),)):
    n = int(sr * dur); a = []
    for i in range(n):
        t = i / sr
        env = math.exp(-decay * t) if decay else 1.0
        fade = min(1.0, i / (sr * 0.005), (n - i) / (sr * 0.01))
        v = sum(w * math.sin(2 * math.pi * freq * m * t) for m, w in parts) / sum(w for _, w in parts)
        a.append(v * vol * env * fade)
    return a
def silence(dur): return [0.0] * int(sr * dur)
def save(name, samples):
    data = b''.join(struct.pack('<h', int(max(-1, min(1, x)) * 30000)) for x in samples)
    for out in outs:
        w = wave.open(os.path.join(out, name), 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes(data); w.close()
# بیپ (همان صدای قبلی)
b = []
for _ in range(4): b += tone(880, 0.25, 0.67) + silence(0.15)
save('beep.wav', b)
# زنگ ملایم: سه نت بالارونده، دو بار
c = []
for _ in range(2): c += tone(784, 0.3, 0.6, 6) + tone(988, 0.3, 0.6, 6) + tone(1175, 0.7, 0.6, 4) + silence(0.4)
save('chime.wav', c)
# آلارم: بیپ‌های سریع دو‌نوته
a = []
for _ in range(6): a += tone(1400, 0.12, 0.7) + silence(0.05) + tone(1000, 0.12, 0.7) + silence(0.12)
save('alarm.wav', a)
# ناقوس: هارمونیک‌های ناهماهنگ با محو شدن آهسته
k = []
for _ in range(2): k += tone(520, 1.4, 0.8, 2.6, ((1, 1.0), (2.76, 0.5), (5.4, 0.25), (8.9, 0.12))) + silence(0.2)
save('bell.wav', k)
