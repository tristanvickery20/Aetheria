-- Additive migration: existing characters retain their exact legacy stats.
ALTER TABLE "Character" ADD COLUMN "drakProfileJson" TEXT;
