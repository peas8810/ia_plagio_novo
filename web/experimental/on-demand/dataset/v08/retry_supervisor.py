"""Resume only after a terminal campaign event, never compete with active producer."""
import json, pathlib, sqlite3, subprocess, time, fcntl
P=pathlib.Path(__file__).resolve().parent
ROOT=P.parent
LOG=P/'campaign.log'
def counts():
    result=[]
    for name in ('review','calibration'):
        with sqlite3.connect(P/(name+'.sqlite'),timeout=15) as db:
            result.append(db.execute('select count(*) from votes').fetchone()[0])
    return tuple(result)
def ended(last):
    try:
        r=json.loads(last)
        return isinstance(r,dict) and {'eligible','complete','votes','paired','model_digests'}.issubset(r)
    except (ValueError,TypeError):
        return last.startswith(('RuntimeError: three sequential failures; safe stop','ValueError: checkpoint mismatch','ValueError: invalid checkpoint entry'))
def last_line():
    lines=LOG.read_text(errors='replace').splitlines()
    return next((l for l in reversed(lines) if l.strip()),'')
def complete():
    a,b=counts()
    return a==2418 and b==120
def main():
    with (P/'retry_supervisor.lock').open('w') as lock:
        try:fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        except BlockingIOError:raise SystemExit('Another retry supervisor is running')
        while not complete():
            last=last_line()
            if ended(last):
                if 'checkpoint mismatch' in last or 'invalid checkpoint entry' in last:
                    raise SystemExit('Checkpoint validation failure; do not retry automatically.')
                # Final report precedes shell teardown. Allow enough time for the local server to exit.
                time.sleep(15)
                if last_line()==last:break
            if time.time()-LOG.stat().st_mtime>900:
                raise SystemExit('No terminal record and inactive log: verify producer before restarting.')
            time.sleep(15)
        if complete():
            print('Full vote counts reached; final quality gate remains independent.',flush=True);return
        for i in range(1,4):
            before=counts()
            print('Retry pass',i,'initial counts',before,flush=True)
            with LOG.open('a') as log:
                log.write(f'\nRETRY_PASS {i} from {before}\n');log.flush()
                run=subprocess.run(['bash',str(P/'start.sh')],cwd=ROOT,stdout=log,stderr=subprocess.STDOUT)
            after=counts()
            print('Retry pass',i,'exit',run.returncode,'counts',after,flush=True)
            if complete():return
            if after==before:raise SystemExit('No progress; stop rather than loop.')
            time.sleep(15)
        raise SystemExit('Retry budget exhausted; retain checkpoint for inspection.')
if __name__=='__main__':main()
