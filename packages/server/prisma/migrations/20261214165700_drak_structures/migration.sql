-- Additive. Existing fixed houses and decorations remain unchanged.
CREATE TABLE "DrakStructure" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "mapId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "ix" INTEGER NOT NULL,
    "iz" INTEGER NOT NULL,
    "y" DOUBLE PRECISION NOT NULL,
    "edge" TEXT,
    "supportId" TEXT,
    "slot" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DrakStructure_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "DrakStructure_mapId_slot_key" ON "DrakStructure"("mapId", "slot");
CREATE INDEX "DrakStructure_ownerId_mapId_idx" ON "DrakStructure"("ownerId", "mapId");
ALTER TABLE "DrakStructure" ADD CONSTRAINT "DrakStructure_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;
