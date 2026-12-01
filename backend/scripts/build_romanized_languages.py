"""Builds AyuMitra's Romanized Indian-language model from public transliteration datasets.

People often type Indian languages in English letters ("mo peta bindhuchi", "enakku kaichal
irukku"). This script learns which language such text is in, and collects real examples of
how each language is typed, so AyuTann and AyuMann can reply the same way.

Inputs (each optional except Aksharantar; missing inputs are skipped and reported):
  --aksharantar DIR   ai4bharat/Aksharantar zips (ben.zip, hin.zip, ori.zip, ...): word pairs
  --indicxlit FILE    IndicXlit transliteration-sentence-pairs.json: Romanized sentences
  --indiccmix DIR     ai4bharat/IndicCMix parquet files (bn.parquet, ...): WhatsApp-style
                      Romanized sentences with English originals (gated; accept terms first)
  --hinglish FILE     codebyam Hinglish-Hindi transliteration CSV (gated)
  --english FILE      OpenAssistant oasst1 trees (.jsonl.gz): everyday English for contrast
  --out FILE          JSON written for backend/src/conversations/romanized-language-id.js

Model: a character n-gram Naive Bayes classifier over Latin-letter words (1- to 4-grams with
word-boundary marks, plus whole common words). Log-probabilities are quantized to one byte
per feature and language so the runtime file stays small. A held-out split reports accuracy.
No dataset text is shipped except the short example sentences chosen from IndicCMix.
"""
import argparse
import base64
import collections
import csv
import gzip
import io
import json
import math
import os
import random
import re
import sys
import zipfile

LANGS = {  # app code -> (Aksharantar file prefix, IndicCMix file, IndicXlit id prefix, name)
    'hi': ('hin', 'hi', 'hi', 'Hindi'),
    'bn': ('ben', 'bn', 'bn', 'Bengali'),
    'od': ('ori', 'or', 'or', 'Odia'),
    'ta': ('tam', 'ta', 'ta', 'Tamil'),
    'te': ('tel', 'te', 'te', 'Telugu'),
    'mr': ('mar', 'mr', 'mr', 'Marathi'),
    'gu': ('guj', 'gu', 'gu', 'Gujarati'),
    'kn': ('kan', 'ka', 'kn', 'Kannada'),
    'ml': ('mal', 'ml', 'ml', 'Malayalam'),
    'pa': ('pan', 'pa', 'pa', 'Punjabi'),
}
CLASSES = ['en'] + list(LANGS)
WORD = re.compile(r"[a-z]+")
MAX_N = 4
NGRAM_FEATURES = 14000
WORD_FEATURES = 4000
SCALE = 4  # quantization steps per nat


def words(text):
    return WORD.findall(text.lower())


def features(word):
    padded = '^' + word + '$'
    out = []
    for n in range(1, MAX_N + 1):
        for i in range(len(padded) - n + 1):
            gram = padded[i:i + n]
            if gram not in ('^', '$'):
                out.append(gram)
    out.append('w:' + word)
    return out


def read_aksharantar(folder, prefix, limit, rng):
    path = os.path.join(folder, prefix + '.zip')
    if not os.path.exists(path):
        return []
    out = []
    with zipfile.ZipFile(path) as archive:
        for split in ('train', 'valid', 'test'):
            name = f'{prefix}_{split}.json'
            if name not in archive.namelist():
                continue
            with archive.open(name) as handle:
                lines = io.TextIOWrapper(handle, encoding='utf8')
                rows = [line for line in lines]
            keep = rows if split != 'train' else rng.sample(rows, min(limit, len(rows)))
            for line in keep:
                roman = json.loads(line).get('english word', '')
                out.extend(words(roman))
    return out


def read_indicxlit(path):
    by_lang = collections.defaultdict(list)
    if not path or not os.path.exists(path):
        return by_lang
    with open(path, encoding='utf8') as handle:
        for row in json.load(handle)['data']:
            by_lang[row['unique_identifier'].split('_')[0]].append(row['romanized sentence'])
    return by_lang


