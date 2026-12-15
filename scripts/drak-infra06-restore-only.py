#!/usr/bin/env python3
"""Restore an encrypted transfer of the independently verified archive.
No external database, game process, private archival key or data-serving endpoint.
"""
import base64, hashlib, http.server, json, os, pathlib, re, shutil, subprocess, tempfile

EXPECTED_CIPHER = "71c1ebd2f169babbd3036956ac27bb4f5e2ffdb80bae940cd7bf1702202eb3ab"
EXPECTED_PLAIN = "b985234699e52f8925a8b82449599c2fdd6c7cd9395e298d627e448615a8f981"
TABLES = ["User", "Character", "AuctionListing", "AuditLog", "DrakResourceNode", "DrakStructure", "DrakLootDrop", "Guild", "LeaderboardEntry", "Mail", "World", "_prisma_migrations"]
BASELINE = "7e4d46e2c46cd51fbb3e05de2b59ce433af047dc"
def sha(b): return hashlib.sha256(b).hexdigest()
def require(test):
    if not test: raise RuntimeError("verification failed")
def lit(s): return "'" + s.replace("'", "''") + "'"
def command(args, *, data=None, env=None, timeout=60):
    r = subprocess.run(args, input=data, env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=timeout)
    require(r.returncode == 0)
    return r.stdout
