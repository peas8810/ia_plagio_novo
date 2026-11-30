#!/usr/bin/env python3
"""Offline candidate collection; no customer data, no detector deployment.
Run: python scripts/collect-ieia.py /private/path/candidates.jsonl --limit 5
Requires network access. Output requires human rights/provenance review before training.
"""
import argparse
import hashlib
import json
import pathlib
import os
import re
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

CC = "https://creativecommons.org/licenses/by/4.0/"
ALLOWED = {"api.crossref.org", "www.ebi.ac.uk", "pmc.ncbi.nlm.nih.gov", "api.semanticscholar.org"}
LANGS = {"pt": "por", "en": "eng", "es": "spa"}
TERMS = {"pt": "educação saúde ambiente", "en": "health education ecology", "es": "salud educación ambiente"}
XML_LANG = "{http://www.w3.org/XML/1998/namespace}lang"
XLINK = "{http://www.w3.org/1999/xlink}href"
RESTRICTED = re.compile(r"non[\s-]*commercial|non[\s-]*deriv|no[\s-]*deriv|by-nc|by-nd|by-sa|não comercial|nao comercial|no comercial|sin obras derivadas|sem fins comerciais|uso comercial.*proib", re.I)
last_request = 0.0

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

def fetch(url):
    global last_request
    p = urllib.parse.urlsplit(url)
    if p.scheme != "https" or p.hostname not in ALLOWED or p.username or p.password or p.port:
        raise ValueError("unexpected host")
    time.sleep(max(0.0, 1.2 - (time.monotonic() - last_request)))
    last_request = time.monotonic()
    headers = {"User-Agent": "PlagIA-IEIA-Research/0.2", "Accept": "application/json, application/xml, text/xml"}
    if p.hostname == "api.semanticscholar.org" and os.getenv("SEMANTIC_SCHOLAR_API_KEY"):
        headers["x-api-key"] = os.environ["SEMANTIC_SCHOLAR_API_KEY"]
    request = urllib.request.Request(url, headers=headers)
    with urllib.request.build_opener(NoRedirect()).open(request, timeout=25) as r:
        data = r.read(2_000_001)
        if len(data) > 2_000_000:
            raise ValueError("oversized response")
        return data

def get_json(base, params):
    return json.loads(fetch(base + "?" + urllib.parse.urlencode(params)))

def norm_doi(s):
    return str(s or "").strip().lower()

def tag(element):
    return element.tag.rsplit("}", 1)[-1]

def direct(element, name):
    return next((x for x in element if tag(x) == name), None)

def extract_body(node):
    exclude = {"fig", "table-wrap", "ref-list", "supplementary-material", "boxed-text"}
    paragraphs = []
    def walk(e):
        if tag(e) in exclude:
            return
        if tag(e) == "p":
            paragraphs.append("".join(e.itertext()).strip())
            return
        for child in e:
            walk(child)
    walk(node)
    return "\n\n".join(p for p in paragraphs if p)

def semantic_metadata(doi):
    try:
        data = get_json("https://api.semanticscholar.org/graph/v1/paper/" + urllib.parse.quote("DOI:" + doi, safe=":"), {"fields": "paperId,externalIds,year,isOpenAccess,openAccessPdf,fieldsOfStudy"})
        if norm_doi((data.get("externalIds") or {}).get("DOI")) != doi:
            return {"status": "doi_mismatch"}
        return {"status": "resolved", "paperId": data.get("paperId"), "year": data.get("year"), "fieldsOfStudy": data.get("fieldsOfStudy"), "openAccessPdf": data.get("openAccessPdf")}
    except Exception as exc:
        return {"status": "unavailable", "error": type(exc).__name__}

def crossref_candidates(lang, code):
    # Query public metadata; never follow arbitrary publisher PDF links.
    params = {"filter": "type:journal-article,from-pub-date:2010-01-01,until-pub-date:2019-12-31,has-license:true", "query.bibliographic": TERMS[lang], "rows": 15, "select": "DOI,language,license"}
    if os.getenv("CROSSREF_MAILTO"):
        params["mailto"] = os.environ["CROSSREF_MAILTO"]
    works = get_json("https://api.crossref.org/works", params).get("message", {}).get("items", [])
    rows = []
    for w in works:
        doi = norm_doi(w.get("DOI"))
        if not doi or (w.get("language") or "").lower().split("-")[0] not in ("", lang):
            continue
        if not any(str(x.get("URL", "")).replace("http://", "https://", 1) == CC for x in w.get("license", [])):
            continue
        records = get_json("https://www.ebi.ac.uk/europepmc/webservices/rest/search", {"query": 'DOI:"' + doi.replace('"', '') + '" AND OPEN_ACCESS:Y AND IN_EPMC:Y', "format": "json", "pageSize": 3, "resultType": "core"}).get("resultList", {}).get("result", [])
        rows.extend(x for x in records if norm_doi(x.get("doi")) == doi)
    return rows