def read_indiccmix(folder, name):
    path = folder and os.path.join(folder, name + '.parquet')
    if not path or not os.path.exists(path):
        return []
    import pyarrow.parquet as pq
    table = pq.read_table(path, columns=['english', 'romanized_casual'])
    return list(zip(table.column('english').to_pylist(), table.column('romanized_casual').to_pylist()))


def read_hinglish(path):
    if not path or not os.path.exists(path):
        return []
    with open(path, encoding='utf8', newline='') as handle:
        return [row.get('Hinglish', '') for row in csv.DictReader(handle)]


def read_english(path, limit):
    if not path or not os.path.exists(path):
        return []
    out = []

    def walk(message):
        if message.get('lang') == 'en' and not message.get('deleted'):
            out.append(message['text'])
        for reply in message.get('replies', []):
            walk(reply)

    with gzip.open(path, 'rt', encoding='utf8') as handle:
        for line in handle:
            walk(json.loads(line)['prompt'])
            if len(out) >= limit:
                break
    return out[:limit]


# Topics that matter to AyuTann (body) and AyuMann (feelings) when picking style examples.
TANN_TOPICS = re.compile(r"\b(pain|fever|cough|cold|headache|stomach|doctor|medicine|sleep|tired|vomit|breath|blood|hospital|health|ill|sick|eat|water|body)\b", re.I)
MANN_TOPICS = re.compile(r"\b(feel|feeling|sad|happy|angry|alone|lonely|friend|family|worried|stress|tired|love|miss|upset|scared|cry|talk|mother|father)\b", re.I)


