CREATE TABLE "digital_download_events" (
  "id" UUID NOT NULL,
  "purchase_id" UUID NOT NULL,
  "ip_address" VARCHAR(64),
  "city" VARCHAR(120),
  "browser" VARCHAR(80),
  "downloaded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "digital_download_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "digital_download_events_purchase_id_fkey" FOREIGN KEY ("purchase_id") REFERENCES "digital_purchases"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "digital_download_events_downloaded_at_idx" ON "digital_download_events"("downloaded_at");
CREATE INDEX "digital_download_events_purchase_id_idx" ON "digital_download_events"("purchase_id");
