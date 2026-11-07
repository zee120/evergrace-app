-- CreateTable
CREATE TABLE "Plan" (
    "key" TEXT NOT NULL,
    "price" TEXT NOT NULL,
    "perks" TEXT NOT NULL DEFAULT '[]',
    "unlocks" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "Plan_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "Plan_order_idx" ON "Plan"("order");