def pick_examples(pairs, pattern, rng, count=3):
    # Only personal, conversational sentences ("I have...", "Are you...") show the chat style;
    # news-like sentences about companies or tourists would make replies sound stiff.
    personal = re.compile(r"^(I|I'm|I've|My|You|Your|Are you|Do you|Have you|Did you|Can you|Don't)\b")
    # AyuMitra speaks respectfully (tum, aap, tume), so examples using the informal "tu" go.
    informal = re.compile(r"\b(?:tu|tera|teri|tujhe|tor|tora|tote|tenu|tainu|tane|tula|tuka)\b", re.I)
    brands = re.compile(r"[A-Z][a-z]+[A-Z]|\b(?:YouTube|Instagram|Facebook|WhatsApp|Google|IPO|NGO|IoT|AI)\b")
    chosen = [(en, ro) for en, ro in pairs
              if en and ro and personal.search(en) and pattern.search(en)
              and 5 <= len(ro.split()) <= 14
              and not re.search(r"[^\x00-\x7f]", ro) and not brands.search(ro)
              and not informal.search(ro)]
    rng.shuffle(chosen)
    return [ro.strip() for _, ro in chosen[:count]]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--aksharantar', required=True)
    parser.add_argument('--indicxlit')
    parser.add_argument('--indiccmix')
    parser.add_argument('--hinglish')
    parser.add_argument('--english')
    parser.add_argument('--out', required=True)
    parser.add_argument('--word-limit', type=int, default=60000)
    args = parser.parse_args()
    rng = random.Random(20261202)

    xlit = read_indicxlit(args.indicxlit)
    english = read_english(args.english, 40000)
    corpora = {}   # class -> list of (tokens, weight) "documents"
    held_out = {}  # class -> list of short Romanized snippets for evaluation
    examples = {}
    used = collections.defaultdict(list)

    def add(code, docs, weight, source):
        docs = [d for d in docs if d]
        if not docs:
            return
        rng.shuffle(docs)
        cut = max(1, len(docs) // 10)
        held_out.setdefault(code, []).extend(docs[:cut])
        corpora.setdefault(code, []).extend((words(d), weight) for d in docs[cut:])
        used[code].append(f'{source} ({len(docs)})')

    for code, (aks, cmix, xid, _) in LANGS.items():
        aks_words = read_aksharantar(args.aksharantar, aks, args.word_limit, rng)
        if aks_words:
            corpora.setdefault(code, []).append((aks_words, 1))
            used[code].append(f'Aksharantar words ({len(aks_words)})')
        add(code, xlit.get(xid, []), 2, 'IndicXlit sentences')
        pairs = read_indiccmix(args.indiccmix, cmix)
        add(code, [ro for _, ro in pairs], 3, 'IndicCMix romanized_casual')
        if pairs:
            examples[code] = {'tann': pick_examples(pairs, TANN_TOPICS, rng),
                              'mann': pick_examples(pairs, MANN_TOPICS, rng)}
            if code == 'hi':
                english.extend(en for en, _ in pairs[:20000])
    add('hi', read_hinglish(args.hinglish), 3, 'Hinglish-Hindi transliteration')
    add('en', english, 2, 'English (OpenAssistant / IndicCMix originals)')

    missing = [c for c in CLASSES if c not in corpora]
    if missing:
        sys.exit('No training text for: ' + ', '.join(missing))

    counts = {c: collections.Counter() for c in CLASSES}
    word_counts = collections.Counter()
    for code in CLASSES:
        for tokens, weight in corpora[code]:
            for token in tokens:
                for feature in features(token):
                    counts[code][feature] += weight
                word_counts['w:' + token] += weight

    totals = collections.Counter()
    for code in CLASSES:
        for feature, value in counts[code].items():
            totals[feature] += value
    grams = [f for f, _ in totals.most_common() if not f.startswith('w:')][:NGRAM_FEATURES]
    common = [f for f, _ in word_counts.most_common(WORD_FEATURES)]
    vocab = grams + common
    alpha = 0.5
    tables, floor = {}, {}
    for code in CLASSES:
        total = sum(counts[code][f] for f in vocab) + alpha * len(vocab)
        unknown = math.log(alpha / total)
        values = bytearray()
        for feature in vocab:
            step = round((math.log((counts[code][feature] + alpha) / total) - unknown) * SCALE)
            values.append(max(0, min(255, step)))
        tables[code] = base64.b64encode(bytes(values)).decode()
        floor[code] = round(unknown, 4)

    model = {
        'version': 1,
        'classes': CLASSES,
        'names': {'en': 'English', **{c: v[3] for c, v in LANGS.items()}},
        'scale': SCALE,
        'maxN': MAX_N,
        'features': '\n'.join(vocab),
        'floor': floor,
        'tables': tables,
        'examples': examples,
        'sources': {c: used[c] for c in CLASSES},
    }

    # Held-out check on short snippets of 2 to 6 words, as people type in chat.
    index = {f: i for i, f in enumerate(vocab)}
    decoded = {c: base64.b64decode(tables[c]) for c in CLASSES}

    def classify(text):
        scores = {c: 0.0 for c in CLASSES}
        for token in words(text):
            for feature in features(token):
                i = index.get(feature)
                if i is None:
                    continue
                for c in CLASSES:
                    scores[c] += floor[c] + decoded[c][i] / SCALE
        return max(scores, key=scores.get)

    report = {}
    for code in CLASSES:
        snippets = []
        for doc in held_out.get(code, [])[:800]:
            tokens = words(doc)
            if len(tokens) >= 2:
                size = rng.randint(2, 6)
                start = rng.randint(0, max(0, len(tokens) - size))
                snippets.append(' '.join(tokens[start:start + size]))
        if snippets:
            right = sum(classify(s) == code for s in snippets)
            report[code] = round(right / len(snippets), 3)
    model['heldOutAccuracy'] = report
    with open(args.out, 'w', encoding='utf8') as handle:
        json.dump(model, handle, ensure_ascii=False, separators=(',', ':'))
    print(json.dumps({'accuracy': report, 'sources': model['sources'],
                      'bytes': os.path.getsize(args.out)}, indent=1))


if __name__ == '__main__':
    main()
