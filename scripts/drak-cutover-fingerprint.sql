-- Read-only INFRA-07 baseline verification. Run in a UTC session, on source and target.
-- Compare the full JSON fingerprints; never include row contents or credentials.
WITH table_digests AS (SELECT 'User'::text AS table_name,count(*)::int AS row_count,encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id COLLATE "C"),'[]'::jsonb)::text,'UTF8')),'hex') AS digest FROM public."User" x
UNION ALL
SELECT 'Character'::text AS table_name,count(*)::int AS row_count,encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id COLLATE "C"),'[]'::jsonb)::text,'UTF8')),'hex') AS digest FROM public."Character" x
UNION ALL
SELECT 'AuctionListing'::text AS table_name,count(*)::int AS row_count,encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id COLLATE "C"),'[]'::jsonb)::text,'UTF8')),'hex') AS digest FROM public."AuctionListing" x
UNION ALL
SELECT 'AuditLog'::text AS table_name,count(*)::int AS row_count,encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id COLLATE "C"),'[]'::jsonb)::text,'UTF8')),'hex') AS digest FROM public."AuditLog" x
UNION ALL
SELECT 'DrakResourceNode'::text AS table_name,count(*)::int AS row_count,encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id COLLATE "C"),'[]'::jsonb)::text,'UTF8')),'hex') AS digest FROM public."DrakResourceNode" x
UNION ALL
SELECT 'DrakStructure'::text AS table_name,count(*)::int AS row_count,encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id COLLATE "C"),'[]'::jsonb)::text,'UTF8')),'hex') AS digest FROM public."DrakStructure" x
UNION ALL
SELECT 'DrakLootDrop'::text AS table_name,count(*)::int AS row_count,encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id COLLATE "C"),'[]'::jsonb)::text,'UTF8')),'hex') AS digest FROM public."DrakLootDrop" x
UNION ALL
SELECT 'Guild'::text AS table_name,count(*)::int AS row_count,encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id COLLATE "C"),'[]'::jsonb)::text,'UTF8')),'hex') AS digest FROM public."Guild" x
UNION ALL
SELECT 'LeaderboardEntry'::text AS table_name,count(*)::int AS row_count,encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id COLLATE "C"),'[]'::jsonb)::text,'UTF8')),'hex') AS digest FROM public."LeaderboardEntry" x
UNION ALL
SELECT 'Mail'::text AS table_name,count(*)::int AS row_count,encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id COLLATE "C"),'[]'::jsonb)::text,'UTF8')),'hex') AS digest FROM public."Mail" x
UNION ALL
SELECT 'World'::text AS table_name,count(*)::int AS row_count,encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id COLLATE "C"),'[]'::jsonb)::text,'UTF8')),'hex') AS digest FROM public."World" x
UNION ALL
SELECT '_prisma_migrations'::text AS table_name,count(*)::int AS row_count,encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id COLLATE "C"),'[]'::jsonb)::text,'UTF8')),'hex') AS digest FROM public."_prisma_migrations" x),
column_defs AS (
 SELECT t.relname AS table_name,a.attnum AS ordinal,a.attname AS column_name,format_type(a.atttypid,a.atttypmod) AS data_type,a.attnotnull AS not_null,pg_get_expr(ad.adbin,ad.adrelid) AS default_expr
 FROM pg_attribute a JOIN pg_class t ON t.oid=a.attrelid JOIN pg_namespace n ON n.oid=t.relnamespace LEFT JOIN pg_attrdef ad ON ad.adrelid=t.oid AND ad.adnum=a.attnum
 WHERE n.nspname='public' AND t.relkind='r' AND a.attnum>0 AND NOT a.attisdropped
), constraint_defs AS (
 SELECT t.relname AS table_name,c.conname AS name,c.contype::text AS type,pg_get_constraintdef(c.oid) AS definition FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace WHERE n.nspname='public'
), index_defs AS (
 SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname='public'
)
SELECT jsonb_build_object(
 'table_count',(SELECT count(*) FROM information_schema.tables WHERE table_schema='public'),
 'tables',(SELECT jsonb_agg(to_jsonb(d) ORDER BY d.table_name COLLATE "C") FROM table_digests d),
 'columns',(SELECT jsonb_build_object('count',count(*),'sha256',encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(c) ORDER BY c.table_name COLLATE "C",c.ordinal),'[]'::jsonb)::text,'UTF8')),'hex')) FROM column_defs c),
 'constraints',(SELECT jsonb_build_object('count',count(*),'sha256',encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(c) ORDER BY c.table_name COLLATE "C",c.name COLLATE "C"),'[]'::jsonb)::text,'UTF8')),'hex')) FROM constraint_defs c),
 'indexes',(SELECT jsonb_build_object('count',count(*),'sha256',encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(i) ORDER BY i.tablename COLLATE "C",i.indexname COLLATE "C"),'[]'::jsonb)::text,'UTF8')),'hex')) FROM index_defs i),
 'migration_ledger',(SELECT jsonb_agg(jsonb_build_object('name',migration_name,'checksum',checksum,'finished',finished_at IS NOT NULL,'rolled_back',rolled_back_at IS NOT NULL,'steps',applied_steps_count) ORDER BY migration_name COLLATE "C") FROM "_prisma_migrations")
) AS fingerprint;
