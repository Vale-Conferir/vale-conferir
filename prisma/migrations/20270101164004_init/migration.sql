-- CreateTable
CREATE TABLE "purchases" (
    "id" TEXT NOT NULL,
    "agency_cnpj" TEXT NOT NULL,
    "agency_name" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "sequence" INTEGER NOT NULL,
    "unit_name" TEXT,
    "city" TEXT,
    "state" CHAR(2),
    "description" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "estimated_total" DECIMAL(20,4),
    "closed_total" DECIMAL(20,4),
    "proposals_open_at" TIMESTAMPTZ(3),
    "proposals_close_at" TIMESTAMPTZ(3),
    "published_at" TIMESTAMPTZ(3) NOT NULL,
    "source_updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "purchases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_changes" (
    "id" BIGSERIAL NOT NULL,
    "purchase_id" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "old_value" TEXT,
    "new_value" TEXT,
    "source_updated_at" TIMESTAMPTZ(3) NOT NULL,
    "detected_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "purchase_changes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "purchases_published_at_idx" ON "purchases"("published_at");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_changes_purchase_id_field_source_updated_at_key" ON "purchase_changes"("purchase_id", "field", "source_updated_at");

-- AddForeignKey
ALTER TABLE "purchase_changes" ADD CONSTRAINT "purchase_changes_purchase_id_fkey" FOREIGN KEY ("purchase_id") REFERENCES "purchases"("id") ON DELETE CASCADE ON UPDATE CASCADE;
