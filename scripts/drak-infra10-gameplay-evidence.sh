# INFRA-10: read-only acceptance evidence after ordinary owner gameplay.
# Run in existing paid production Dashboard Shell with maintenance restored and players logged out.
# Run before gameplay to print BASELINE_READY; after gameplay to print DB_EVIDENCE_PASS or HOLD.
# Never creates users, seeds fixtures, moves actors, modifies data, or opens maintenance.
cd /opt/render/project/src/packages/server || exit 1
node --input-type=module <<'DRAK_INFRA10_EVIDENCE'
import assert from "node:assert/strict";
import {PrismaClient} from "@prisma/client";
let db;
try {
  assert.equal(process.env.RENDER_SERVICE_ID,"srv-dcc0jncipgvc738i6tjg");
  assert.equal(process.env.RENDER_GIT_COMMIT,"6fe7c8aa72bd0f154110a73184d50edb23fcaa89");
  assert.equal(process.env.NODE_ENV,"production");
  const url=new URL(process.env.DATABASE_URL);
  assert.equal(url.hostname,"ep-tiny-dust-bdnsxdgk.c-8.us-east-2.aws.neon.tech");
  assert.equal(url.pathname,"/drak");
  assert.ok(["require","verify-full"].includes(url.searchParams.get("sslmode")));
  const h=await fetch("http://127.0.0.1:"+(process.env.PORT||"10000")+"/health",{headers:{"X-Forwarded-Proto":"https"},signal:AbortSignal.timeout(10000)});
  assert.ok(h.ok);
  const health=await h.json();assert.equal(health.players,0,"players must log out before evidence check");
  db=new PrismaClient();
  const [r]=await db.$transaction(async tx=>{
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    return tx.$queryRaw`WITH actor AS (
 SELECT c.id,c."createdAt",c.job,c."drakGearJson"::jsonb AS gear,c."drakKnowledgeJson"::jsonb AS knowledge,c."petsJson"::jsonb AS pets
 FROM "Character" c JOIN "User" u ON u.id=c."userId"
 WHERE u.username='qa10play' AND c.name='qa10play' AND c."createdAt">=TIMESTAMP '2026-12-15 15:28:04' AND c.job='fighter'
), prior_characters AS (
 SELECT count(*)::int AS n,encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(c) ORDER BY c.id COLLATE "C"),'[]'::jsonb)::text,'UTF8')),'hex') AS digest
 FROM "Character" c WHERE c.id NOT IN (SELECT id FROM actor)
), prior_users AS (
 SELECT count(*)::int AS n,encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(u) ORDER BY u.id COLLATE "C"),'[]'::jsonb)::text,'UTF8')),'hex') AS digest
 FROM "User" u WHERE u.id NOT IN (SELECT c."userId" FROM "Character" c JOIN actor a ON a.id=c.id)
), own_builds AS (
 SELECT s.* FROM "DrakStructure" s JOIN actor a ON a.id=s."ownerId" WHERE s."mapId"='field'
), pets AS (
 SELECT item FROM actor a CROSS JOIN LATERAL jsonb_array_elements(coalesce(a.pets,'[]'::jsonb)) AS t(item)
), checks AS (
 SELECT
 (SELECT count(*)::int FROM "_prisma_migrations" WHERE "finished_at" IS NOT NULL AND "rolled_back_at" IS NULL AND "applied_steps_count"=1) AS completed_migrations,
 (SELECT count(*)::int FROM "_prisma_migrations") AS total_migrations,
 (SELECT n=4 AND digest='4ba9e8b3ca3d9c1002ec0362121c6f81e27f618205afb194115c5b874a18e04b' FROM prior_characters) AS prior_characters_unchanged,
 (SELECT n=3 AND digest='f89a7d59212281ef39385909b9afa30e3b241e4698c5ae1272d602877faa2d8a' FROM prior_users) AS prior_accounts_unchanged,
 (SELECT count(*)::int FROM actor) AS actor_count,
 (SELECT count(*)::int FROM "User" WHERE username='qa10play') AS named_account_count,
 (SELECT count(*)::int FROM "Character" WHERE name='qa10play') AS named_character_count,
 (SELECT count(*)::int FROM "DrakStructure") AS world_structures,
 (SELECT count(*)::int FROM own_builds) AS owned_structures,
 EXISTS(SELECT 1 FROM own_builds f JOIN own_builds w ON w."supportId"=f.id JOIN own_builds d ON d."supportId"=w.id WHERE f.kind='foundation' AND w.kind='doorway' AND d.kind='door' AND NOT d."doorOpen" AND d.revision>=1) AS closed_supported_door,
 coalesce((SELECT knowledge->'learned' ?& ARRAY['recipe_timber_foundation','recipe_timber_wall','recipe_timber_doorway','recipe_timber_door'] FROM actor),false) AS recipes_learned,
 coalesce((SELECT (coalesce((gear->'bag'->>'wood_axe')::int,0)>0 OR gear->'slots'->>'main_hand'='wood_axe') AND coalesce((gear->'bag'->>'timber_foundation_kit')::int,0)=0 AND coalesce((gear->'bag'->>'timber_doorway_kit')::int,0)=0 AND coalesce((gear->'bag'->>'timber_door_kit')::int,0)=0 FROM actor),false) AS axe_and_consumed_kits,
 (SELECT count(*)::int FROM pets WHERE item->>'kind'='chicken') AS chicken_pets,
 (SELECT count(*)::int FROM pets WHERE item->>'kind'='wolf') AS wolf_pets,
 (SELECT count(*)::int FROM pets) AS total_pets,
 (SELECT count(DISTINCT item->>'id')::int FROM pets) AS distinct_pet_ids,
 (SELECT count(*)::int FROM "DrakTamingSpawn") AS taming_rows,
 (SELECT count(*)::int FROM "DrakTamingSpawn" s CROSS JOIN actor a WHERE s.kind='chicken' AND s.consumed AND s."stateJson" IS NULL AND s."updatedAt">=a."createdAt") AS completed_chicken_spawns,
 (SELECT count(*)::int FROM "DrakTamingSpawn" s CROSS JOIN actor a WHERE s.kind='wolf' AND s.consumed AND s."stateJson" IS NULL AND s."updatedAt">=a."createdAt") AS completed_wolf_spawns
) SELECT * FROM checks`;
  },{timeout:15000});
  const core=r.completed_migrations===14&&r.total_migrations===14&&r.prior_characters_unchanged&&r.prior_accounts_unchanged;
  const baseline=core&&r.actor_count===0&&r.named_account_count===0&&r.named_character_count===0&&r.world_structures===0&&r.taming_rows===0;
  const durable=core&&r.actor_count===1&&r.named_account_count===1&&r.named_character_count===1&&r.world_structures===3&&r.owned_structures===3&&r.closed_supported_door&&r.recipes_learned&&r.axe_and_consumed_kits&&r.chicken_pets===1&&r.wolf_pets===1&&r.total_pets===2&&r.distinct_pet_ids===2&&r.completed_chicken_spawns===1&&r.completed_wolf_spawns===1;
  console.log(JSON.stringify({infra10:baseline?"BASELINE_READY":durable?"DB_EVIDENCE_PASS":"HOLD",at:new Date().toISOString(),players:health.players,...r}));
  if(!baseline&&!durable)process.exitCode=1;
  // DB_EVIDENCE_PASS is durable-state evidence ONLY, not proof of the gameplay path,
  // invalid/cancel handling, reconnect rendering, ownership attribution of consumed
  // spawn rows, or QA clearance. Owner/QA receipts and observations are mandatory.
} catch(e){console.log("INFRA10 EVIDENCE HOLD: "+e.name);process.exitCode=1;}
finally{if(db)await db.$disconnect();}
DRAK_INFRA10_EVIDENCE
