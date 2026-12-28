"""Explicit provisioning only. Never called by the inference worker."""
import argparse,hashlib,json,os,urllib.request
from pathlib import Path
MANIFEST=json.loads(Path(__file__).with_name("model_manifest.json").read_text())
def main():
    p=argparse.ArgumentParser();p.add_argument("target");p.add_argument("--minilm",action="store_true");a=p.parse_args()
    manifest=json.loads(Path(__file__).with_name("model_manifest_minilm.json").read_text()) if a.minilm else MANIFEST
    root=Path(a.target).resolve();root.mkdir(parents=True,exist_ok=True)
    for f in manifest["files"]:
        target=root/f["name"]
        if target.exists():
            with target.open("rb") as stream: digest=hashlib.file_digest(stream,"sha256").hexdigest()
            if target.stat().st_size==f["size"] and digest==f["sha256"]:print("verified",f["name"]);continue
            raise ValueError("existing model file failed verification")
        url="https://huggingface.co/"+manifest["repository"]+"/resolve/"+manifest["revision"]+"/"+f["source"]
        tmp=target.with_suffix(target.suffix+".part")
        try:
            n=0;hash_=hashlib.sha256()
            with urllib.request.urlopen(url,timeout=120) as response,tmp.open("wb") as out:
                while chunk:=response.read(1024*1024):
                    n+=len(chunk)
                    if n>f["size"]:raise ValueError("size limit")
                    hash_.update(chunk);out.write(chunk)
            if n!=f["size"] or hash_.hexdigest()!=f["sha256"]:raise ValueError("artifact integrity")
            os.replace(tmp,target);print("verified",f["name"],n)
        finally:
            if tmp.exists():tmp.unlink()
if __name__=="__main__":main()
