"""Optional offline, private neural encoder. Requires a locally installed model.
Protocol: one JSON array of strings on stdin, one JSON array of vectors on stdout.
No model download, no network, no logs containing document text.
"""
import json, os, pathlib, sys
os.environ['HF_HUB_OFFLINE']='1'
os.environ['TRANSFORMERS_OFFLINE']='1'
def main():
    import torch
    from sentence_transformers import SentenceTransformer
    model_path=pathlib.Path(os.environ['PLAGIA_MODEL_DIR']).resolve(strict=True)
    if not model_path.is_dir(): raise ValueError('local model directory required')
    texts=json.load(sys.stdin)
    if not isinstance(texts,list) or not 1<=len(texts)<=724 or any(not isinstance(x,str) or len(x)>4000 for x in texts):
        raise ValueError('invalid batch')
    model=SentenceTransformer(str(model_path),local_files_only=True,trust_remote_code=False,device='cpu')
    with torch.inference_mode():
        result=model.encode(texts,batch_size=16,normalize_embeddings=True,show_progress_bar=False)
    json.dump(result.tolist(),sys.stdout,allow_nan=False)
if __name__=='__main__':
    try:main()
    except Exception:
        print('private encoder unavailable',file=sys.stderr)
        sys.exit(1)
