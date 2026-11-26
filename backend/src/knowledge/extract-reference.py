# Reads selected pages from clinical references and extracts their text for AyuTann. The
# knowledge preparation workflow uses the output to build searchable passages.

"""Extract reviewed page intervals without writing PDFs or scanning unrelated archives."""
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import re
import sys
import zipfile

from pypdf import PdfReader

root = Path(__file__).resolve().parents[2] / "datasets"


def clean(text):
    return " ".join(text.split())


def extract_all(reader, spec, document):
    """Keep page boundaries and withhold pages whose visual relationships are unclear."""
    passages, failures = [], []
    flags = {
        "scan or sparse text flag": ("largeImageSparsePages", "imageHeavySparsePages", "sparseTextPages"),
        "encoding review flag": ("replacementCharacterPages", "encodingIssuePages"),
        "table or flowchart review flag": ("layoutSignalPages", "tableOrFlowchartSignalPages"),
    }
    if spec.get("manifest") == "icmr" and not spec.get("localReview"):
        notice = " ".join(clean(page.extract_text() or "") for page in reader.pages[:6])
        if re.search(r"all rights reserved|permission (?:in writing|must be obtained)|third.party copyright", notice, re.I):
            raise ValueError("Publication-specific rights notice requires review before bulk indexing")
    for number, page in enumerate(reader.pages, 1):
        try:
            for reason, keys in flags.items():
                if not spec.get("localReview") and any(number in (document.get(key) or []) for key in keys):
                    raise ValueError(reason)
            layout = page.extract_text(extraction_mode="layout") or ""
            content = clean(layout)
            if len(content) < 80:
                raise ValueError("Blank or sparse extractable text; inspect for scan or image")
            if "\ufffd" in content or any(ord(char) < 32 for char in content):
                raise ValueError("Text encoding could not be verified")
            if not spec.get("localReview") and sum(bool(re.search(r"\S\s{5,}\S", line.strip())) for line in layout.splitlines()) >= 3:
                raise ValueError("Possible table or multiple columns; visual review required")
            section = next((line.strip() for line in layout.splitlines()[:12]
                            if re.fullmatch(r"\s*\d+(?:\.\d+)+(?:\.)?\s+[A-Z][^.!?]{5,110}", line)), None)
            if spec.get("localReview") and (any(number in (document.get(key) or []) for keys in flags.values() for key in keys) or sum(bool(re.search(r"\S\s{5,}\S", line.strip())) for line in layout.splitlines()) >= 3):
                # Preserve layout as text for offline review; never flatten a flowchart
                # into word chunks whose order could imply a treatment decision.
                passages.append(dict(page=number, section=section, terms="",
                                     excerpt=layout.strip(), reviewRequired=True))
                continue
            words = content.split()
            if any(len(word) > 200 for word in words):
                raise ValueError("Text contains an unusually long unbroken token")
            chunk = []
            length = 0
            for word in words:
                if length + len(word) > 1350:
                    passages.append(dict(page=number, section=section, terms="", excerpt=" ".join(chunk)))
                    # Retain surrounding text on both sides of a passage boundary.
                    chunk = chunk[-18:]
                    length = sum(len(token) + 1 for token in chunk)
                chunk.append(word)
                length += len(word) + 1
            if chunk:
                passages.append(dict(page=number, section=section, terms="", excerpt=" ".join(chunk)))
        except Exception as exc:
            failures.append(dict(page=number, reason=str(exc)))
    return passages, failures


