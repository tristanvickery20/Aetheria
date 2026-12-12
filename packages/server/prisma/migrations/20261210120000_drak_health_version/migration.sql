-- Additive version marker; HP values migrate on authenticated join.
ALTER TABLE "Character" ADD COLUMN "drakHealthVersion" INTEGER NOT NULL DEFAULT 0;
