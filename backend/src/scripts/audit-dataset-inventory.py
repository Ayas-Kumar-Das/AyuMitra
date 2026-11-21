"""Create a metadata-only inventory without extracting unapproved archive members."""
from collections import Counter
import hashlib
from pathlib import Path
import json
import sqlite3
import re
import zipfile

base = Path(__file__).resolve().parents[2]
root = base / "datasets"
registry = json.loads((root / "registry.json").read_text(encoding="utf-8-sig"))
ingestion_path = base / "knowledge-ingestion.json"
ingestion = json.loads(ingestion_path.read_text(encoding="utf-8-sig")) if ingestion_path.exists() else []
paths = sorted(p for p in root.rglob("*") if p.is_file())
records = []
for path in paths:
    if not path.resolve().is_relative_to(root.resolve()):
        continue
    row = dict(path=path.relative_to(base).as_posix(), bytes=path.stat().st_size, format=path.suffix.lower().lstrip("."))
    with path.open("rb") as stream:
        row["sha256"] = hashlib.file_digest(stream, "sha256").hexdigest()
    if path.suffix.lower() == ".zip":
        try:
            with zipfile.ZipFile(path) as archive:
                members = [m for m in archive.infolist() if not m.is_dir()]
                row["archiveMembers"] = len(members)
                row["archiveFormats"] = dict(Counter(Path(m.filename).suffix.lower().lstrip(".") for m in members))
                row["encryptedMembers"] = sum(bool(m.flag_bits & 1) for m in members)
        except (OSError, zipfile.BadZipFile) as error:
            row["error"] = str(error)
    records.append(row)


def path_strings(value):
    if isinstance(value, dict):
        for item in value.values():
            yield from path_strings(item)
    elif isinstance(value, list):
        for item in value:
            yield from path_strings(item)
    elif isinstance(value, str) and value.startswith("datasets/"):
        yield value.replace("\\", "/")


# Describe the inventory role of the collection for the audit report.
def stage(name, category):
    lower = name.lower()
    if lower.startswith("ayu local reference"):
        return "hosted approved author notes"
    if any(key in lower for key in ("icmr clinical guidelines", "child health and nutrition clinical", "reproductive and maternal", "mhgap) guideline")):
        return "partially indexed exact sections for local noncommercial evaluation"
    if "standard treatment workflows" in lower:
        return "local review only; publication-specific reserved-rights notices and unreviewed workflow diagrams"
    if "synthea" in lower or any(key in lower for key in ("synapse","ed-triage","cadec")):
        return "synthetic or observational clinical evaluation only"
    if any(key in lower for key in ("assessment", "columbia", "screening")):
        return "assessment or safety evaluation; disabled"
    if category in ("languages","language","language-support") or any(key in lower for key in ("indic", "in22", "bpcc", "massive", "aksharantar", "naamapadam", "mediq")):
        return "language or clinical evaluation only"
    if category in ("mental-health",) and not any(key in lower for key in ("mhgap", "guideline")):
        return "conversation or clinical evaluation only; no patient text in retrieval"
    if any(key in lower for key in ("medicines", "icd-11", "rxnorm", "dailymed", "openfda", "chembl", "pubchem")):
        return "structured lookup or API candidate"
    return "offline reference, research, restricted or future review"