def extract(spec):
    doc = {}
    if spec.get("manifest"):
        manifest = json.loads((root / "medical-knowledge" / "processed" / spec["manifest"] / "manifest.json").read_text(encoding="utf-8-sig"))
        doc = next(d for d in manifest["documents"] if d["id"] == spec.get("archiveDocument", spec["id"]))
        member = (doc.get("archivePaths") or doc["sourcePaths"])[0]
        path = PurePosixPath(member)
        if path.is_absolute() or ".." in path.parts:
            raise ValueError("unsafe archive path")
        with zipfile.ZipFile(root.parent / manifest["archive"]["path"]) as archive:
            info = archive.getinfo(member)
            if info.flag_bits & 1 or info.file_size > 40_000_000:
                raise ValueError("encrypted or oversized archive member")
            data = archive.read(info)
        if hashlib.sha256(data).hexdigest() != doc["sha256"]:
            raise ValueError("archived PDF differs from reviewed manifest hash")
        meta = dict(title=doc["title"], publisher=doc["publisher"], url=doc.get("officialSourceUrl") or doc.get("sourceUrl"), filename=path.name, origin=member)
    else:
        path = (root / spec["file"]).resolve()
        if not path.is_relative_to(root):
            raise ValueError("unsafe file path")
        data = path.read_bytes()
        if hashlib.sha256(data).hexdigest() != spec.get("sha256"):
            raise ValueError("PDF differs from the reviewed source hash")
        meta = {key: spec[key] for key in ("title", "publisher", "url")}
        meta.update(filename=path.name, origin=spec["file"])
    reader = PdfReader(io.BytesIO(data))
    if spec.get("bulk"):
        passages, failures = extract_all(reader, spec, doc)
        # An optional offline OCR cache is tied to the original PDF fingerprint.
        # OCR remains local review material because columns and diagrams can
        # change the meaning of text even when individual words are readable.
        source_hash = hashlib.sha256(data).hexdigest()
        cache = root / "medical-knowledge" / "processed" / "local-ocr" / (source_hash + ".json")
        if not passages and spec.get("localReview") and cache.exists():
            recovered = json.loads(cache.read_text(encoding="utf-8-sig"))
            if recovered.get("sourceHash") != source_hash:
                raise ValueError("OCR cache fingerprint differs from PDF")
            for page in recovered.get("pages", []):
                if not isinstance(page.get("page"), int) or not 1 <= page["page"] <= len(reader.pages):
                    raise ValueError("OCR cache contains an invalid page number")
                if len(clean(page.get("excerpt", ""))) >= 80:
                    passages.append(dict(page=page["page"], section=None, terms="",
                                         excerpt=page["excerpt"], reviewRequired=True,
                                         ocrEngine=recovered.get("engine")))
        return dict(meta=meta, sourceHash=hashlib.sha256(data).hexdigest(), pages=len(reader.pages),
                    passages=passages, failures=failures)
    passages, failures = [], []
    for page in spec["extract"]:
        number = page["page"]
        try:
            content = clean(reader.pages[number - 1].extract_text() or "")
            if len(content) < 80:
                raise ValueError("sparse PDF text, human review or OCR needed")
            start = content.find(page["start"])
            if start < 0:
                raise ValueError("section start not found")
            end = content.find(page["end"], start + len(page["start"])) if page.get("end") else len(content)
            if end < 0:
                if not page.get("pageEndAllowed"):
                    raise ValueError("section end not found")
                end = len(content)
            excerpt = content[start:end].strip()
            # These reviewed PDFs map their list glyphs to single ASCII letters.
            # Match isolated glyphs only; keep terminology such as z-score intact.
            glyph = "z" if spec.get("manifest") == "icmr" else "y" if spec["id"] == "who-mhgap-2023-anxiety" else None
            if glyph:
                excerpt = re.sub(r"(?<=\s)" + glyph + r"(?=\s+[A-Z])", "•", excerpt)
            if "\ufffd" in excerpt or not 70 <= len(excerpt) <= 6000:
                raise ValueError("section text failed length or encoding checks")
            # Preserve reviewed anchors and PDF page boundaries when splitting.
            sentences = re.split(r"(?<=[.!?])\s+(?=[A-Z])", excerpt)
            chunk = ""
            parts = []
            for sentence in sentences:
                if len(sentence) > 1050:
                    raise ValueError("long unsplittable clause needs manual layout review")
                if len(chunk) + len(sentence) + 1 > 1050:
                    parts.append(chunk)
                    chunk = sentence
                else:
                    chunk = (chunk + " " + sentence).strip()
            if chunk:
                parts.append(chunk)
            passages.extend(dict(page=number, section=page["section"], terms=page["terms"], excerpt=part) for part in parts)
        except Exception as exc:
            failures.append(dict(page=number, reason=str(exc)))
    return dict(meta=meta, sourceHash=hashlib.sha256(data).hexdigest(), pages=len(reader.pages), passages=passages, failures=failures)


if __name__ == "__main__":
    sys.stdin.reconfigure(encoding="utf-8")
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(extract(json.load(sys.stdin)), ensure_ascii=False))
