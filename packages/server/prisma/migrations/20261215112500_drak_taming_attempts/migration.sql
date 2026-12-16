CREATE TABLE "DrakTamingSpawn" (
    "id" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "homeX" DOUBLE PRECISION NOT NULL,
    "homeZ" DOUBLE PRECISION NOT NULL,
    "x" DOUBLE PRECISION NOT NULL,
    "z" DOUBLE PRECISION NOT NULL,
    "hp" INTEGER NOT NULL,
    "stateJson" TEXT,
    "consumed" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "DrakTamingSpawn_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "DrakTamingSpawn_consumed_idx" ON "DrakTamingSpawn"("consumed");