matched = set()
coverage = []
for item in registry["datasets"]:
    name = item["name"]
    refs = set(path_strings(item))
    files = [row for row in records if any(row["path"] == p or row["path"].startswith(p.rstrip("/") + "/") for p in refs)]
    matched.update(row["path"] for row in files)
    category = item.get("category", "")
    classification = stage(name,category)
    source_ids = set(item.get("knowledgeSourceIds", []))
    selected = [row for row in ingestion if row["id"] in source_ids]
    if name.startswith("Ayu local reference"):
        selected = [row for row in ingestion if row["id"].startswith(("cdc-","nimh-","icmr-diabetes-author"))]
    for key, prefix in (("ICMR Clinical Guidelines","icmr-d2"),("WHO Mental Health Gap","who-mhgap")):
        if name.startswith(key):
            selected += [row for row in ingestion if row["id"].startswith(prefix)]
    status = item.get("integrationStatus")
    coverage.append(dict(dataset=name, category=category, purpose=classification,
                         publisher=item.get("publisher") or item.get("source"),
                         language=item.get("localLanguages") or item.get("languages") or item.get("language"),
                         declaredPaths=sorted(refs), foundPaths=[row["path"] for row in files],
                         files=len(files), approximateBytes=sum(row["bytes"] for row in files),
                         formats=dict(Counter(row["format"] for row in files)),
                         restrictions=item.get("license") or item.get("licenseVerification") or item.get("notes"),
                         registryStatus=status, selectedPassages=selected, indexed=sum(row.get("passages",0) for row in selected if row["status"] != "failed"),
                         retrieval="covered by this phase for selected sections only" if selected else "outside local narrative index",
                         answerUse="eligible for relevant evaluated turns" if selected else "outside this narrative index",
                         verification="see RAG_IMPLEMENTATION.md for runtime checks" if selected else
                                      item.get("validationStatus", "registry metadata only; runtime use not verified by this audit"),
                         nextAction="review additional source permissions and pages" if "indexed" in classification else "preserve assigned lookup or evaluation role",
                         errors=[p for p in sorted(refs) if not (base / p).exists()]))
manifests={}
collection_documents = {}
indexed_by_id = {row["id"]: row for row in ingestion if row.get("passages", 0) and row["status"] != "failed"}
attempts = {row["id"]: row for row in ingestion}


db_path = base / ".ayu-knowledge.sqlite"
connection = sqlite3.connect(db_path.as_uri() + "?mode=ro", uri=True) if db_path.exists() else None


def document_coverage(doc, reviewed, bulk, rights, blocker):
    indexed_pages = sorted(set(reviewed.get("indexedPages", [])) | set(bulk.get("indexedPages", [])))
    pages = doc.get("pages")
    failed = bulk.get("failures", [])
    approved = bool(bulk) and "rights notice" not in bulk.get("reason", "")
    status = ("full" if len(indexed_pages) == pages else "partial") if indexed_pages else (
        "failed" if bulk.get("status") == "failed" and approved else "excluded")
    verified = []
    if connection:
        for source in (reviewed, bulk):
            if not source.get("passages"):
                continue
            passage = connection.execute("SELECT id, json_extract(data,'$.excerpt') FROM passages WHERE document=? LIMIT 1",
                                         (source["id"],)).fetchone()
            if passage:
                word = re.search(r"[^\W\d_]{4,}", passage[1])
                if word and connection.execute("SELECT 1 FROM passage_search WHERE passage_search MATCH ? AND id=?",
                                               ('"' + word.group() + '"', passage[0])).fetchone():
                    verified.append(source["id"])
    return dict(id=doc["id"], title=doc["title"], publisher=doc.get("publisher"), language=doc.get("language"),
                pages=pages, eligiblePages=pages if approved else reviewed.get("selectedPages", 0),
                extractedPages=pages-len(failed) if approved and bulk.get("passages") else len(indexed_pages),
                indexedPages=indexed_pages, selectedPages=len(indexed_pages),
                passages=reviewed.get("passages", 0)+bulk.get("passages", 0), failedPages=failed,
                localPermission="full document" if approved else "reviewed excerpts only" if reviewed else "excluded",
                hosted=False, searchStatus="verified in SQLite FTS" if verified else "not verified",
                verifiedSourceIds=verified,
                rights=rights, status=status, blocker=bulk.get("reason") or (None if status == "full" else blocker))

for name in ("icmr","clinical-resources"):
    prepared = root / "medical-knowledge" / "processed" / name
    data = json.loads((prepared / "manifest.json").read_text(encoding="utf-8-sig"))
    rights_path = prepared / "rights-report.json"
    rights = json.loads(rights_path.read_text(encoding="utf-8-sig"))["documents"] if rights_path.exists() else {}
    digests=Counter(doc["sha256"] for doc in data["documents"] if doc.get("sha256"))
    documents = []
    for doc in data["documents"]:
        indexed = indexed_by_id.get(doc["id"], {})
        bulk = attempts.get("bulk-" + doc["id"], {})
        terms = rights.get(doc["id"], {}).get("rightsStatus") or doc.get("licenseStatus")
        if bulk:
            blocker = "See individual page layout, text or encoding flags."
        elif doc.get("collection") == "unclassified":
            blocker = "Manifest classifies this PDF as supporting, research, ethics or administrative material."
        else:
            blocker = "Publication-specific rights or official ICMR web edition/ownership not established for bulk indexing."
        outcome = document_coverage(doc, indexed, bulk, terms, blocker)
        documents.append(outcome)
        for collection in doc.get("collections", [doc.get("collection")]):
            collection_documents.setdefault(collection, []).append(outcome)
    manifests[name]={"preparedCounts":data["counts"],"archive":data["archive"]["path"],
                     "duplicatePdfCopiesByManifest":sum(max(0,len(doc.get("archiveEntries",[]))-1) for doc in data["documents"]),
                     "duplicateUniqueHashes":sum(n-1 for n in digests.values() if n>1),
                     "documentCoverage":documents}
