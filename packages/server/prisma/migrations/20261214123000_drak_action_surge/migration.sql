-- Preserve all existing characters; newly available resource starts ready.
ALTER TABLE "Character" ADD COLUMN "drakActionSurgeSpent" BOOLEAN NOT NULL DEFAULT false;
