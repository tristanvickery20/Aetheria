-- Additive defaults preserve existing characters and grant their initial resources.
ALTER TABLE "Character" ADD COLUMN "drakSecondWindSpent" BOOLEAN NOT NULL DEFAULT FALSE, ADD COLUMN "drakHitDiceSpent" INTEGER NOT NULL DEFAULT 0, ADD COLUMN "drakLongRestAt" TIMESTAMP(3);
