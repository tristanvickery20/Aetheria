CREATE TABLE "DrakLootDrop" (
 "id" TEXT NOT NULL,
 "characterId" TEXT NOT NULL,
 "mapId" TEXT NOT NULL,
 "itemId" TEXT NOT NULL,
 "qty" INTEGER NOT NULL,
 "x" DOUBLE PRECISION NOT NULL,
 "z" DOUBLE PRECISION NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "DrakLootDrop_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "DrakLootDrop_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "DrakLootDrop_characterId_mapId_idx" ON "DrakLootDrop"("characterId","mapId");