hashes=Counter(row["sha256"] for row in records)
standalone = [
    document_coverage(dict(id="who-mhgap-2023", title="WHO mhGAP guideline (2023)", publisher="WHO", language="en",
                  pages=attempts.get("bulk-who-mhgap-2023", {}).get("pages")),
             indexed_by_id.get("who-mhgap-2023-anxiety", {}), attempts.get("bulk-who-mhgap-2023", {}),
             "CC BY-NC-SA 3.0 IGO", "See individual page layout and encoding flags."),
    document_coverage(dict(id="who-mhgap-ig-2", title="WHO mhGAP Intervention Guide version 2.0 (2016)",
                  publisher="WHO", language="en", pages=174), {}, {}, "All rights reserved",
             "The publication directs noncommercial reproduction requests to WHO."),
]
excluded_pdfs = [
    dict(path=row["path"], classification="assessment reference" if "cssrs" in row["path"] else "dataset methodology",
         status="excluded from clinical search")
    for row in records if row["format"] == "pdf" and ("cssrs" in row["path"] or "cadecv2" in row["path"])
]
assessment = json.loads((root / "mental-health/processed/assessment-tools/manifest.json").read_text(encoding="utf-8-sig"))
excluded_pdfs += [
    dict(path=doc["archivePath"], title=doc["title"], pages=doc["pageCount"],
         classification="assessment reference", status="excluded from clinical search")
    for doc in assessment["documents"]
]
all_clinical = [doc for value in manifests.values() for doc in value["documentCoverage"]] + standalone
for item, row in zip(registry["datasets"], coverage):
    documents = collection_documents.get(item.get("id"), [])
    if item["name"].startswith("WHO Mental Health Gap"):
        documents = standalone[:1]
    if documents:
        row["documentCoverageIds"] = [doc["id"] for doc in documents]
        row["indexed"] = sum(doc["passages"] for doc in documents)
        if row["indexed"]:
            row["retrieval"] = "offline SQLite FTS; exact page coverage is reported per document"
            row["answerUse"] = "eligible local retrieval only"
summary = dict(documents=len(all_clinical), statuses=dict(Counter(doc["status"] for doc in all_clinical)),
               localPermissions=dict(Counter(doc["localPermission"] for doc in all_clinical)),
               totalPages=sum(doc["pages"] or 0 for doc in all_clinical),
               indexedPages=sum(len(doc["indexedPages"]) for doc in all_clinical),
               passages=sum(doc["passages"] for doc in all_clinical),
               verifiedDocuments=sum(bool(doc["verifiedSourceIds"]) for doc in all_clinical),
               duplicatePassagesRemoved=sum(row.get("duplicates", 0) for row in ingestion))
report=dict(workspaceFiles=len(records),workspaceBytes=sum(r["bytes"] for r in records),formats=dict(Counter(r["format"] for r in records)),
            duplicateWorkspaceFiles=[row["path"] for row in records if hashes[row["sha256"]]>1],
            preparedPdfManifests=manifests,standaloneClinicalPdfCoverage=standalone,excludedReferencePdfs=excluded_pdfs,
            clinicalCoverageSummary=summary,datasets=coverage,files=records,
            unmatchedPaths=[r["path"] for r in records if r["path"] not in matched])
(base / "KNOWLEDGE_INVENTORY.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
print(json.dumps(dict(files=len(records), bytes=report["workspaceBytes"],registryEntries=len(coverage),unmatched=len(report["unmatchedPaths"]))))
