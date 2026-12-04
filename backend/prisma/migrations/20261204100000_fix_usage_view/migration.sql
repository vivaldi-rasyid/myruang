-- Kolom timestamp(3) Prisma = UTC tanpa zona; konversi ke WIB harus lewat UTC dulu.
CREATE OR REPLACE VIEW "room_usage_daily" AS
SELECT r."room_id",
       ((r."checked_in_at" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Jakarta')::date AS "day",
       count(*)::int AS "sessions",
       round(sum(extract(epoch FROM (coalesce(r."checked_out_at", r."ends_at") - r."checked_in_at")) / 3600.0)::numeric, 2) AS "hours_used"
FROM "reservations" r
WHERE r."checked_in_at" IS NOT NULL
GROUP BY r."room_id", ((r."checked_in_at" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Jakarta')::date;