def retrieve(candidate):
    pmcid = candidate.get("pmcid", "")
    doi = norm_doi(candidate.get("doi"))
    if not re.fullmatch(r"PMC[0-9]+", pmcid) or not re.match(r"^10\.\d{4,9}/", doi):
        raise ValueError("missing identifiers")
    meta = json.loads(fetch("https://api.crossref.org/works/" + urllib.parse.quote(doi, safe="")))["message"]
    year = int(meta["published"]["date-parts"][0][0])
    if norm_doi(meta.get("DOI")) != doi or meta.get("type") != "journal-article" or not 1900 <= year <= 2019 or meta.get("update-to"):
        raise ValueError("Crossref eligibility")
    if any(RESTRICTED.search(str(x.get("URL", ""))) for x in meta.get("license", [])):
        raise ValueError("Crossref license restriction")
    url = "https://pmc.ncbi.nlm.nih.gov/api/oai/v1/mh/?" + urllib.parse.urlencode({"verb": "GetRecord", "identifier": "oai:pubmedcentral.nih.gov:" + pmcid[3:], "metadataPrefix": "pmc"})
    raw = fetch(url)
    if b"<!ENTITY" in raw.upper():
        raise ValueError("XML entity declaration")
    doc = ET.fromstring(raw)
    container = next((x for x in doc.iter() if tag(x) == "metadata"), None)
    article = direct(container, "article") if container is not None else None
    if article is None:
        raise ValueError("no article")
    language = article.get(XML_LANG, "").lower().split("-")[0]
    if language not in LANGS or article.get("article-type") not in {"research-article", "review-article"}:
        raise ValueError("wrong language or article type")
    front = direct(article, "front")
    am = direct(front, "article-meta") if front is not None else None
    if am is None or not any(tag(x) == "article-id" and x.get("pub-id-type") == "doi" and norm_doi(x.text) == doi for x in am):
        raise ValueError("DOI mismatch")
    permissions = direct(am, "permissions")
    if permissions is None:
        raise ValueError("missing permissions")
    licenses = [x for x in permissions if tag(x) == "license"]
    statement = "\n".join(" ".join(x.itertext()) for x in licenses)
    hrefs = [x.get(XLINK, "") for x in licenses]
    if not any(x.replace("http://", "https://", 1) == CC for x in hrefs) or RESTRICTED.search(statement + " " + " ".join(hrefs)):
        raise ValueError("license absent or conflicting")
    body = direct(article, "body")
    text = extract_body(body) if body is not None else ""
    if not 1000 <= len(text) <= 100000 or len(re.findall(r"[^\W\d_]+", text, re.UNICODE)) < 300:
        raise ValueError("insufficient or oversized body")
    authors = [{k: x.get(k) for k in ("given", "family", "name", "ORCID") if x.get(k)} for x in meta.get("author", [])]
    if not authors or not meta.get("title"):
        raise ValueError("attribution absent")
    s2 = semantic_metadata(doi)
    return {"semanticScholar": s2, "id": doi, "group": doi, "language": language, "label": "human", "labelStatus": "historical_human_candidate", "domain": "scientific", "rightsVerified": False, "license": CC, "licenseStatement": statement, "provenance": url, "doi": doi, "pmcid": pmcid, "title": meta["title"][0], "authors": authors, "publicationYear": year, "bodySha256": hashlib.sha256(text.encode()).hexdigest(), "text": text}

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("output", type=pathlib.Path)
    ap.add_argument("--limit", type=int, default=5)
    args = ap.parse_args()
    if not 1 <= args.limit <= 10:
        ap.error("limit per language must be 1..10")
    output = args.output.resolve()
    root = pathlib.Path(__file__).resolve().parents[2]
    if output.is_relative_to(root):
        ap.error("save research text outside the repository")
    counts = {x: 0 for x in LANGS}
    seen, hashes = set(), set()
    fd = os.open(output, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        for lang, code in LANGS.items():
            # Metadata discovery + crosscheck. Actual article language is verified from XML.
            query = 'OPEN_ACCESS:Y AND IN_EPMC:Y AND PUB_YEAR:[2010 TO 2019] AND LANG:' + code + ' AND HAS_DOI:Y AND LICENSE:"cc by"'
            try:
                records = get_json("https://www.ebi.ac.uk/europepmc/webservices/rest/search", {"query": query, "format": "json", "pageSize": 30, "resultType": "core"}).get("resultList", {}).get("result", [])
            except Exception as exc:
                print(json.dumps({"language": lang, "discoveryError": type(exc).__name__}))
                continue
            try:
                records = crossref_candidates(lang, code) + records
            except Exception as exc:
                print(json.dumps({"language": lang, "crossrefDiscoveryError": type(exc).__name__}))
            for candidate in records:
                if counts[lang] >= args.limit:
                    break
                doi = norm_doi(candidate.get("doi"))
                if not doi or doi in seen:
                    continue
                seen.add(doi)
                try:
                    row = retrieve(candidate)
                    actual = row["language"]
                    if actual != lang or counts[actual] >= args.limit or row["bodySha256"] in hashes:
                        continue
                    hashes.add(row["bodySha256"])
                    f.write(json.dumps(row, ensure_ascii=False) + "\n")
                    f.flush()
                    counts[actual] += 1
                except Exception as exc:
                    print(json.dumps({"doi": doi, "rejected": str(exc)[:100]}, ensure_ascii=False))
                    if isinstance(exc, urllib.error.HTTPError) and exc.code in (429, 503):
                        break
    print(json.dumps({"counts": counts, "rightsReviewRequired": True, "detectorEnabled": False}))
if __name__ == "__main__":
    main()
