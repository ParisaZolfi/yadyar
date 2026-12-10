# ساخت صداهای اعلان یادیار: python3 scripts/make-sounds.py <پوشهٔ مقصد> [<پوشهٔ دیگر> ...]
# صداها عمداً بلند و پرهارمونیک‌اند (موج مربعی/زنگ‌مانند + اشباع نرم) تا روی گوشی بلندتر شنیده شوند.
import wave, struct, math, os, sys
outs = sys.argv[1:]
for o in outs: os.makedirs(o, exist_ok=True)
sr = 22050

def tone(freq, dur, decay=0.0, parts=((1, 1.0),)):
    n = int(sr * dur); a = []
    for i in range(n):
        t = i / sr
        env = math.exp(-decay * t) if decay else 1.0
        fade = min(1.0, i / (sr * 0.004), (n - i) / (sr * 0.012))
        v = sum(w * math.sin(2 * math.pi * freq * m * t) for m, w in parts) / sum(w for _, w in parts)
        a.append(v * env * fade)
    return a

def silence(dur): return [0.0] * int(sr * dur)

def loud(samples, drive=3.0):
    x = [math.tanh(drive * s) for s in samples]       # اشباع نرم: میانگین انرژی بالاتر
    peak = max(abs(v) for v in x) or 1.0
    return [v / peak * 0.98 for v in x]

def save(name, samples):
    data = b''.join(struct.pack('<h', int(max(-1, min(1, x)) * 32000)) for x in loud(samples))
    for out in outs:
        w = wave.open(os.path.join(out, name), 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes(data); w.close()

SQ = ((1, 1.0), (3, 0.55), (5, 0.35), (7, 0.2))               # شبه‌موج مربعی
# بیپ: ۵ بوق پرقدرت
b = []
for _ in range(5): b += tone(1000, 0.32, 0, SQ) + silence(0.18)
save('beep.wav', b)
# زنگ ملایم: سه نت بالارونده و روشن، سه بار
c = []
for _ in range(3): c += tone(784, 0.32, 3, ((1, 1.0), (2, 0.6), (3, 0.4))) + tone(988, 0.32, 3, ((1, 1.0), (2, 0.6), (3, 0.4))) + tone(1319, 0.8, 2.5, ((1, 1.0), (2, 0.6), (3, 0.4))) + silence(0.5)
save('chime.wav', c)
# آلارم: دو‌نوتهٔ تند و بلند (شبیه آلارم ساعت)، ۱۰ تکرار
a = []
for _ in range(10): a += tone(1500, 0.14, 0, SQ) + silence(0.04) + tone(1100, 0.14, 0, SQ) + silence(0.12)
save('alarm.wav', a)
# ناقوس: هارمونیک‌های ناهماهنگ، سه ضربه
k = []
for _ in range(3): k += tone(560, 1.5, 2.2, ((1, 1.0), (2.76, 0.7), (5.4, 0.45), (8.9, 0.25))) + silence(0.15)
save('bell.wav', k)
