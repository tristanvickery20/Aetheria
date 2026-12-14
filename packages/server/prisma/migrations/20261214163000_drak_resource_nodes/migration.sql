-- Additive: existing character, gear, pets, house and world saves unchanged.
CREATE TABLE "DrakResourceNode" (
    "id" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "remaining" INTEGER NOT NULL,
    "respawnAt" TIMESTAMP(3),
    CONSTRAINT "DrakResourceNode_pkey" PRIMARY KEY ("id")
);
