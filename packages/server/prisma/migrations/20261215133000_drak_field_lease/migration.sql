CREATE TABLE "DrakFieldLease" (
    "id" TEXT NOT NULL,
    "holder" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "DrakFieldLease_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "DrakTamingSpawn_updatedAt_idx" ON "DrakTamingSpawn"("updatedAt");