phase = "isolation guard"
root = None
started = False
try:
    require(os.environ.get("DRAK_INFRA06_RESTORE") == "1")
    require(os.environ.get("RENDER") == "true")
    require(os.environ.get("RENDER_SERVICE_NAME", "").startswith("drak-infra06-restore-only"))
    require(not os.environ.get("DATABASE_URL") and not os.environ.get("REDIS_URL"))
    os.umask(0o077)
    root = pathlib.Path(tempfile.mkdtemp(prefix="drak-restore-"))
    socket = root / "socket"; socket.mkdir(mode=0o700)
    keyhome = root / "gpg"; keyhome.mkdir(mode=0o700)
    pgdata = root / "postgres"
    env = {"PATH":os.environ["PATH"],"HOME":str(root),"LANG":"C","LC_ALL":"C","PGHOST":str(socket),"PGPORT":"55432","PGUSER":"postgres","PGCONNECT_TIMEOUT":"5","PGOPTIONS":"-c timezone=UTC"}
    phase = "encrypted transfer verification"
    cipher = base64.b64decode(re.sub(r"\s+", "", os.environ.pop("DRAK_TRANSIT_B64")), validate=True)
    require(sha(cipher) == EXPECTED_CIPHER)
    passphrase = os.environ.pop("DRAK_TRANSIT_SECRET")
    require(re.fullmatch(r"[0-9a-f]{64}", passphrase) is not None)
    file = root / "transfer.gpg"; file.write_bytes(cipher)
    plain = command(["gpg","--homedir",str(keyhome),"--batch","--yes","--pinentry-mode","loopback","--passphrase-fd","0","--decrypt",str(file)],data=(passphrase+"\n").encode(),env=env)
    del passphrase
    require(sha(plain) == EXPECTED_PLAIN)
    a=json.loads(plain); del plain
    require(a["format"]=="drak-logical-v1" and a["baseline"]==BASELINE and a["postgres_major"]==16)
    require(a["tables"]==TABLES and len(a["manifest"])==12 and len(a["migrations"])==12)
    manifest={m["table_name"]:m for m in a["manifest"]}
    require(set(manifest)==set(TABLES)==set(a["payloads"]))
    for t in TABLES:
        payload=a["payloads"][t]
        require(sha(payload.encode())==manifest[t]["digest"] and len(json.loads(payload))==manifest[t]["row_count"])
    require(sum(m["row_count"] for m in manifest.values())==163)
    ledger={r["migration_name"]:r for r in json.loads(a["payloads"]["_prisma_migrations"])}
    require(len(ledger)==12)
    for m in a["migrations"]:
        r=ledger[m["name"]]
        require(r["checksum"]==sha(m["sql"].encode()) and r["finished_at"] and r["rolled_back_at"] is None)
    print("[INFRA-06 PASS] independent encrypted archive bytes decrypted; 12 table and 12 migration digests verified")
    phase = "private local PostgreSQL 16"
    require(command(["postgres","--version"],env=env).decode().split()[2].startswith("16."))
    command(["initdb","-D",str(pgdata),"--locale=C","--encoding=UTF8","--auth-local=trust","--auth-host=reject"],env=env,timeout=120)
    opts=f"-c listen_addresses='' -c unix_socket_directories={socket} -p 55432 -c shared_buffers=32MB -c max_connections=10 -c log_statement=none -c log_min_error_statement=panic"
    command(["pg_ctl","-D",str(pgdata),"-o",opts,"-l",str(root/"postgres.log"),"-w","start"],env=env,timeout=60)
    started=True
    def psql(db, sql):
        return command(["psql","-X","-qAt","-v","ON_ERROR_STOP=1","--no-password","-d",db],data=sql.encode(),env=env,timeout=120).decode()
    def verify(db):
        sql=" UNION ALL ".join(f"""SELECT '{t}' AS table_name,count(*)::int AS row_count,encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id COLLATE "C"),'[]'::jsonb)::text,'UTF8')),'hex') AS digest FROM public."{t}" x""" for t in TABLES)
        rows=json.loads(psql(db,"SELECT json_agg(x) FROM ("+sql+") x;"))
        require(len(rows)==12 and all(r==manifest[r["table_name"]] for r in rows))
        counts=json.loads(psql(db,"""SELECT json_build_object('columns',(SELECT count(*) FROM information_schema.columns WHERE table_schema='public'),'constraints',(SELECT count(*) FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace WHERE n.nspname='public'),'indexes',(SELECT count(*) FROM pg_indexes WHERE schemaname='public'));"""))
        require(counts=={"columns":152,"constraints":15,"indexes":26})
        return counts
    phase="restore decrypted archive"
    command(["createdb","--no-password","drak_logical_recovery"],env=env)
    statements=["BEGIN;","SET LOCAL standard_conforming_strings=on;","SET LOCAL TIME ZONE 'UTC';"]
    statements += [m["sql"] for m in a["migrations"]]
    statements += [a["ledger_ddl"]+";"]
    for t in TABLES:
        if manifest[t]["row_count"]:
            statements.append(f'INSERT INTO public."{t}" SELECT * FROM jsonb_populate_recordset(NULL::public."{t}",{lit(a["payloads"][t])}::jsonb);')
    statements.append("COMMIT;")
    psql("drak_logical_recovery","\n".join(statements)); del statements; del a
    counts=verify("drak_logical_recovery")
    print(json.dumps({"infra06_restore":"archive_to_postgres","result":"PASS","tables":12,"rows":163,"migrations":12,**counts,"engine":command(["postgres","--version"],env=env).decode().strip()}))
    phase="native pg_dump and pg_restore"
    dump=command(["pg_dump","--format=custom","--no-owner","--no-privileges","--no-password","--dbname=drak_logical_recovery"],env=env,timeout=120)
    require(dump.startswith(b"PGDMP"))
    command(["createdb","--no-password","drak_native_recovery"],env=env)
    command(["pg_restore","--exit-on-error","--single-transaction","--no-owner","--no-privileges","--no-password","--dbname=drak_native_recovery"],data=dump,env=env,timeout=120)
    counts=verify("drak_native_recovery")
    print(json.dumps({"infra06_restore":"native_dump_roundtrip","result":"PASS","tables":12,"rows":163,"migrations":12,"archiveBytes":len(dump),**counts}))
    del dump
    phase="destroy ephemeral restored data"
    command(["pg_ctl","-D",str(pgdata),"-m","fast","-w","stop"],env=env)
    started=False
    shutil.rmtree(root); root=None
    print("[INFRA-06 PASS] encrypted archive restoration, native PostgreSQL roundtrip, temporary data removed")
except Exception as e:
    print("[INFRA-06 FAIL] "+phase+" ("+type(e).__name__+")",flush=True)
    raise SystemExit(1)
finally:
    if started:
        try: command(["pg_ctl","-D",str(pgdata),"-m","immediate","-w","stop"],env=env)
        except Exception: pass
    if root: shutil.rmtree(root,ignore_errors=True)
# Health only, after both databases were removed. No file or database endpoint.
class Health(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path=="/health":
            self.send_response(200); self.end_headers(); self.wfile.write(b"restore verified")
        else: self.send_error(404)
    def log_message(self,*args): pass
http.server.HTTPServer(("0.0.0.0",int(os.environ.get("PORT","10000"))),Health).serve_forever()
